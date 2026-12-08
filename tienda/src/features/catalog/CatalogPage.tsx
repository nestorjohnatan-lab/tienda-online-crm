import { useEffect, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { storeApi, useCategories, useTrendingSearches } from '../../shared/api/client';
import type { StoreProductSummary } from '../../shared/api/contracts';
import { mockProducts } from '../../shared/api/mock-data';
import { useSeo } from '../../shared/seo/useSeo';
import { ProductCard, ProductSkeleton } from '../../shared/ui/molecules/ProductCard';

const SORT_OPTIONS = [
  { value: 'popular', label: 'Ordenar: Relevancia y popularidad' },
  { value: 'bestsellers', label: 'Más vendidos' },
  { value: 'most_searched', label: 'Más buscados' },
  { value: 'rating_desc', label: 'Mejor valorados' },
  { value: 'price_asc', label: 'Menor precio' },
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'newest', label: 'Más recientes' },
] as const;

export function CatalogPage() {
  useSeo({
    title: 'Catálogo de Productos | NEXORA Market',
    description: 'Explora nuestro catálogo con stock en tiempo real, filtros por marca, compatibilidad y precio.',
  });

  const [params, setParams] = useSearchParams();
  const linea = params.get('linea') ?? '';
  const categoria = params.get('categoria') ?? '';
  const q = params.get('q') ?? '';
  const brand = params.get('brand') ?? '';
  const vehicle = params.get('vehicle') ?? '';
  const inStockOnly = params.get('in_stock') === 'true';
  const sort = params.get('sort') ?? 'popular';

  const [searchInput, setSearchInput] = useState(q);
  const [page, setPage] = useState(1);
  const [itemsState, setItemsState] = useState<readonly StoreProductSummary[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isFallback, setIsFallback] = useState(false);

  const categories = useCategories();
  const trending = useTrendingSearches(6);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== q) {
        const next = new URLSearchParams(params);
        if (searchInput.trim()) next.set('q', searchInput.trim());
        else next.delete('q');
        setParams(next, { replace: true });
      }
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [linea, categoria, q, brand, vehicle, inStockOnly, sort]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const qs = new URLSearchParams();
    if (linea) qs.set('product_line', linea);
    if (categoria) qs.set('category_slug', categoria);
    if (q) qs.set('q', q);
    if (brand) qs.set('brand', brand);
    if (vehicle) qs.set('vehicle', vehicle);
    if (inStockOnly) qs.set('in_stock', 'true');
    qs.set('sort', sort);
    qs.set('page', String(page));
    qs.set('page_size', '12');

    storeApi
      .products(`?${qs.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setIsFallback(false);
        setTotalPages(res.pagination?.total_pages ?? 1);
        setItemsState((prev) => (page === 1 ? res.items : [...prev, ...res.items]));
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setIsFallback(true);
        setTotalPages(1);
        setItemsState(mockProducts);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [linea, categoria, q, brand, vehicle, inStockOnly, sort, page]);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'linea') next.delete('categoria');
    setParams(next, { replace: true });
  };

  const items = isFallback
    ? itemsState
        .filter(
          (p) =>
            (!linea || p.product_line === linea) &&
            (!categoria || categories.data.find((c) => c.slug === categoria)?.category_id === p.category_id) &&
            (!inStockOnly || p.in_stock) &&
            (!brand || (p.brand ?? '').toLowerCase().includes(brand.toLowerCase())) &&
            (!vehicle || (p.vehicle_compatibility ?? '').toLowerCase().includes(vehicle.toLowerCase())) &&
            (!q ||
              `${p.name} ${p.sku} ${p.oem_code ?? ''} ${p.brand ?? ''} ${p.vehicle_compatibility ?? ''}`
                .toLowerCase()
                .includes(q.toLowerCase())),
        )
        .sort((a, b) => {
          if (sort === 'bestsellers') return (b.sold_count ?? 0) - (a.sold_count ?? 0);
          if (sort === 'most_searched') return (b.search_count ?? 0) - (a.search_count ?? 0);
          if (sort === 'price_asc') return a.price - b.price;
          if (sort === 'price_desc') return b.price - a.price;
          if (sort === 'rating_desc') return b.rating_average - a.rating_average;
          return (b.popularity_score ?? 0) - (a.popularity_score ?? 0);
        })
    : itemsState;

  return (
    <section className="section section--dark section--page">
      <div className="container">
        <p className="eyebrow">Marketplace</p>
        <h1 className="page-title">Explora el catálogo NEXORA</h1>

        <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
          <input
            type="search"
            placeholder="Buscar productos, marcas, SKU…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Buscar productos"
          />
          <div className="chips" role="group" aria-label="Línea de producto">
            {(
              [
                ['', 'Todos'],
                ['refrigeracion_vehicular', '❄ Refrigeración A/C'],
                ['variados_vehiculos', 'Variados'],
              ] as const
            ).map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={`chip ${linea === value ? 'is-active' : ''}`}
                onClick={() => update('linea', value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="filters__selects">
            <select value={categoria} onChange={(e) => update('categoria', e.target.value)} aria-label="Categoría">
              <option value="">Todas las categorías</option>
              {categories.data.map((c) => (
                <option key={c.category_id} value={c.slug}>{c.name}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Marca (ej. HP, Denso)"
              value={brand}
              onChange={(e) => update('brand', e.target.value)}
              aria-label="Filtrar por marca"
              className="filter-input-sm"
            />
            <input
              type="text"
              placeholder="Compatibilidad / Espec."
              value={vehicle}
              onChange={(e) => update('vehicle', e.target.value)}
              aria-label="Filtrar por compatibilidad"
              className="filter-input-sm"
            />
            <label className="chip" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => update('in_stock', e.target.checked ? 'true' : '')}
                style={{ marginRight: 6 }}
              />
              Solo en stock
            </label>
            <select value={sort} onChange={(e) => update('sort', e.target.value)} aria-label="Ordenar por">
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </form>

        {trending.data.length > 0 && (
          <div className="trending-bar" aria-label="Tendencias de búsqueda">
            <span className="trending-bar__label"><TrendingUp size={14} /> Tendencias:</span>
            {trending.data.map((t) => (
              <button
                key={t.term}
                type="button"
                className="chip chip--sm"
                onClick={() => update('q', t.term)}
              >
                {t.term}
              </button>
            ))}
          </div>
        )}

        {loading && page === 1 ? (
          <div className="grid grid--prods">
            {Array.from({ length: 8 }).map((_, i) => <ProductSkeleton key={i} />)}
          </div>
        ) : items.length === 0 ? (
          <p className="empty">No encontramos productos con esos filtros.</p>
        ) : (
          <>
            <div className="grid grid--prods">
              {items.map((p) => <ProductCard key={p.product_id} product={p} />)}
            </div>
            {!isFallback && page < totalPages && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
                <button
                  type="button"
                  className="btn btn--outline"
                  disabled={loading}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {loading ? 'Cargando…' : 'Cargar más productos'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
