import { useEffect, useState } from 'react';
import type {
  ApiResponse,
  CartValidationItem,
  CreateStoreOrderRequest,
  CreateStoreOrderResponse,
  MarketplaceStore,
  OrderMessage,
  ProductDetail,
  ProductQuestion,
  ProductReview,
  RegisterCustomerRequest,
  StoreBanner,
  StoreCategory,
  StoreProductSummary,
  StoreSettings,
  StoreUser,
  TrendingSearchTerm,
  UpdateProfileRequest,
} from './contracts';
import { mockBanners, mockCategories, mockProducts, mockTrendingSearches } from './mock-data';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3100/api/v1';
export const API_ORIGIN = BASE_URL.replace(/\/api\/v1\/?$/, '');
export const resolveMediaUrl = (url: string | null | undefined): string => {
  if (!url) return '/media/products/compresor-ac.jpg';
  const trimmed = url.trim().replace(/\\/g, '/');
  if (!trimmed) return '/media/products/compresor-ac.jpg';
  if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith('data:')) return trimmed;
  if (trimmed.startsWith('/media/uploads/')) return `${API_ORIGIN}${trimmed}`;
  if (trimmed.startsWith('/uploads/')) return `${API_ORIGIN}${trimmed}`;
  if (trimmed.startsWith('uploads/')) return `${API_ORIGIN}/${trimmed}`;
  if (trimmed.startsWith('/public/uploads/')) return `${API_ORIGIN}${trimmed.replace(/^\/public/, '')}`;
  if (trimmed.startsWith('public/uploads/')) return `${API_ORIGIN}/${trimmed.replace(/^public\//, '')}`;
  return trimmed;
};
const TIMEOUT_MS = 4000;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      credentials: 'include',
      ...init,
      signal: controller.signal,
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      throw new Error(`Respuesta inesperada del servidor (HTTP ${res.status})`);
    }
    const json = (await res.json()) as ApiResponse<T>;
    if (!res.ok || json.status !== 'success') {
      throw new Error(json.message || `HTTP ${res.status}`);
    }
    return json.data;
  } finally {
    clearTimeout(timer);
  }
}

export interface AuthSessionResponse {
  readonly access_token: string;
  readonly expires_in_seconds: number;
  readonly user: StoreUser;
}

export const authApi = {
  register: (payload: RegisterCustomerRequest) =>
    request<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  login: (email: string, password: string) =>
    request<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
  refresh: () => request<AuthSessionResponse>('/auth/refresh', { method: 'POST' }),
  logout: () => request<{ logged_out: boolean }>('/auth/logout', { method: 'POST' }),
  updateMe: (payload: UpdateProfileRequest, accessToken: string) =>
    request<{ user: StoreUser }>('/auth/me', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),
};

export interface Paginated<T> {
  readonly items: readonly T[];
  readonly pagination?: {
    readonly page: number;
    readonly page_size: number;
    readonly total_items: number;
    readonly total_pages: number;
  };
}

export const storeApi = {
  banners: () => request<Paginated<StoreBanner>>('/store/banners'),
  categories: () => request<Paginated<StoreCategory>>('/store/categories'),
  products: (qs: string) => request<Paginated<StoreProductSummary>>(`/store/products${qs}`),
  trendingSearches: (limit = 6) =>
    request<{ items: readonly TrendingSearchTerm[] }>(`/store/trending-searches?limit=${limit}`),
  settings: () => request<StoreSettings>('/store/settings'),
  validateCart: (productIds: readonly number[]) =>
    request<{ items: readonly CartValidationItem[] }>('/store/cart/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_ids: productIds }),
    }),
  createOrder: (payload: CreateStoreOrderRequest, idempotencyKey: string, accessToken?: string | null) =>
    request<CreateStoreOrderResponse>('/store/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(payload),
    }),
  productBySlug: (slug: string) => request<ProductDetail>(`/store/products/${encodeURIComponent(slug)}`),
  stores: () => request<readonly MarketplaceStore[]>('/store/stores'),
  storeBySlug: (slug: string) => request<MarketplaceStore>(`/store/stores/${encodeURIComponent(slug)}`),
  registerStore: (payload: {
    owner_name: string;
    owner_email: string;
    password: string;
    store_name: string;
    city: string;
    phone: string;
    description?: string;
  }) =>
    request<{ store: MarketplaceStore; user: StoreUser; access_token: string }>('/store/stores/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  productQuestions: (productId: number) =>
    request<readonly ProductQuestion[]>(`/store/products/${productId}/questions`),
  askQuestion: (productId: number, questionText: string, accessToken: string) =>
    request<ProductQuestion>(`/store/products/${productId}/questions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ question_text: questionText }),
    }),
  productReviews: (productId: number) =>
    request<readonly ProductReview[]>(`/store/products/${productId}/reviews`),
  createReview: (
    productId: number,
    payload: {
      order_number: string;
      product_rating: number;
      seller_rating: number;
      title?: string;
      comment: string;
    },
    accessToken: string,
  ) =>
    request<ProductReview>(`/store/products/${productId}/reviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),
  myOrders: (accessToken: string) =>
    request<
      readonly {
        order_id: number;
        order_number: string;
        order_status: string;
        total_amount: number;
        currency: string;
        store_name: string;
        tracking_token?: string;
        created_at: string;
        items: readonly { product_id: number; product_name: string; quantity: number }[];
      }[]
    >('/store/my/orders', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  lookupOrderMessages: (
    orderNumber: string,
    payload: { tracking_token?: string; contact?: string },
    accessToken?: string | null,
  ) =>
    request<{ order_id: number; store_id: number; customer_name: string; messages: readonly OrderMessage[] }>(
      `/store/orders/${encodeURIComponent(orderNumber)}/messages/lookup`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(payload),
      },
    ),
  sendOrderMessage: (
    orderNumber: string,
    payload: { tracking_token?: string; contact?: string; message_text: string },
    accessToken?: string | null,
  ) =>
    request<OrderMessage>(`/store/orders/${encodeURIComponent(orderNumber)}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(payload),
    }),
};

export interface RemoteState<T> {
  readonly data: T;
  readonly loading: boolean;
  readonly isFallback: boolean;
}

/** Estado del servidor con Graceful Degradation: si la API falla, usa contrato mock. */
export function useRemote<T>(load: () => Promise<T>, fallback: T, deps: readonly unknown[]): RemoteState<T> {
  const [state, setState] = useState<RemoteState<T>>({ data: fallback, loading: true, isFallback: false });

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    load()
      .then((data) => !cancelled && setState({ data, loading: false, isFallback: false }))
      .catch(() => !cancelled && setState({ data: fallback, loading: false, isFallback: true }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}

const CACHE_TTL_MS = 60_000;
interface CacheEntry<T> {
  value?: T;
  expiresAt: number;
  inFlight?: Promise<T>;
}
const sharedCache = new Map<string, CacheEntry<unknown>>();

function cachedLoad<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const existing = sharedCache.get(key) as CacheEntry<T> | undefined;
  if (existing?.value !== undefined && existing.expiresAt > now) {
    return Promise.resolve(existing.value);
  }
  if (existing?.inFlight) {
    return existing.inFlight;
  }
  const inFlight = loader()
    .then((value) => {
      sharedCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
      return value;
    })
    .catch((err) => {
      sharedCache.delete(key);
      throw err;
    });
  sharedCache.set(key, { value: existing?.value, expiresAt: existing?.expiresAt ?? 0, inFlight });
  return inFlight;
}

export const useBanners = () =>
  useRemote(() => cachedLoad('banners', () => storeApi.banners().then((d) => d.items)), mockBanners, []);

export const useCategories = () =>
  useRemote(() => cachedLoad('categories', () => storeApi.categories().then((d) => d.items)), mockCategories, []);

export const useProducts = (qs: string) =>
  useRemote(() => storeApi.products(qs).then((d) => d.items), mockProducts, [qs]);

export const useTrendingSearches = (limit = 6) =>
  useRemote(() => storeApi.trendingSearches(limit).then((d) => d.items), mockTrendingSearches, [limit]);
