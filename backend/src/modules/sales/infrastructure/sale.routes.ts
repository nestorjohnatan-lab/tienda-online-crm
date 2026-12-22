import { Router } from 'express';
import { z } from 'zod';
import { okResponse } from '../../../shared/contracts/api-response.js';
import { runIdempotentTransaction } from '../../../shared/infrastructure/http/idempotency.js';
import {
  optionalAuthenticateJwt,
  validateBody,
} from '../../../shared/infrastructure/http/middlewares.js';
import type { SaleService } from '../application/sale.service.js';

const paymentMethodEnum = z.enum([
  'efectivo',
  'transferencia',
  'tarjeta',
  'pago_movil',
  'zelle',
  'binance',
  'otro',
]);

const orderItemSchema = z.object({
  product_id: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive().max(1000),
});

const DIGITAL_PAYMENT_METHODS = new Set(['pago_movil', 'transferencia', 'zelle', 'binance']);

const createStoreOrderSchema = z
  .object({
    customer: z.object({
      full_name: z.string().trim().min(2).max(150),
      email: z.string().trim().email().max(190),
      phone: z.string().trim().min(6).max(40),
      document_id: z.string().trim().max(20).nullable().optional().default(null),
      shipping_address: z.string().trim().min(5).max(300),
      city: z.string().trim().min(2).max(100),
    }),
    delivery_type: z.enum(['delivery', 'retira_tienda']).optional().default('delivery'),
    shipping_agency: z.string().trim().max(80).nullable().optional().default(null),
    payment_method: paymentMethodEnum,
    payment_reference: z.string().trim().max(100).nullable().optional().default(null),
    notes: z.string().trim().max(1000).nullable().optional().default(null),
    payment_receipt_data: z
      .string()
      .max(3_500_000, 'La captura de pago excede el tamaño permitido')
      .refine(
        (v) => /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(v),
        'El comprobante debe ser una imagen JPEG, PNG o WebP válida',
      )
      .nullable()
      .optional()
      .default(null),
    items: z.array(orderItemSchema).min(1).max(50),
  })
  .superRefine((data, ctx) => {
    if (
      DIGITAL_PAYMENT_METHODS.has(data.payment_method) &&
      !data.payment_receipt_data &&
      (!data.payment_reference || data.payment_reference.trim().length < 4)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['payment_receipt_data'],
        message: 'Para pagos digitales debes adjuntar comprobante o indicar número de referencia',
      });
    }
  });

export function createStoreOrderRouter(saleService: SaleService): Router {
  const router = Router();

  router.post(
    '/',
    optionalAuthenticateJwt,
    validateBody(createStoreOrderSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createStoreOrderSchema>;
        const result = await runIdempotentTransaction(
          req,
          'POST /api/v1/store/orders',
          async (conn) => {
            const order = await saleService.createOrderInTx(conn, {
              customer: body.customer,
              sales_channel: 'tienda_web',
              payment_method: body.payment_method,
              discount_amount: 0,
              shipping_address: `${body.customer.shipping_address} (${body.customer.city})`,
              delivery_type: body.delivery_type,
              shipping_agency: body.shipping_agency,
              notes: body.notes,
              payment_reference: body.payment_reference,
              payment_receipt_data: body.payment_receipt_data,
              authenticated_user_id: req.authUser?.user_id ?? null,
              assigned_user_id: null,
              items: body.items,
            });
            return {
              statusCode: 201,
              body: okResponse(order, 'Pedido registrado correctamente'),
            };
          },
        );
        res.status(result.statusCode).json(result.body);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
