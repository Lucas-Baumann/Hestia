import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  CreateReceiptInputSchema,
  formatShortStoreName,
  normalizeProductName,
  ParseNfceInputSchema,
  suggestCategoryNameForStore,
} from '@hestia/shared';
import { prisma } from '../../config/prisma.js';
import { requireHousehold } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';
import { nfceParserService } from './nfce/nfce-parser.service.js';

export async function receiptRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post('/receipts/parse-nfce', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Receipts'],
      summary: 'Faz o parse da URL do QR Code da NFC-e e retorna itens limpos para conferência',
      security: [{ bearerAuth: [] }],
      body: ParseNfceInputSchema,
    },
  }, async (request) => {
    return nfceParserService.parseFromUrl(request.body.url);
  });

  typedApp.post('/receipts/parse-html', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Receipts'],
      summary: 'Faz o parse do HTML já renderizado de uma NFC-e (usado quando a SEFAZ exige CAPTCHA no dispositivo)',
      security: [{ bearerAuth: [] }],
      body: z.object({
        url: z.string().trim().url(),
        html: z.string().min(50),
      }),
    },
  }, async (request) => {
    return nfceParserService.parseHtml(request.body.html, request.body.url);
  });

  typedApp.post('/receipts', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Receipts'],
      summary: 'Salva a nota fiscal/compra, associa produtos normalizados e gera despesa em Mercado',
      security: [{ bearerAuth: [] }],
      body: CreateReceiptInputSchema,
    },
  }, async (request, reply) => {
    const householdId = request.householdId!;
    const {
      storeName,
      storeCnpj,
      storeCity,
      categoryId,
      purchasedAt,
      totalAmount,
      nfceUrl,
      source,
      items,
    } = request.body;

    const receipt = await prisma.$transaction(async (tx) => {
      // 1. Find or create store
      let store = storeCnpj
        ? await tx.store.findUnique({
            where: {
              householdId_cnpj: {
                householdId,
                cnpj: storeCnpj,
              },
            },
          })
        : await tx.store.findFirst({
            where: {
              householdId,
              name: { equals: storeName, mode: 'insensitive' },
            },
          });

      if (!store) {
        store = await tx.store.create({
          data: {
            householdId,
            name: storeName,
            cnpj: storeCnpj ?? null,
            city: storeCity ?? null,
          },
        });
      }

      // 2. Ensure all normalized products exist
      const resolvedItems: Array<{
        productId: string;
        rawName: string;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
      }> = [];

      for (const item of items) {
        const fallbackNorm = normalizeProductName(item.canonicalName || item.rawName);
        const normalizedKey = (item.normalizedKey || fallbackNorm.normalizedKey).trim().toLowerCase();
        const canonicalName = item.canonicalName.trim() || fallbackNorm.canonicalName;
        const unit = item.unit ?? fallbackNorm.unit;

        const product = await tx.product.upsert({
          where: {
            householdId_normalizedKey: {
              householdId,
              normalizedKey,
            },
          },
          update: {},
          create: {
            householdId,
            canonicalName,
            normalizedKey,
            unit,
          },
        });

        resolvedItems.push({
          productId: product.id,
          rawName: item.rawName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
        });
      }

      // 3. Create receipt + items
      const createdReceipt = await tx.receipt.create({
        data: {
          householdId,
          storeId: store.id,
          createdByUserId: request.user.sub,
          purchasedAt,
          totalAmount,
          nfceUrl: nfceUrl ?? null,
          source,
          items: {
            create: resolvedItems,
          },
        },
        include: {
          store: true,
          createdByUser: { select: { id: true, name: true } },
          items: {
            include: { product: true },
          },
        },
      });

      // 4. Resolve chosen or suggested category (e.g. Mercado, Farmácia) and auto-create linked Expense
      let targetCategory = categoryId
        ? await tx.category.findFirst({
            where: { id: categoryId, householdId },
          })
        : null;

      if (!targetCategory) {
        const suggestedName = suggestCategoryNameForStore(store.name);
        targetCategory = await tx.category.findFirst({
          where: {
            householdId,
            name: { equals: suggestedName, mode: 'insensitive' },
          },
        });

        if (!targetCategory) {
          targetCategory = await tx.category.create({
            data: {
              householdId,
              name: suggestedName,
              color: suggestedName === 'Farmácia' ? '#EC4899' : '#DC2626',
              icon: suggestedName === 'Farmácia' ? 'medkit' : 'shopping-cart',
            },
          });
        }
      }

      const shortStore = formatShortStoreName(store.name);

      await tx.expense.create({
        data: {
          householdId,
          categoryId: targetCategory.id,
          receiptId: createdReceipt.id,
          createdByUserId: request.user.sub,
          paidByUserId: request.user.sub,
          title: `${targetCategory.name} — ${shortStore}`,
          amount: totalAmount,
          dueDate: purchasedAt,
          paidAt: purchasedAt,
          status: 'PAID',
        },
      });

      return createdReceipt;
    });

    return reply.status(201).send(receipt);
  });

  typedApp.get('/receipts', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Receipts'],
      summary: 'Lista o histórico cronológico de compras de mercado',
      security: [{ bearerAuth: [] }],
      querystring: z.object({
        storeId: z.string().uuid().optional(),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        offset: z.coerce.number().int().min(0).default(0),
      }),
    },
  }, async (request) => {
    const { storeId, limit, offset } = request.query;

    const receipts = await prisma.receipt.findMany({
      where: {
        householdId: request.householdId!,
        ...(storeId ? { storeId } : {}),
      },
      include: {
        store: true,
        createdByUser: { select: { id: true, name: true } },
        _count: { select: { items: true } },
      },
      orderBy: { purchasedAt: 'desc' },
      take: limit,
      skip: offset,
    });

    return receipts.map((r) => ({
      id: r.id,
      purchasedAt: r.purchasedAt,
      totalAmount: Number(r.totalAmount),
      source: r.source,
      store: r.store,
      createdByUser: r.createdByUser,
      itemsCount: r._count.items,
    }));
  });

  typedApp.get('/receipts/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Receipts'],
      summary: 'Retorna detalhes e itens limpos de uma compra',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request) => {
    const receipt = await prisma.receipt.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
      include: {
        store: true,
        items: {
          include: {
            product: {
              select: { id: true, canonicalName: true, normalizedKey: true, unit: true },
            },
          },
        },
      },
    });

    if (!receipt) {
      throw new AppError('Compra não encontrada', 404, 'RECEIPT_NOT_FOUND');
    }

    return {
      ...receipt,
      totalAmount: Number(receipt.totalAmount),
      items: receipt.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        canonicalName: item.product.canonicalName,
        unit: item.product.unit,
        rawName: item.rawName,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        totalPrice: Number(item.totalPrice),
      })),
    };
  });

  typedApp.delete('/receipts/:id', {
    preHandler: [requireHousehold],
    schema: {
      tags: ['Receipts'],
      summary: 'Remove uma compra e a despesa vinculada',
      security: [{ bearerAuth: [] }],
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const existing = await prisma.receipt.findFirst({
      where: { id: request.params.id, householdId: request.householdId! },
    });

    if (!existing) {
      throw new AppError('Compra não encontrada', 404, 'RECEIPT_NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      await tx.expense.deleteMany({ where: { receiptId: existing.id } });
      await tx.receipt.delete({ where: { id: existing.id } });
      await tx.product.deleteMany({
        where: {
          householdId: request.householdId!,
          receiptItems: { none: {} },
        },
      });
    });

    return reply.status(204).send();
  });
}
