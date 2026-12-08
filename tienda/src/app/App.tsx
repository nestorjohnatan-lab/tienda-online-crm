import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Search, ShoppingCart, WifiOff } from 'lucide-react';
import { NexoraLogo } from '../shared/ui/atoms/NexoraLogo';
import { CartDrawer } from '../shared/ui/organisms/CartDrawer';
import { useCart } from '../shared/cart/CartContext';
import { CustomerAuthProvider } from '../shared/auth/CustomerAuthContext';
import { StoreSettingsProvider, useStoreSettings } from '../shared/settings/StoreSettingsContext';

const HomePage = lazy(() => import('../features/home/HomePage').then((m) => ({ default: m.HomePage })));
const CatalogPage = lazy(() => import('../features/catalog/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const CategoriesPage = lazy(() => import('../features/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage })));
const CartPage = lazy(() => import('../features/cart-checkout/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('../features/cart-checkout/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const ProductDetailPage = lazy(() => import('../features/product-detail/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })));
const StoreProfilePage = lazy(() => import('../features/stores/StoreProfilePage').then((m) => ({ default: m.StoreProfilePage })));
const CreateStorePage = lazy(() => import('../features/stores/CreateStorePage').then((m) => ({ default: m.CreateStorePage })));
const OrderTrackingPage = lazy(() => import('../features/orders/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage })));
const CustomerAccountPage = lazy(() => import('../features/account/CustomerAccountPage').then((m) => ({ default: m.CustomerAccountPage })));

function Header() {
  const { count, setOpen } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q') ?? '';
    setSearchTerm(q);
  }, [location.search]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    navigate(q ? `/catalogo?q=${encodeURIComponent(q)}` : '/catalogo');
  };

  return (
    <header className="header">
      <div className="container header__inner">
        <Link to="/" className="brand" aria-label="NEXORA Market, inicio">
          <NexoraLogo subtitle="MARKET" />
        </Link>

        <nav className="nav" aria-label="Principal">
          <NavLink to="/" end>Inicio</NavLink>
          <NavLink to="/catalogo">Catálogo</NavLink>
          <NavLink to="/categorias">Categorías</NavLink>
          <NavLink to="/mis-compras">Mis compras</NavLink>
          <NavLink to="/mi-cuenta">Mi cuenta</NavLink>
          <NavLink to="/vender">Vender</NavLink>
          <NavLink to="/carrito">Carrito</NavLink>
        </nav>

        <div className="header__actions">
          <form className="header__search" onSubmit={handleSearch} role="search">
            <input
              type="search"
              placeholder="Buscar productos, marcas, SKU..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Buscar productos"
            />
            <button type="submit" aria-label="Buscar">
              <Search size={15} />
            </button>
          </form>

          <button
            className="cart-btn"
            onClick={() => setOpen(true)}
            aria-label={`Abrir carrito, ${count} artículos`}
          >
            <ShoppingCart size={18} strokeWidth={2} />
            <span className="cart-btn__count">{count}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__brand">
          <NexoraLogo subtitle="MARKET" size="sm" />
          <small className="footer__tagline">Tu marketplace multi-categoría con stock en tiempo real.</small>
        </div>
        <nav aria-label="Pie de página">
          <Link to="/">Inicio</Link>
          <Link to="/catalogo">Catálogo</Link>
          <Link to="/categorias">Categorías</Link>
          <Link to="/checkout">Checkout</Link>
        </nav>
        <small className="footer__copy">© 2026 NEXORA · Marketplace</small>
      </div>
    </footer>
  );
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function OfflineBanner() {
  const { isFallback, loading } = useStoreSettings();
  if (loading || !isFallback) return null;
  return (
    <div className="offline-banner" role="status">
      <div className="container offline-banner__inner">
        <WifiOff size={15} />
        <span>Modo sin conexión: mostrando catálogo de respaldo. Algunas acciones en vivo pueden no estar disponibles.</span>
      </div>
    </div>
  );
}

export function App() {
  return (
    <StoreSettingsProvider>
      <CustomerAuthProvider>
        <ScrollTop />
        <Header />
        <OfflineBanner />
        <main>
          <Suspense
            fallback={
              <section className="section section--page">
                <div className="container">
                  <div className="skeleton-line" style={{ width: '40%', height: 28 }} />
                  <div className="skeleton-card" style={{ marginTop: 16, height: 240 }} />
                </div>
              </section>
            }
          >
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/catalogo" element={<CatalogPage />} />
              <Route path="/producto/:slug" element={<ProductDetailPage />} />
              <Route path="/tienda/:slug" element={<StoreProfilePage />} />
              <Route path="/vender" element={<CreateStorePage />} />
              <Route path="/mis-compras" element={<OrderTrackingPage />} />
              <Route path="/mi-cuenta" element={<CustomerAccountPage />} />
              <Route path="/categorias" element={<CategoriesPage />} />
              <Route path="/carrito" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route
                path="*"
                element={
                  <section className="section section--dark section--page">
                    <div className="container">
                      <h1 className="page-title">Página no encontrada</h1>
                      <Link to="/" className="link-arrow link-arrow--dark">Volver al inicio →</Link>
                    </div>
                  </section>
                }
              />
            </Routes>
          </Suspense>
        </main>
        <Footer />
        <CartDrawer />
      </CustomerAuthProvider>
    </StoreSettingsProvider>
  );
}
