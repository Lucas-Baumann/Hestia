import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  MergeProductsInputSchema,
  normalizeProductName,
  RenameProductInputSchema,
} from '@hestia/shared';
import { prisma } from '../../config/prisma.js';
import { requireHousehold } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';
import {
  computeHouseholdInflation,
  computeProductPriceAnalytics,
} from './price-analytics.service.js';

export async function productRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/products/prices', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Products & Prices'],
      summary: 'Lista produtos com variação de preço, menor preço histórico e mercado mais barato',
      security: [{ bearerAuth: [] }],
      querystring: z.object({
        search: z.string().trim().optional(),
        limit: z.coerce.number().int().min(1).max(100).default(30),
      }),
    },
  }, async (request) => {
    const { search, limit } = request.query;

    const products = await prisma.product.findMany({
      where: {
        householdId: request.householdId!,
        receiptItems: { some: {} },
        ...(search
          ? {
              OR: [
                { canonicalName: { contains: search, mode: 'insensitive' } },
                { normalizedKey: { contains: search.toLowerCase() } },
              ],
            }
          : {}),
      },
      include: {
        receiptItems: {
          include: {
            receipt: {
              select: {
                purchasedAt: true,
                store: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
      take: limit,
    });

    const analyzed = products.map((product) => {
      const records = product.receiptItems.map((item) => ({
        unitPrice: Number(item.unitPrice),
        purchasedAt: item.receipt.purchasedAt,
        storeId: item.receipt.store.id,
        storeName: item.receipt.store.name,
      }));

      return {
        id: product.id,
        canonicalName: product.canonicalName,
        normalizedKey: product.normalizedKey,
        unit: product.unit,
        analytics: computeProductPriceAnalytics(records),
      };
    });

    return analyzed.sort(
      (a, b) => b.analytics.purchaseCount - a.analytics.purchaseCount,
    );
  });

  typedApp.get('/products/inflation', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Products & Prices'],
      summary: 'Calcula o indicador de Inflação da Casa com base na cesta de produtos recorrentes',
      security: [{ bearerAuth: [] }],
    },
  }, async (request) => {
    const products = await prisma.product.findMany({
      where: {
        householdId: request.householdId!,
        receiptItems: { some: {} },
      },
      include: {
        receiptItems: {
          include: {
            receipt: {
              select: {
                purchasedAt: true,
                store: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });

    return computeHouseholdInflation(
      products.map((product) => ({
        id: product.id,
        canonicalName: product.canonicalName,
        records: product.receiptItems.map((item) => ({
          unitPrice: Number(item.unitPrice),
          purchasedAt: item.receipt.purchasedAt,
          storeId: item.receipt.store.id,
          storeName: item.receipt.store.name,
        })),
      })),
    );
  });

  typedApp.get('/products/:id/prices', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Products & Prices'],
      summary: 'Retorna o histórico detalhado de preços e comparativo de mercados de um produto',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request) => {
    const product = await prisma.product.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
      include: {
        receiptItems: {
          include: {
            receipt: {
              select: {
                id: true,
                purchasedAt: true,
                store: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });

    if (!product) {
      throw new AppError('Produto não encontrado', 404, 'PRODUCT_NOT_FOUND');
    }

    const records = product.receiptItems.map((item) => ({
      unitPrice: Number(item.unitPrice),
      purchasedAt: item.receipt.purchasedAt,
      storeId: item.receipt.store.id,
      storeName: item.receipt.store.name,
    }));

    const history = product.receiptItems
      .map((item) => ({
        receiptId: item.receipt.id,
        purchasedAt: item.receipt.purchasedAt,
        storeId: item.receipt.store.id,
        storeName: item.receipt.store.name,
        rawName: item.rawName,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        totalPrice: Number(item.totalPrice),
      }))
      .sort((a, b) => b.purchasedAt.getTime() - a.purchasedAt.getTime());

    return {
      id: product.id,
      canonicalName: product.canonicalName,
      normalizedKey: product.normalizedKey,
      unit: product.unit,
      analytics: computeProductPriceAnalytics(records),
      history,
    };
  });

  typedApp.patch('/products/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Products & Prices'],
      summary: 'Renomeia um produto canônico manualmente',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
      body: RenameProductInputSchema,
    },
  }, async (request) => {
    const existing = await prisma.product.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
    });

    if (!existing) {
      throw new AppError('Produto não encontrado', 404, 'PRODUCT_NOT_FOUND');
    }

    const normalized = normalizeProductName(request.body.canonicalName);

    const conflict = await prisma.product.findFirst({
      where: {
        householdId: request.householdId!,
        normalizedKey: normalized.normalizedKey,
        id: { not: existing.id },
      },
    });

    if (conflict) {
      throw new AppError(
        `Já existe um produto equivalente ("${conflict.canonicalName}"). Use o endpoint de mesclagem para unificar o histórico.`,
        409,
        'PRODUCT_CONFLICT',
      );
    }

    return prisma.product.update({
      where: { id: existing.id },
      data: {
        canonicalName: request.body.canonicalName.trim(),
        normalizedKey: normalized.normalizedKey,
        ...(request.body.unit !== undefined ? { unit: request.body.unit } : {}),
      },
    });
  });

  typedApp.post('/products/merge', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Products & Prices'],
      summary: 'Mescla dois produtos, movendo todo o histórico de compras para o produto destino',
      security: [{ bearerAuth: [] }],
      body: MergeProductsInputSchema,
    },
  }, async (request) => {
    const { sourceProductId, targetProductId } = request.body;

    if (sourceProductId === targetProductId) {
      throw new AppError('Selecione dois produtos diferentes para mesclar', 400, 'SAME_PRODUCT');
    }

    const [source, target] = await Promise.all([
      prisma.product.findFirst({
        where: { id: sourceProductId, householdId: request.householdId! },
      }),
      prisma.product.findFirst({
        where: { id: targetProductId, householdId: request.householdId! },
      }),
    ]);

    if (!source || !target) {
      throw new AppError('Um ou ambos os produtos não foram encontrados nesta casa', 404, 'PRODUCT_NOT_FOUND');
    }

    const result = await prisma.$transaction(async (tx) => {
      const moved = await tx.receiptItem.updateMany({
        where: { productId: source.id },
        data: { productId: target.id },
      });

      await tx.product.delete({ where: { id: source.id } });

      return {
        targetProduct: target,
        movedItemsCount: moved.count,
      };
    });

    return result;
  });
}
