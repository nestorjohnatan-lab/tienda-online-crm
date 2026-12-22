import { Snowflake, TrendingUp, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useCategories, useProducts, useTrendingSearches } from '../../shared/api/client';
import { useSeo } from '../../shared/seo/useSeo';
import { ProductCard, ProductSkeleton } from '../../shared/ui/molecules/ProductCard';

const SORT_OPTIONS = [
  { value: 'popular', label: 'Ordenar por: Destacados' },
  { value: 'bestsellers', label: 'Más vendidos' },
  { value: 'most_searched', label: 'Más buscados' },
  { value: 'rating_desc', label: 'Promedio: opinión del cliente' },
  { value: 'price_asc', label: 'Precio: de menor a mayor' },
  { value: 'price_desc', label: 'Precio: de mayor a menor' },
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
  const inStockOnly = params.get('in_stock') === 'true';
  const sort = params.get('sort') ?? 'popular';

  const qs = new URLSearchParams();
  if (linea) qs.set('product_line', linea);
  if (categoria) qs.set('category_slug', categoria);
  if (q) qs.set('q', q);
  if (inStockOnly) qs.set('in_stock', 'true');
  qs.set('sort', sort);
  qs.set('page_size', '24');

  const categories = useCategories();
  const products = useProducts(`?${qs.toString()}`);
  const trending = useTrendingSearches(6);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'linea') next.delete('categoria');
    setParams(next, { replace: true });
  };

  const clearFilters = () => setParams(new URLSearchParams(), { replace: true });

  // Respaldo mock: filtrado y ordenamiento en el cliente solo si la API no respondió
  const items = products.isFallback
    ? products.data
      .filter(
        (p) =>
          (!linea || p.product_line === linea) &&
          (!categoria || categories.data.find((c) => c.slug === categoria)?.category_id === p.category_id) &&
          (!inStockOnly || p.in_stock) &&
          (!q || `${p.name} ${p.sku} ${p.vehicle_compatibility ?? ''}`.toLowerCase().includes(q.toLowerCase())),
      )
      .sort((a, b) => {
        if (sort === 'bestsellers') return (b.sold_count ?? 0) - (a.sold_count ?? 0);
        if (sort === 'most_searched') return (b.search_count ?? 0) - (a.search_count ?? 0);
        if (sort === 'price_asc') return a.price - b.price;
        if (sort === 'price_desc') return b.price - a.price;
        if (sort === 'rating_desc') return b.rating_average - a.rating_average;
        return (b.popularity_score ?? 0) - (a.popularity_score ?? 0);
      })
    : products.data;

  const activeCategoryName = categories.data.find((c) => c.slug === categoria)?.name;
  const hasFilters = Boolean(linea || categoria || q || inStockOnly);

  return (
    <div className="amz-canvas amz-catalog-page">
      <div className="amz-results-bar">
        <div className="container amz-results-bar__inner">
          <p className="amz-results-bar__count">
            {products.loading ? (
              'Buscando productos…'
            ) : (
              <>
                <strong>{items.length}</strong> {items.length === 1 ? 'resultado' : 'resultados'}
                {activeCategoryName && (
                  <>
                    {' '}en <strong>{activeCategoryName}</strong>
                  </>
                )}
                {q && (
                  <>
                    {' '}para <span className="amz-results-bar__q">“{q}”</span>
                  </>
                )}
              </>
            )}
            {hasFilters && (
              <button type="button" className="amz-results-bar__clear" onClick={clearFilters}>
                <X size={13} /> Limpiar filtros
              </button>
            )}
          </p>

          <label className="amz-results-bar__sort">
            <span className="sr-only">Ordenar resultados</span>
            <select value={sort} onChange={(e) => update('sort', e.target.value)} aria-label="Ordenar catálogo">
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="container amz-catalog-layout">
        <aside className="amz-sidebar" aria-label="Filtros del catálogo">
          <div className="amz-sidebar__block">
            <h2>Buscar en resultados</h2>
            <input
              type="search"
              placeholder="Nombre, marca o SKU…"
              value={q}
              onChange={(e) => update('q', e.target.value)}
              aria-label="Filtrar por palabra clave"
            />
          </div>

          <div className="amz-sidebar__block">
            <h2>Departamento</h2>
            <ul className="amz-sidebar__list">
              <li>
                <button
                  type="button"
                  className={!categoria ? 'is-active' : ''}
                  onClick={() => update('categoria', '')}
                >
                  Todos los departamentos
                </button>
              </li>
              {categories.data
                .filter((c) => !linea || c.product_line === linea)
                .map((c) => (
                  <li key={c.category_id}>
                    <button
                      type="button"
                      className={categoria === c.slug ? 'is-active' : ''}
                      onClick={() => update('categoria', categoria === c.slug ? '' : c.slug)}
                    >
                      {c.name}
                    </button>
                  </li>
                ))}
            </ul>
          </div>

          <div className="amz-sidebar__block">
            <h2>Disponibilidad</h2>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => update('in_stock', e.target.checked ? 'true' : '')}
              />
              Solo productos disponibles
            </label>
          </div>

          <div className="amz-sidebar__block">
            <h2>Línea</h2>
            <ul className="amz-sidebar__list">
              <li>
                <button type="button" className={linea === '' ? 'is-active' : ''} onClick={() => update('linea', '')}>
                  Todas las líneas
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={linea === 'refrigeracion_vehicular' ? 'is-active' : ''}
                  onClick={() => update('linea', linea === 'refrigeracion_vehicular' ? '' : 'refrigeracion_vehicular')}
                >
                  <Snowflake size={14} /> Refrigeración y Tech
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={linea === 'variados_vehiculos' ? 'is-active' : ''}
                  onClick={() => update('linea', linea === 'variados_vehiculos' ? '' : 'variados_vehiculos')}
                >
                  Variados y Accesorios
                </button>
              </li>
            </ul>
          </div>

          {trending.data.length > 0 && (
            <div className="amz-sidebar__block">
              <h2>
                <TrendingUp size={14} /> Más buscados
              </h2>
              <div className="amz-sidebar__tags">
                {trending.data.map((t) => (
                  <button
                    key={t.term}
                    type="button"
                    className={`amz-sidebar__tag ${q.toLowerCase() === t.term.toLowerCase() ? 'is-active' : ''}`}
                    onClick={() => update('q', q.toLowerCase() === t.term.toLowerCase() ? '' : t.term)}
                  >
                    {t.term}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <section className="amz-catalog-main" aria-label="Resultados">
          <h1 className="amz-catalog-main__title">Resultados</h1>
          <div className="grid grid--prods">
            {products.loading
              ? Array.from({ length: 8 }, (_, i) => <ProductSkeleton key={i} />)
              : items.map((p) => <ProductCard key={p.product_id} product={p} />)}
          </div>
          {!products.loading && items.length === 0 && (
            <div className="amz-catalog-empty">
              <p>No encontramos productos que coincidan con esos filtros.</p>
              <button type="button" className="btn btn--amz-gold" onClick={clearFilters}>
                Ver todos los productos
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
