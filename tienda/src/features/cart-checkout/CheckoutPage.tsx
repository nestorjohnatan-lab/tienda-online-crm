import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, Copy, CreditCard, ImagePlus, MessageSquare, Receipt, Trash2, UserCheck } from 'lucide-react';
import { storeApi } from '../../shared/api/client';
import { useStoreSettings } from '../../shared/settings/StoreSettingsContext';
import type {
  CreateStoreOrderRequest,
  CreateStoreOrderResponse,
} from '../../shared/api/contracts';
import { useCustomerAuth } from '../../shared/auth/CustomerAuthContext';
import { useCart } from '../../shared/cart/CartContext';
import { useSeo } from '../../shared/seo/useSeo';
import { money, moneyBs } from '../../shared/ui/molecules/ProductCard';

type CheckoutPaymentMethod = 'pago_movil' | 'transferencia' | 'zelle' | 'binance' | 'efectivo';
const DIGITAL_METHODS: readonly CheckoutPaymentMethod[] = ['pago_movil', 'transferencia', 'zelle', 'binance'];

const PAYMENT_OPTIONS: readonly { readonly value: CheckoutPaymentMethod; readonly label: string }[] = [
  { value: 'pago_movil', label: 'Pago móvil' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'zelle', label: 'Zelle' },
  { value: 'binance', label: 'Binance Pay' },
  { value: 'efectivo', label: 'Efectivo' },
];

type Step = 1 | 2 | 3;

export function CheckoutPage() {
  useSeo({
    title: 'Finalizar Pedido | NEXORA Market',
    description: 'Checkout seguro con envío coordinado, múltiples métodos de pago y confirmación inmediata.',
  });

  const { selectedLines, selectedCount, selectedTotal, clearSelected } = useCart();
  const { data: settings, isFallback } = useStoreSettings();
  const { user, accessToken, login, register, logout } = useCustomerAuth();
  const idempotencyKey = useRef(crypto.randomUUID());

  const [step, setStep] = useState<Step>(1);
  const [authMode, setAuthMode] = useState<'guest' | 'register' | 'login'>('guest');

  // Datos de contacto / envío conservados entre pasos
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [password, setPassword] = useState('');
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'retira_tienda'>('delivery');
  const [shippingAgency, setShippingAgency] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('pago_movil');
  const [paymentReference, setPaymentReference] = useState('');
  const [receiptData, setReceiptData] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<CreateStoreOrderResponse | null>(null);

  useEffect(() => {
    if (!user) return;
    setFullName((prev) => prev || user.full_name);
    setEmail((prev) => prev || user.email);
    setPhone((prev) => prev || user.phone || '');
    setAddress((prev) => prev || user.shipping_address || '');
    setCity((prev) => prev || user.city || '');
    setDocumentId((prev) => prev || user.document_id || '');
  }, [user]);

  useEffect(() => {
    const firstEnabled = PAYMENT_OPTIONS.find((opt) => {
      if (opt.value === 'efectivo') return true;
      const acc = settings.payment_accounts[opt.value];
      return Boolean(acc?.enabled);
    });
    if (firstEnabled) setPaymentMethod(firstEnabled.value);
  }, [settings.payment_accounts]);

  // Regenerar Idempotency-Key si cambia el pedido o método tras un intento
  useEffect(() => {
    idempotencyKey.current = crypto.randomUUID();
  }, [selectedLines, paymentMethod, paymentReference, receiptData, notes, deliveryType, shippingAgency]);

  if (done) {
    const waPhone = settings.whatsapp_phone?.replace(/[^\d]/g, '');
    const waText = encodeURIComponent(
      `Hola, acabo de registrar el pedido ${done.order_number} por ${money(done.total_amount, done.currency)}.`,
    );
    return (
      <section className="section section--dark section--page">
        <div className="container narrow">
          <div className="checkout-card checkout-done">
            <div className="checkout-done__icon">
              <CheckCircle2 size={36} />
            </div>
            <h1 className="page-title">¡Pedido registrado!</h1>
            <p>
              Tu número de orden es <strong className="accent checkout-done__order">{done.order_number}</strong>{' '}
              <button
                type="button"
                className="btn-copy"
                onClick={() => copyValue('order_num', done.order_number)}
                style={{ marginLeft: 6 }}
              >
                {copiedField === 'order_num' ? <Check size={13} /> : <Copy size={13} />}
                {copiedField === 'order_num' ? 'Copiado' : 'Copiar'}
              </button>{' '}
              por <strong className="tabular-nums">{money(done.total_amount, done.currency)}</strong>.
            </p>
            <p className="muted">Nuestro equipo verificará tu pago y coordinará el despacho.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 12 }}>
              <Link to={`/mis-compras?orden=${encodeURIComponent(done.order_number)}`} className="btn btn--primary btn--pill">
                <MessageSquare size={15} /> Seguir pedido / Chat
              </Link>
              {user && (
                <Link to="/mi-cuenta" className="btn btn--outline btn--pill">
                  Ir a Mi Cuenta
                </Link>
              )}
              {waPhone && (
                <a
                  href={`https://wa.me/${waPhone}?text=${waText}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn--outline btn--pill"
                >
                  Enviar por WhatsApp
                </a>
              )}
              <Link to="/" className="btn btn--outline btn--pill">Volver a la tienda</Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (selectedLines.length === 0) {
    return (
      <section className="section section--dark section--page">
        <div className="container narrow">
          <h1 className="page-title">Finalizar pedido</h1>
          <p className="empty">
            No tienes productos seleccionados en tu carrito.{' '}
            <Link to="/carrito" className="link-arrow link-arrow--dark">Ir al carrito →</Link>
          </p>
        </div>
      </section>
    );
  }

  const handleStep1Submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      if (user || authMode === 'guest') {
        setStep(2);
        return;
      }
      if (authMode === 'register') {
        await register({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
          document_id: documentId.trim() || null,
          shipping_address: address.trim(),
          city: city.trim(),
        });
        setStep(2);
      } else {
        await login(email.trim(), password);
        setStep(2);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el acceso');
    } finally {
      setBusy(false);
    }
  };

  const handleReceiptUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('El comprobante debe ser una imagen JPEG, PNG o WEBP válida');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('La captura no debe superar 2 MB');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setReceiptData(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const copyValue = (key: string, value: string) => {
    if (!value) return;
    void navigator.clipboard.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1600);
  };

  const handleStep3Submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    const payload: CreateStoreOrderRequest = {
      customer: {
        full_name: (fullName || user?.full_name || '').trim(),
        email: (email || user?.email || '').trim(),
        phone: phone.trim(),
        ...(documentId.trim() ? { document_id: documentId.trim() } : {}),
        shipping_address: address.trim(),
        city: city.trim(),
      },
      delivery_type: deliveryType,
      ...(deliveryType === 'delivery' && shippingAgency ? { shipping_agency: shippingAgency } : {}),
      payment_method: paymentMethod,
      ...(paymentReference.trim() ? { payment_reference: paymentReference.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(receiptData ? { payment_receipt_data: receiptData } : {}),
      items: selectedLines.map((l) => ({
        product_id: l.product.product_id,
        quantity: l.quantity,
      })),
    };

    try {
      const order = await storeApi.createOrder(payload, idempotencyKey.current, accessToken);
      if (order.tracking_token) {
        sessionStorage.setItem(`nexora_order_token_${order.order_number}`, order.tracking_token);
      }
      setDone(order);
      clearSelected();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el pedido');
    } finally {
      setBusy(false);
    }
  };

  const qualifiesFree = settings.free_shipping_enabled && selectedTotal >= settings.free_shipping_threshold;

  return (
    <section className="section section--dark section--page">
      <div className="container narrow">
        <p className="eyebrow">Checkout seguro</p>
        <h1 className="page-title">Finalizar pedido</h1>

        {/* Indicador de 3 pasos (Mobile-First) */}
        <ol className="stepper" aria-label="Pasos del checkout">
          <li className={step === 1 ? 'is-active' : step > 1 ? 'is-done' : ''} aria-current={step === 1 ? 'step' : undefined}>
            <span>{step > 1 ? <Check size={13} /> : '1'}</span>
            <strong>Cuenta</strong>
          </li>
          <li className={step === 2 ? 'is-active' : step > 2 ? 'is-done' : ''} aria-current={step === 2 ? 'step' : undefined}>
            <span>{step > 2 ? <Check size={13} /> : '2'}</span>
            <strong>Confirmar monto</strong>
          </li>
          <li className={step === 3 ? 'is-active' : ''} aria-current={step === 3 ? 'step' : undefined}>
            <span>3</span>
            <strong>Formas de pago</strong>
          </li>
        </ol>

        {/* PASO 1: REGISTRARSE Y CREAR CUENTA */}
        {step === 1 && (
          <form className="checkout-card form" onSubmit={handleStep1Submit}>
            <div className="checkout-card__head">
              <h2><UserCheck size={18} /> Paso 1: Registro y Cuenta</h2>
              {!user && (
                <div className="auth-switch" role="tablist" aria-label="Modo de compra">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'guest'}
                    className={authMode === 'guest' ? 'is-active' : ''}
                    onClick={() => { setAuthMode('guest'); setError(null); }}
                  >
                    Invitado
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'register'}
                    className={authMode === 'register' ? 'is-active' : ''}
                    onClick={() => { setAuthMode('register'); setError(null); }}
                  >
                    Crear cuenta
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'login'}
                    className={authMode === 'login' ? 'is-active' : ''}
                    onClick={() => { setAuthMode('login'); setError(null); }}
                  >
                    Ya tengo cuenta
                  </button>
                </div>
              )}
            </div>

            {user ? (
              <>
                <div className="account-box">
                  <div>
                    <strong>{user.full_name}</strong>
                    <small>{user.email}</small>
                  </div>
                  <button
                    type="button"
                    className="amz-link"
                    onClick={() => void logout()}
                  >
                    Usar otra cuenta
                  </button>
                </div>
                <label>
                  Teléfono de contacto
                  <input required minLength={6} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0414-0000000" />
                </label>
                <label>
                  Dirección de envío
                  <input required minLength={5} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, edificio, referencia..." />
                </label>
                <label>
                  Ciudad
                  <input required minLength={2} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ciudad Bolívar" />
                </label>
              </>
            ) : authMode === 'register' || authMode === 'guest' ? (
              <>
                <label>
                  Nombre completo
                  <input required minLength={2} maxLength={150} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
                </label>
                <div className="checkout-grid-2">
                  <label>
                    Correo electrónico
                    <input type="email" required maxLength={190} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                  </label>
                  {authMode === 'register' && (
                    <label>
                      Crear contraseña (mín. 6 caracteres)
                      <input type="password" required minLength={6} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
                    </label>
                  )}
                </div>
                <div className="checkout-grid-2">
                  <label>
                    Tipo de entrega
                    <select value={deliveryType} onChange={(e) => setDeliveryType(e.target.value as 'delivery' | 'retira_tienda')}>
                      <option value="delivery">Envío / Delivery</option>
                      <option value="retira_tienda">Retiro en tienda</option>
                    </select>
                  </label>
                  {deliveryType === 'delivery' && (
                    <label>
                      Agencia de envío (opcional)
                      <select value={shippingAgency} onChange={(e) => setShippingAgency(e.target.value)}>
                        <option value="">Coordinar con asesor</option>
                        {(settings.shipping_agencies ?? ['MRW', 'Zoom', 'Tealca', 'Domesa']).map((ag) => (
                          <option key={ag} value={ag}>{ag}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="checkout-grid-2">
                  <label>
                    Teléfono
                    <input type="tel" required minLength={6} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
                  </label>
                  <label>
                    Cédula / RIF (opcional)
                    <input value={documentId} onChange={(e) => setDocumentId(e.target.value)} placeholder="V-18234567" />
                  </label>
                </div>
                <label>
                  Dirección de envío
                  <input required minLength={5} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" />
                </label>
                <label>
                  Ciudad
                  <input required minLength={2} value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" />
                </label>
              </>
            ) : (
              <>
                <label>
                  Correo electrónico
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                </label>
                <label>
                  Contraseña
                  <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                </label>
                <div className="checkout-grid-2">
                  <label>
                    Teléfono de entrega
                    <input type="tel" required minLength={6} value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </label>
                  <label>
                    Ciudad
                    <input required minLength={2} value={city} onChange={(e) => setCity(e.target.value)} />
                  </label>
                </div>
                <label>
                  Dirección de envío
                  <input required minLength={5} value={address} onChange={(e) => setAddress(e.target.value)} />
                </label>
              </>
            )}

            {error && <p className="form__error" role="alert">{error}</p>}

            <button className="btn btn--primary btn--pill btn--block" disabled={busy}>
              {busy ? 'Procesando…' : user ? 'Continuar a Confirmar Monto →' : authMode === 'register' ? 'Crear cuenta y continuar →' : 'Iniciar sesión y continuar →'}
            </button>
          </form>
        )}

        {/* PASO 2: CONFIRMAR EL MONTO */}
        {step === 2 && (
          <div className="checkout-card form">
            <div className="checkout-card__head">
              <h2><Receipt size={18} /> Paso 2: Confirmar monto</h2>
            </div>

            <div className="confirm-lines">
              {selectedLines.map(({ product, quantity }) => (
                <div key={product.product_id} className="confirm-line">
                  <div>
                    <strong>{product.name}</strong>
                    <small>{product.sku} · Cantidad: {quantity}</small>
                  </div>
                  <strong className="tabular-nums">{money(product.price * quantity, product.currency)}</strong>
                </div>
              ))}
            </div>

            <div className="confirm-totals">
              <div><span>Productos ({selectedCount})</span><strong className="tabular-nums">{money(selectedTotal, settings.currency)}</strong></div>
              <div><span>Envío</span><strong className={qualifiesFree ? 'is-free-txt' : ''}>{qualifiesFree ? 'GRATIS' : 'Por coordinar'}</strong></div>
              <div className="confirm-totals__grand">
                <span>Monto total a pagar</span>
                <div>
                  <strong className="tabular-nums">{money(selectedTotal, settings.currency)}</strong>
                  {settings.show_bs_prices && settings.bcv_rate > 0 && (
                    <span className="price-bs">
                      {moneyBs(selectedTotal, settings.bcv_rate)} (Tasa BCV: {settings.bcv_rate})
                    </span>
                  )}
                </div>
              </div>
            </div>

            <p className="confirm-ship">
              Entrega para <strong>{fullName || user?.full_name}</strong> · {address}, {city} ({phone})
            </p>

            <div className="checkout-actions">
              <button type="button" className="btn btn--outline" onClick={() => setStep(1)}>
                <ArrowLeft size={15} /> Volver
              </button>
              <button type="button" className="btn btn--primary btn--pill" onClick={() => setStep(3)}>
                Confirmar monto e ir a pagar →
              </button>
            </div>
          </div>
        )}

        {/* PASO 3: FORMAS DE PAGO */}
        {step === 3 && (
          <form className="checkout-card form" onSubmit={handleStep3Submit}>
            <div className="checkout-card__head">
              <h2><CreditCard size={18} /> Paso 3: Formas de pago</h2>
            </div>

            <div className="pay-banner">
              <span>Monto confirmado</span>
              <div>
                <strong className="tabular-nums">{money(selectedTotal, settings.currency)}</strong>
                {settings.show_bs_prices && settings.bcv_rate > 0 && (
                  <small className="price-bs">
                    {moneyBs(selectedTotal, settings.bcv_rate)} (Tasa BCV: {settings.bcv_rate})
                  </small>
                )}
              </div>
            </div>

            <fieldset className="pay-methods">
              <legend>Selecciona cómo deseas pagar</legend>
              <div className="pay-methods__grid">
                {PAYMENT_OPTIONS.filter((opt) => {
                  if (opt.value === 'efectivo') return true;
                  return settings.payment_accounts[opt.value]?.enabled ?? true;
                }).map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={paymentMethod === m.value}
                    className={`pay-option ${paymentMethod === m.value ? 'is-active' : ''}`}
                    onClick={() => setPaymentMethod(m.value)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Datos de pago digital configurados en SVA Online + subida de captura */}
            {DIGITAL_METHODS.includes(paymentMethod) && (
              <div className="pay-digital-box">
                <div className="pay-details">
                  <strong>Datos para realizar tu pago</strong>
                  {paymentMethod === 'pago_movil' && (
                    <ul>
                      <li><span>Banco:</span> <b>{settings.payment_accounts.pago_movil.bank || 'Por configurar en SVA Online'}</b></li>
                      <li>
                        <span>Teléfono:</span>
                        <b>{settings.payment_accounts.pago_movil.phone || '—'}</b>
                        {settings.payment_accounts.pago_movil.phone && (
                          <button type="button" className={`copy-btn ${copiedField === 'pm-tel' ? 'is-copied' : ''}`} onClick={() => copyValue('pm-tel', settings.payment_accounts.pago_movil.phone)}>
                            {copiedField === 'pm-tel' ? <Check size={12} /> : <Copy size={12} />} {copiedField === 'pm-tel' ? 'Copiado' : 'Copiar'}
                          </button>
                        )}
                      </li>
                      <li>
                        <span>Cédula / RIF:</span>
                        <b>{settings.payment_accounts.pago_movil.document_id || '—'}</b>
                        {settings.payment_accounts.pago_movil.document_id && (
                          <button type="button" className={`copy-btn ${copiedField === 'pm-doc' ? 'is-copied' : ''}`} onClick={() => copyValue('pm-doc', settings.payment_accounts.pago_movil.document_id)}>
                            {copiedField === 'pm-doc' ? <Check size={12} /> : <Copy size={12} />} {copiedField === 'pm-doc' ? 'Copiado' : 'Copiar'}
                          </button>
                        )}
                      </li>
                      {settings.payment_accounts.pago_movil.holder_name && (
                        <li><span>Titular:</span> <b>{settings.payment_accounts.pago_movil.holder_name}</b></li>
                      )}
                    </ul>
                  )}

                  {paymentMethod === 'transferencia' && (
                    <ul>
                      <li><span>Banco:</span> <b>{settings.payment_accounts.transferencia.bank || 'Por configurar en SVA Online'}</b> ({settings.payment_accounts.transferencia.account_type})</li>
                      <li>
                        <span>Cuenta:</span>
                        <b className="mono">{settings.payment_accounts.transferencia.account_number || '—'}</b>
                        {settings.payment_accounts.transferencia.account_number && (
                          <button type="button" className={`copy-btn ${copiedField === 'tr-acc' ? 'is-copied' : ''}`} onClick={() => copyValue('tr-acc', settings.payment_accounts.transferencia.account_number)}>
                            {copiedField === 'tr-acc' ? <Check size={12} /> : <Copy size={12} />} {copiedField === 'tr-acc' ? 'Copiado' : 'Copiar'}
                          </button>
                        )}
                      </li>
                      <li>
                        <span>Cédula / RIF:</span>
                        <b>{settings.payment_accounts.transferencia.document_id || '—'}</b>
                        {settings.payment_accounts.transferencia.document_id && (
                          <button type="button" className={`copy-btn ${copiedField === 'tr-doc' ? 'is-copied' : ''}`} onClick={() => copyValue('tr-doc', settings.payment_accounts.transferencia.document_id)}>
                            {copiedField === 'tr-doc' ? <Check size={12} /> : <Copy size={12} />} {copiedField === 'tr-doc' ? 'Copiado' : 'Copiar'}
                          </button>
                        )}
                      </li>
                      {settings.payment_accounts.transferencia.holder_name && (
                        <li><span>Titular:</span> <b>{settings.payment_accounts.transferencia.holder_name}</b></li>
                      )}
                    </ul>
                  )}

                  {paymentMethod === 'zelle' && (
                    <ul>
                      <li>
                        <span>Correo Zelle:</span>
                        <b>{settings.payment_accounts.zelle.email || 'Por configurar en SVA Online'}</b>
                        {settings.payment_accounts.zelle.email && (
                          <button type="button" className={`copy-btn ${copiedField === 'zl-mail' ? 'is-copied' : ''}`} onClick={() => copyValue('zl-mail', settings.payment_accounts.zelle.email)}>
                            {copiedField === 'zl-mail' ? <Check size={12} /> : <Copy size={12} />} {copiedField === 'zl-mail' ? 'Copiado' : 'Copiar'}
                          </button>
                        )}
                      </li>
                      {settings.payment_accounts.zelle.holder_name && (
                        <li><span>Titular:</span> <b>{settings.payment_accounts.zelle.holder_name}</b></li>
                      )}
                    </ul>
                  )}

                  {paymentMethod === 'binance' && (
                    <ul>
                      <li>
                        <span>Binance Pay ID:</span>
                        <b className="mono">{settings.payment_accounts.binance.pay_id || 'Por configurar en SVA Online'}</b>
                        {settings.payment_accounts.binance.pay_id && (
                          <button type="button" className={`copy-btn ${copiedField === 'bn-id' ? 'is-copied' : ''}`} onClick={() => copyValue('bn-id', settings.payment_accounts.binance.pay_id)}>
                            {copiedField === 'bn-id' ? <Check size={12} /> : <Copy size={12} />} {copiedField === 'bn-id' ? 'Copiado' : 'Copiar'}
                          </button>
                        )}
                      </li>
                      {settings.payment_accounts.binance.email && (
                        <li><span>Correo:</span> <b>{settings.payment_accounts.binance.email}</b></li>
                      )}
                      {settings.payment_accounts.binance.holder_name && (
                        <li><span>Alias / Titular:</span> <b>{settings.payment_accounts.binance.holder_name}</b></li>
                      )}
                    </ul>
                  )}
                </div>

                {/* Subida de captura de comprobante */}
                <div className="receipt-upload">
                  <label style={{ marginBottom: 10 }}>
                    Número de referencia (obligatorio si no subes captura)
                    <input
                      maxLength={100}
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="Ej. 00123456"
                    />
                  </label>
                  <span className="receipt-upload__label">Captura / comprobante de pago</span>
                  {receiptData ? (
                    <div className="receipt-preview">
                      <img src={receiptData} alt="Comprobante de pago adjunto" />
                      <button type="button" className="btn btn--outline btn--sm" onClick={() => setReceiptData(null)}>
                        <Trash2 size={14} /> Quitar captura
                      </button>
                    </div>
                  ) : (
                    <label className="receipt-drop">
                      <ImagePlus size={20} />
                      <span>Toca para subir la captura del comprobante (JPEG, PNG o WEBP, máx. 2 MB)</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleReceiptUpload} />
                    </label>
                  )}
                </div>
              </div>
            )}

            <label>
              Nota o referencia de pago (opcional)
              <input
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej: Banco destino, horario de entrega..."
              />
            </label>

            {error && <p className="form__error" role="alert">{error}</p>}

            <div className="checkout-actions">
              <button type="button" className="btn btn--outline" onClick={() => setStep(2)}>
                <ArrowLeft size={15} /> Volver
              </button>
              <button type="submit" className="btn btn--primary btn--pill" disabled={busy}>
                {busy ? 'Confirmando pedido…' : 'Confirmar y finalizar pedido'}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
