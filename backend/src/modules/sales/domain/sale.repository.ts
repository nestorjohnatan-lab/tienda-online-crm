import type { PoolConnection } from 'mariadb';

export type OrderStatus =
  | 'pendiente'
  | 'confirmado'
  | 'pagado'
  | 'despachado'
  | 'entregado'
  | 'cancelado';

export type SalesChannel = 'tienda_web';
export type PaymentMethod =
  | 'efectivo'
  | 'transferencia'
  | 'tarjeta'
  | 'pago_movil'
  | 'zelle'
  | 'binance'
  | 'otro';

export interface OrderItemInput {
  readonly product_id: number;
  readonly quantity: number;
}

export interface CreateOrderInTxInput {
  readonly customer_id?: number | undefined;
  readonly customer?: {
    readonly full_name: string;
    readonly email: string | null;
    readonly phone: string;
    readonly document_id: string | null;
    readonly shipping_address: string | null;
    readonly city: string | null;
  } | undefined;
  readonly sales_channel: SalesChannel;
  readonly payment_method: PaymentMethod;
  readonly discount_amount: number;
  readonly shipping_address: string | null;
  readonly delivery_type?: 'delivery' | 'retira_tienda' | undefined;
  readonly shipping_agency?: string | null | undefined;
  readonly notes: string | null;
  readonly payment_reference?: string | null | undefined;
  readonly payment_receipt_data?: string | null | undefined;
  readonly authenticated_user_id?: number | null | undefined;
  readonly assigned_user_id: number | null;
  readonly items: readonly OrderItemInput[];
}

export interface CreatedOrderSummary {
  readonly order_id: number;
  readonly order_number: string;
  readonly order_status: OrderStatus;
  readonly subtotal: number;
  readonly tax_amount: number;
  readonly delivery_fee?: number;
  readonly shipping_agency?: string | null;
  readonly discount_amount: number;
  readonly total_amount: number;
  readonly currency: string;
  readonly tracking_token?: string;
  readonly created_at: string;
}

export interface SaleRepositoryPort {
  createOrderInTx(conn: PoolConnection, input: CreateOrderInTxInput): Promise<CreatedOrderSummary>;
}
