import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { env } from './config/env.js';
import { errorHandler } from './lib/errors.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { householdRoutes } from './modules/households/households.routes.js';
import { categoryRoutes } from './modules/categories/categories.routes.js';
import { recurringBillRoutes } from './modules/recurring-bills/recurring-bills.routes.js';
import { expenseRoutes } from './modules/expenses/expenses.routes.js';
import { receiptRoutes } from './modules/receipts/receipts.routes.js';
import { productRoutes } from './modules/products/products.routes.js';
import { shoppingListRoutes } from './modules/shopping-list/shopping-list.routes.js';
import { irisRoutes } from './modules/iris/iris.routes.js';

export function buildApp() {
  const app = Fastify({
    logger: env.NODE_ENV === 'development',
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(errorHandler);

  app.register(cors, {
    origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(','),
  });

  app.register(rateLimit, {
    max: env.NODE_ENV === 'test' ? 1000 : 120,
    timeWindow: '1 minute',
  });

  app.register(jwt, {
    secret: env.JWT_SECRET,
    sign: {
      expiresIn: '7d',
    },
  });

  app.register(swagger, {
    openapi: {
      info: {
        title: 'Hestia API',
        description: 'API REST do Hestia — Gestão financeira doméstica, notas NFC-e e histórico de preços',
        version: '0.1.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
    transform: jsonSchemaTransform,
  });

  app.register(swaggerUi, {
    routePrefix: '/docs',
  });

  app.get('/health', {
    schema: {
      tags: ['Health'],
      summary: 'Verifica o status da API',
    },
  }, async () => {
    return {
      status: 'ok',
      service: 'hestia-api',
      timestamp: new Date().toISOString(),
    };
  });

  app.register(authRoutes);
  app.register(householdRoutes);
  app.register(categoryRoutes);
  app.register(recurringBillRoutes);
  app.register(expenseRoutes);
  app.register(receiptRoutes);
  app.register(productRoutes);
  app.register(shoppingListRoutes);
  app.register(irisRoutes);

  return app;
}
