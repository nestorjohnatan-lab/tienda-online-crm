import { describe, expect, it } from 'vitest';
import { errorResponse, okResponse } from '../../src/shared/contracts/api-response.js';
import { hashRequestPayload } from '../../src/shared/domain/idempotency-hash.js';

describe('Contrato de Datos Inmutable (API Response)', () => {
  it('construye sobre success estándar', () => {
    const res = okResponse({ id: 1 }, 'OK');
    expect(res).toEqual({
      status: 'success',
      data: { id: 1 },
      message: 'OK',
    });
  });

  it('construye sobre error estándar con detalles opcionales', () => {
    const res = errorResponse('VALIDATION_ERROR', 'Inválido', [
      { field: 'sku', issue: 'Requerido' },
    ]);
    expect(res.status).toBe('error');
    expect(res.data.code).toBe('VALIDATION_ERROR');
    expect(res.data.details).toHaveLength(1);
  });
});

describe('Idempotencia: hash determinista de payload', () => {
  it('genera el mismo SHA-256 para payloads iguales y distinto para payloads diferentes', () => {
    const h1 = hashRequestPayload({ product_id: 1, quantity: 2 });
    const h2 = hashRequestPayload({ product_id: 1, quantity: 2 });
    const h3 = hashRequestPayload({ product_id: 1, quantity: 3 });
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(64);
  });
});
