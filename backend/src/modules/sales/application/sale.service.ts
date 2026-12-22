import type { PoolConnection } from 'mariadb';
import type {
  CreateOrderInTxInput,
  SaleRepositoryPort,
} from '../domain/sale.repository.js';

export class SaleService {
  constructor(private readonly saleRepo: SaleRepositoryPort) {}

  createOrderInTx(conn: PoolConnection, input: CreateOrderInTxInput) {
    return this.saleRepo.createOrderInTx(conn, input);
  }
}
