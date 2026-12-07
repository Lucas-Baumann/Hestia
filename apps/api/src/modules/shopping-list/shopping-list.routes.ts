import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  computeShoppingItemSubtotal,
  CreateShoppingItemInputSchema,
  formatShortStoreName,
  normalizeProductName,
  UpdateShoppingItemInputSchema,
} from '@hestia/shared';
import { prisma } from '../../config/prisma.js';
import { requireHousehold } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';
import { computeBestStoreForShoppingList } from './shopping-optimizer.service.js';

async function getLatestProductPrice(productId: string) {
  const latestItem = await prisma.receiptItem.findFirst({
    where: { productId },
    orderBy: { receipt: { purchasedAt: 'desc' } },
    select: {
      unitPrice: true,
      receipt: {
        select: {
          purchasedAt: true,
          store: { select: { name: true } },
        },
      },
    },
  });

  if (!latestItem) return null;
  return {
    unitPrice: Number(latestItem.unitPrice),
    storeName: formatShortStoreName(latestItem.receipt.store.name),
  };
}

export async function shoppingListRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/shopping-list', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Shopping List'],
      summary: 'Lista os itens compartilhados da lista de compras da casa com estimativa do carrinho',
      security: [{ bearerAuth: [] }],
    },
  }, async (request) => {
    const householdId = request.householdId!;

    const rawItems = await prisma.shoppingItem.findMany({
      where: { householdId },
      orderBy: [{ checked: 'asc' }, { createdAt: 'desc' }],
      include: {
        addedByUser: { select: { id: true, name: true } },
        checkedByUser: { select: { id: true, name: true } },
        product: {
          select: {
            id: true,
            canonicalName: true,
            unit: true,
            receiptItems: {
              orderBy: { receipt: { purchasedAt: 'desc' } },
              take: 1,
              select: {
                unitPrice: true,
                receipt: {
                  select: {
                    store: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    let estimatedTotal = 0;
    let checkedTotal = 0;
    let remainingTotal = 0;
    let checkedCount = 0;

    const items = rawItems.map((item) => {
      const quantity = Number(item.quantity);
      const latestReceiptItem = item.product?.receiptItems[0] ?? null;
      const estimatedUnitPrice =
        item.estimatedUnitPrice !== null
          ? Number(item.estimatedUnitPrice)
          : latestReceiptItem
            ? Number(latestReceiptItem.unitPrice)
            : null;
      const itemUnit = item.unit ?? item.product?.unit ?? null;
      const priceUnit = item.product?.unit ?? null;
      const estimatedSubtotal = computeShoppingItemSubtotal(
        quantity,
        itemUnit,
        estimatedUnitPrice,
        priceUnit,
      );

      if (item.checked) {
        checkedCount += 1;
        if (estimatedSubtotal !== null) checkedTotal += estimatedSubtotal;
      } else if (estimatedSubtotal !== null) {
        remainingTotal += estimatedSubtotal;
      }
      if (estimatedSubtotal !== null) {
        estimatedTotal += estimatedSubtotal;
      }

      return {
        id: item.id,
        name: item.name,
        quantity,
        unit: itemUnit,
        priceUnit,
        productId: item.productId,
        estimatedUnitPrice,
        estimatedSubtotal,
        lastStoreName: latestReceiptItem
          ? formatShortStoreName(latestReceiptItem.receipt.store.name)
          : null,
        checked: item.checked,
        checkedAt: item.checkedAt ? item.checkedAt.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
        addedByUser: item.addedByUser,
        checkedByUser: item.checkedByUser,
      };
    });

    const linkedProductIds = Array.from(
      new Set(items.map((i) => i.productId).filter((id): id is string => id !== null)),
    );

    const priceRecords =
      linkedProductIds.length > 0
        ? await prisma.receiptItem.findMany({
            where: {
              productId: { in: linkedProductIds },
              receipt: { householdId },
            },
            select: {
              productId: true,
              unitPrice: true,
              receipt: {
                select: {
                  purchasedAt: true,
                  store: { select: { id: true, name: true } },
                },
              },
            },
          })
        : [];

    const storeRecommendation = computeBestStoreForShoppingList(
      items.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unit: i.unit,
        priceUnit: i.priceUnit,
        fallbackUnitPrice: i.estimatedUnitPrice,
        checked: i.checked,
      })),
      priceRecords.map((r) => ({
        productId: r.productId,
        storeId: r.receipt.store.id,
        storeName: r.receipt.store.name,
        unitPrice: Number(r.unitPrice),
        purchasedAt: r.receipt.purchasedAt,
      })),
    );

    return {
      items,
      summary: {
        totalItems: items.length,
        checkedCount,
        remainingCount: items.length - checkedCount,
        estimatedTotal: Number(estimatedTotal.toFixed(2)),
        checkedTotal: Number(checkedTotal.toFixed(2)),
        remainingTotal: Number(remainingTotal.toFixed(2)),
      },
      storeRecommendation,
    };
  });

  typedApp.post('/shopping-list', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Shopping List'],
      summary: 'Adiciona um item à lista de compras compartilhada da casa',
      security: [{ bearerAuth: [] }],
      body: CreateShoppingItemInputSchema,
    },
  }, async (request, reply) => {
    const householdId = request.householdId!;
    const { name, quantity, unit, productId, estimatedUnitPrice } = request.body;

    let resolvedProductId = productId ?? null;
    let resolvedUnit = unit ?? null;
    let resolvedPriceUnit: string | null = null;
    let resolvedEstimatedPrice = estimatedUnitPrice ?? null;

    if (!resolvedProductId) {
      const normalized = normalizeProductName(name);
      const matched = await prisma.product.findFirst({
        where: {
          householdId,
          OR: [
            { normalizedKey: normalized.normalizedKey },
            { canonicalName: { equals: name.trim(), mode: 'insensitive' } },
          ],
        },
        select: { id: true, unit: true },
      });
      if (matched) {
        resolvedProductId = matched.id;
        resolvedPriceUnit = matched.unit;
        if (!resolvedUnit && matched.unit) {
          resolvedUnit = matched.unit;
        }
      }
    } else {
      const matched = await prisma.product.findFirst({
        where: { id: resolvedProductId, householdId },
        select: { unit: true },
      });
      resolvedPriceUnit = matched?.unit ?? null;
    }

    let lastStoreName: string | null = null;
    if (resolvedProductId) {
      const latest = await getLatestProductPrice(resolvedProductId);
      if (latest) {
        lastStoreName = latest.storeName;
        if (resolvedEstimatedPrice === null) {
          resolvedEstimatedPrice = latest.unitPrice;
        }
      }
    }

    const created = await prisma.shoppingItem.create({
      data: {
        householdId,
        productId: resolvedProductId,
        addedByUserId: request.user.sub,
        name: name.trim(),
        quantity,
        unit: resolvedUnit,
        estimatedUnitPrice: resolvedEstimatedPrice,
      },
      include: {
        addedByUser: { select: { id: true, name: true } },
        checkedByUser: { select: { id: true, name: true } },
      },
    });

    const qty = Number(created.quantity);
    const unitPrice = created.estimatedUnitPrice !== null ? Number(created.estimatedUnitPrice) : null;

    return reply.status(201).send({
      id: created.id,
      name: created.name,
      quantity: qty,
      unit: created.unit,
      priceUnit: resolvedPriceUnit,
      productId: created.productId,
      estimatedUnitPrice: unitPrice,
      estimatedSubtotal: computeShoppingItemSubtotal(qty, created.unit, unitPrice, resolvedPriceUnit),
      lastStoreName,
      checked: created.checked,
      checkedAt: null,
      createdAt: created.createdAt.toISOString(),
      addedByUser: created.addedByUser,
      checkedByUser: created.checkedByUser,
    });
  });

  typedApp.patch('/shopping-list/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Shopping List'],
      summary: 'Atualiza um item da lista (marcar como pego, quantidade, preço estimado)',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
      body: UpdateShoppingItemInputSchema,
    },
  }, async (request) => {
    const householdId = request.householdId!;
    const existing = await prisma.shoppingItem.findFirst({
      where: { id: request.params.id, householdId },
    });

    if (!existing) {
      throw new AppError('Item não encontrado na lista de compras', 404, 'SHOPPING_ITEM_NOT_FOUND');
    }

    const { checked, name, quantity, unit, estimatedUnitPrice } = request.body;

    const updated = await prisma.shoppingItem.update({
      where: { id: existing.id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(quantity !== undefined ? { quantity } : {}),
        ...(unit !== undefined ? { unit } : {}),
        ...(estimatedUnitPrice !== undefined ? { estimatedUnitPrice } : {}),
        ...(checked !== undefined
          ? {
              checked,
              checkedAt: checked ? new Date() : null,
              checkedByUserId: checked ? request.user.sub : null,
            }
          : {}),
      },
      include: {
        addedByUser: { select: { id: true, name: true } },
        checkedByUser: { select: { id: true, name: true } },
        product: { select: { unit: true } },
      },
    });

    const qty = Number(updated.quantity);
    const unitPrice = updated.estimatedUnitPrice !== null ? Number(updated.estimatedUnitPrice) : null;
    const priceUnit = updated.product?.unit ?? null;

    return {
      id: updated.id,
      name: updated.name,
      quantity: qty,
      unit: updated.unit,
      priceUnit,
      productId: updated.productId,
      estimatedUnitPrice: unitPrice,
      estimatedSubtotal: computeShoppingItemSubtotal(qty, updated.unit, unitPrice, priceUnit),
      lastStoreName: null,
      checked: updated.checked,
      checkedAt: updated.checkedAt ? updated.checkedAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
      addedByUser: updated.addedByUser,
      checkedByUser: updated.checkedByUser,
    };
  });

  typedApp.delete('/shopping-list/checked', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Shopping List'],
      summary: 'Remove todos os itens já marcados como pegos da lista de compras',
      security: [{ bearerAuth: [] }],
    },
  }, async (request) => {
    const result = await prisma.shoppingItem.deleteMany({
      where: {
        householdId: request.householdId!,
        checked: true,
      },
    });
    return { deletedCount: result.count };
  });

  typedApp.delete('/shopping-list/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Shopping List'],
      summary: 'Remove um item específico da lista de compras',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const existing = await prisma.shoppingItem.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
      select: { id: true },
    });

    if (!existing) {
      throw new AppError('Item não encontrado na lista de compras', 404, 'SHOPPING_ITEM_NOT_FOUND');
    }

    await prisma.shoppingItem.delete({ where: { id: existing.id } });
    return reply.status(204).send();
  });
}
