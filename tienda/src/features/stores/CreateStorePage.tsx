import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Store } from 'lucide-react';
import { storeApi } from '../../shared/api/client';
import type { MarketplaceStore } from '../../shared/api/contracts';

const SELLER_PORTAL_URL = import.meta.env.VITE_SELLER_PORTAL_URL ?? '/catalogo';

export function CreateStorePage() {
  const [storeName, setStoreName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdStore, setCreatedStore] = useState<MarketplaceStore | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await storeApi.registerStore({
        store_name: storeName.trim(),
        city: city.trim(),
        phone: phone.trim(),
        description: description.trim() || undefined,
        owner_name: ownerName.trim(),
        owner_email: ownerEmail.trim(),
        password,
      });
      setCreatedStore(res.store);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la tienda');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section section--dark section--page">
      <div className="container" style={{ maxWidth: '46rem' }}>
        <p className="eyebrow">NEXORA SaaS Marketplace</p>
        <h1 className="page-title"><Store size={26} style={{ verticalAlign: 'middle' }} /> Crea tu tienda en NEXORA</h1>
        <p className="muted" style={{ marginBottom: '1.5rem' }}>
          Publica tu catálogo, sube fotos de tus productos, controla tu inventario y responde preguntas y reseñas de clientes desde tu propio panel CRM.
        </p>

        {createdStore ? (
          <div className="seller-card">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 0 }}>
              <CheckCircle2 size={22} color="#16a34a" /> Solicitud recibida para "{createdStore.name}"
            </h2>
            <p className="muted">
              Tu tienda quedó registrada como pendiente de aprobación por el administrador.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
              <Link to={SELLER_PORTAL_URL} className="btn btn--primary btn--pill">
                Explorar catálogo
              </Link>
              <Link to={`/tienda/${createdStore.slug}`} className="btn btn--outline btn--pill">
                Ver perfil público
              </Link>
            </div>
          </div>
        ) : (
          <form className="seller-card form" onSubmit={onSubmit}>
            <div className="pdp-form__grid">
              <label>
                Nombre de tu tienda *
                <input required minLength={2} value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Ej. AutoPartes Central" />
              </label>
              <label>
                Ciudad *
                <input required minLength={2} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ej. Valencia" />
              </label>
              <label>
                Teléfono / WhatsApp *
                <input required type="tel" minLength={6} maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+584121234567" />
              </label>
              <label>
                Tu nombre completo *
                <input required minLength={2} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Nombre del responsable" />
              </label>
              <label>
                Correo de acceso al CRM *
                <input type="email" required value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="ventas@mitienda.com" />
              </label>
              <label>
                Contraseña (mín. 6 caracteres) *
                <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
            </div>
            <label>
              Descripción de tu tienda
              <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Especialistas en refrigeración vehicular, repuestos y accesorios..." />
            </label>
            {error && <p className="form__error">{error}</p>}
            <button className="btn btn--primary btn--pill" disabled={busy}>
              {busy ? 'Creando tienda…' : 'Crear mi tienda gratis'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
