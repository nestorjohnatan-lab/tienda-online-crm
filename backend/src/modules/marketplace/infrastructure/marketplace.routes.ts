import { Router } from 'express';
import { z } from 'zod';
import { okResponse } from '../../../shared/contracts/api-response.js';
import {
  authenticateJwt,
  optionalAuthenticateJwt,
  safeUrlSchema,
  validateBody,
  validateParams,
  validateQuery,
} from '../../../shared/infrastructure/http/middlewares.js';
import { setRefreshCookie } from '../../auth/infrastructure/auth.routes.js';
import type { MarketplaceService } from '../application/marketplace.service.js';

const slugParamSchema = z.object({
  slug: z.string().trim().min(2).max(160),
});

const productIdParamSchema = z.object({
  product_id: z.coerce.number().int().positive(),
});

const orderNumberParamSchema = z.object({
  order_number: z.string().trim().min(3).max(40),
});

const registerStoreSchema = z.object({
  owner_name: z.string().trim().min(2).max(150),
  owner_email: z.string().trim().email().max(190),
  password: z.string().min(6).max(128),
  store_name: z.string().trim().min(2).max(140),
  store_slug: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  city: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(40),
  logo_url: safeUrlSchema.nullable().optional(),
});

const askQuestionSchema = z.object({
  question_text: z.string().trim().min(5).max(600),
});

const createReviewSchema = z.object({
  order_number: z.string().trim().min(3).max(40),
  product_rating: z.coerce.number().int().min(1).max(5),
  seller_rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(140).nullable().optional(),
  comment: z.string().trim().min(5).max(1000),
});

const contactQuerySchema = z.object({
  contact: z.string().trim().min(4).max(190),
});

const buyerLookupSchema = z
  .object({
    tracking_token: z.string().trim().length(32).optional(),
    contact: z.string().trim().min(4).max(190).optional(),
  })
  .optional()
  .default({});

const buyerMessageSchema = z.object({
  tracking_token: z.string().trim().length(32).optional(),
  contact: z.string().trim().min(4).max(190).optional(),
  message_text: z.string().trim().min(1).max(1000),
});

export function createStoreMarketplaceRouter(service: MarketplaceService): Router {
  const router = Router();

  router.get('/stores', async (_req, res, next) => {
    try {
      const stores = await service.listPublicStores();
      res.status(200).json(okResponse(stores, 'Tiendas del marketplace obtenidas'));
    } catch (err) {
      next(err);
    }
  });

  router.get('/stores/:slug', validateParams(slugParamSchema), async (req, res, next) => {
    try {
      const store = await service.getPublicStoreBySlug(String(req.params.slug));
      res.status(200).json(okResponse(store, 'Perfil de tienda obtenido'));
    } catch (err) {
      next(err);
    }
  });

  router.post('/stores/register', validateBody(registerStoreSchema), async (req, res, next) => {
    try {
      const result = await service.registerStore({
        ...req.body,
        description: req.body.description ?? null,
        logo_url: req.body.logo_url ?? null,
        userAgent: req.header('user-agent') ?? null,
        ipAddress: req.ip ?? null,
      });

      setRefreshCookie(res, result.refresh_token);

      res.status(201).json(
        okResponse(
          {
            access_token: result.access_token,
            expires_in_seconds: result.expires_in_seconds,
            user: result.user,
            store: result.store,
          },
          'Tienda creada y sesión iniciada correctamente',
        ),
      );
    } catch (err) {
      next(err);
    }
  });

  // Q&A público por producto
  router.get('/products/:product_id/questions', validateParams(productIdParamSchema), async (req, res, next) => {
    try {
      const questions = await service.listProductQuestions(Number(req.params.product_id));
      res.status(200).json(okResponse(questions, 'Preguntas del producto obtenidas'));
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/products/:product_id/questions',
    authenticateJwt,
    validateParams(productIdParamSchema),
    validateBody(askQuestionSchema),
    async (req, res, next) => {
      try {
        const created = await service.askProductQuestion({
          product_id: Number(req.params.product_id),
          user_id: req.authUser!.user_id,
          customer_name: req.authUser!.full_name,
          customer_email: req.authUser!.email,
          question_text: req.body.question_text,
        });
        res.status(201).json(okResponse(created, 'Pregunta publicada'));
      } catch (err) {
        next(err);
      }
    },
  );

  // Reseñas verificadas por producto (lectura pública, escritura autenticada)
  router.get('/products/:product_id/reviews', validateParams(productIdParamSchema), async (req, res, next) => {
    try {
      const reviews = await service.listProductReviews(Number(req.params.product_id));
      res.status(200).json(okResponse(reviews, 'Reseñas del producto obtenidas'));
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/products/:product_id/reviews',
    authenticateJwt,
    validateParams(productIdParamSchema),
    validateBody(createReviewSchema),
    async (req, res, next) => {
      try {
        const created = await service.createVerifiedReview({
          product_id: Number(req.params.product_id),
          order_number: req.body.order_number,
          contact: req.authUser!.email,
          product_rating: req.body.product_rating,
          seller_rating: req.body.seller_rating,
          title: req.body.title ?? null,
          comment: req.body.comment,
        });
        res.status(201).json(okResponse(created, 'Reseña verificada publicada'));
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/my/orders', authenticateJwt, async (req, res, next) => {
    try {
      const orders = await service.listCustomerOrders(req.authUser!.email);
      res.status(200).json(okResponse(orders, 'Pedidos del cliente obtenidos'));
    } catch (err) {
      next(err);
    }
  });

  // Chat privado de pedido (Comprador -> Tienda)
  router.post(
    '/orders/:order_number/messages/lookup',
    optionalAuthenticateJwt,
    validateParams(orderNumberParamSchema),
    validateBody(buyerLookupSchema),
    async (req, res, next) => {
      try {
        const contactOrEmail = req.body.contact || req.authUser?.email || '';
        const data = await service.listBuyerOrderMessages(
          String(req.params.order_number),
          contactOrEmail,
          req.body.tracking_token,
          req.authUser?.user_id,
        );
        res.status(200).json(okResponse(data, 'Mensajes del pedido obtenidos'));
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/orders/:order_number/messages',
    optionalAuthenticateJwt,
    validateParams(orderNumberParamSchema),
    validateQuery(contactQuerySchema),
    async (req, res, next) => {
      try {
        const data = await service.listBuyerOrderMessages(
          String(req.params.order_number),
          String(req.query.contact),
          undefined,
          req.authUser?.user_id,
        );
        res.status(200).json(okResponse(data, 'Mensajes del pedido obtenidos'));
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/orders/:order_number/messages',
    optionalAuthenticateJwt,
    validateParams(orderNumberParamSchema),
    validateBody(buyerMessageSchema),
    async (req, res, next) => {
      try {
        const created = await service.sendBuyerOrderMessage({
          order_number: String(req.params.order_number),
          contact: req.body.contact || req.authUser?.email || '',
          tracking_token: req.body.tracking_token,
          auth_user_id: req.authUser?.user_id,
          message_text: req.body.message_text,
        });
        res.status(201).json(okResponse(created, 'Mensaje enviado a la tienda'));
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
