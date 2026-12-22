import type { PaginatedData } from '../../../shared/contracts/api-response.js';

export type ProductLine = 'refrigeracion_vehicular' | 'variados_vehiculos';

export interface CategoryEntity {
  readonly category_id: number;
  readonly parent_id: number | null;
  readonly name: string;
  readonly slug: string;
  readonly subtitle: string | null;
  readonly description: string | null;
  readonly image_url: string | null;
  readonly product_line: ProductLine;
  readonly display_order: number;
  readonly is_featured: boolean;
  readonly is_active: boolean;
  readonly active_products_count: number;
}

export interface StoreProductSummary {
  readonly product_id: number;
  readonly store_id: number;
  readonly store_name: string;
  readonly store_slug: string;
  readonly sku: string;
  readonly oem_code: string | null;
  readonly name: string;
  readonly slug: string;
  readonly category_id: number;
  readonly category_name: string;
  readonly product_line: ProductLine;
  readonly brand: string | null;
  readonly vehicle_compatibility: string | null;
  readonly price: number;
  readonly compare_at_price: number | null;
  readonly currency: string;
  readonly stock_quantity: number;
  readonly in_stock: boolean;
  readonly rating_average: number;
  readonly rating_count: number;
  readonly thumbnail_url: string | null;
  readonly is_featured: boolean;
  readonly sold_count: number;
  readonly search_count: number;
  readonly popularity_score: number;
}

export interface TrendingSearchTerm {
  readonly term: string;
  readonly search_count: number;
}

export interface StoreProductDetail extends StoreProductSummary {
  readonly short_description: string | null;
  readonly description: string | null;
  readonly technical_specs: Record<string, unknown> | null;
  readonly store: {
    readonly store_id: number;
    readonly name: string;
    readonly slug: string;
    readonly city: string | null;
    readonly rating_average: number;
    readonly rating_count: number;
    readonly sales_count: number;
    readonly response_rate_pct: number;
    readonly is_verified: boolean;
  };
  readonly images: readonly {
    readonly product_image_id: number;
    readonly image_url: string;
    readonly image_alt: string;
    readonly display_order: number;
    readonly is_primary: boolean;
  }[];
  readonly related_products?: readonly StoreProductSummary[];
}

export interface CartValidationItem {
  readonly product_id: number;
  readonly price: number;
  readonly stock_quantity: number;
  readonly in_stock: boolean;
  readonly is_active: boolean;
}

export interface StoreProductQuery {
  readonly q?: string | undefined;
  readonly brand?: string | undefined;
  readonly vehicle?: string | undefined;
  readonly category_slug?: string | undefined;
  readonly store_slug?: string | undefined;
  readonly product_line?: ProductLine | undefined;
  readonly featured?: boolean | undefined;
  readonly in_stock?: boolean | undefined;
  readonly min_price?: number | undefined;
  readonly max_price?: number | undefined;
  readonly sort:
    | 'featured'
    | 'popular'
    | 'bestsellers'
    | 'most_searched'
    | 'price_asc'
    | 'price_desc'
    | 'newest'
    | 'rating_desc';
  readonly page: number;
  readonly page_size: number;
}

export interface CatalogRepositoryPort {
  listStoreCategories(featuredOnly?: boolean): Promise<readonly CategoryEntity[]>;
  listStoreProducts(query: StoreProductQuery): Promise<PaginatedData<StoreProductSummary>>;
  listTrendingSearches(limit: number): Promise<readonly TrendingSearchTerm[]>;
  validateCartProducts(productIds: readonly number[]): Promise<readonly CartValidationItem[]>;
  findStoreProductBySlug(slug: string): Promise<StoreProductDetail | null>;
}
