import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageSquare, Search, Send } from 'lucide-react';
import { storeApi } from '../../shared/api/client';
import type { OrderMessage } from '../../shared/api/contracts';
import { useCustomerAuth } from '../../shared/auth/CustomerAuthContext';
import { useSeo } from '../../shared/seo/useSeo';

export function OrderTrackingPage() {
  useSeo({
    title: 'Mis Compras y Mensajes | NEXORA Market',
    description: 'Consulta el estado de tu pedido y chatea directamente con la tienda.',
  });

  const [params] = useSearchParams();
  const { accessToken } = useCustomerAuth();

  const initialOrder = params.get('orden') ?? '';
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [contact, setContact] = useState('');
  const [trackingToken, setTrackingToken] = useState(() =>
    initialOrder ? sessionStorage.getItem(`nexora_order_token_${initialOrder}`) ?? '' : '',
  );
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [messages, setMessages] = useState<readonly OrderMessage[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const fetchThread = async (ord: string, tok: string, cont: string) => {
    const data = await storeApi.lookupOrderMessages(
      ord,
      {
        ...(tok ? { tracking_token: tok } : {}),
        ...(cont ? { contact: cont } : {}),
      },
      accessToken,
    );
    setCustomerName(data.customer_name);
    setMessages(data.messages);
  };

  useEffect(() => {
    if (!initialOrder) return;
    const tok = sessionStorage.getItem(`nexora_order_token_${initialOrder}`) ?? '';
    setOrderNumber(initialOrder);
    setTrackingToken(tok);
    if (tok || accessToken) {
      setBusy(true);
      fetchThread(initialOrder, tok, '')
        .catch((err) => setError(err instanceof Error ? err.message : 'No se pudo cargar el pedido'))
        .finally(() => setBusy(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrder, accessToken]);

  useEffect(() => {
    if (!customerName) return;
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void fetchThread(orderNumber.trim(), trackingToken, contact.trim()).catch(() => undefined);
    }, 15000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerName, orderNumber, trackingToken, contact, accessToken]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const ord = orderNumber.trim();
      const tok = trackingToken || sessionStorage.getItem(`nexora_order_token_${ord}`) || '';
      await fetchThread(ord, tok, contact.trim());
    } catch (err) {
      setCustomerName(null);
      setMessages([]);
      setError(err instanceof Error ? err.message : 'No pudimos validar ese pedido');
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const cleanText = text.trim();
    if (!cleanText) return;
    setBusy(true);
    setError(null);
    try {
      const ord = orderNumber.trim();
      const tok = trackingToken || sessionStorage.getItem(`nexora_order_token_${ord}`) || '';
      const created = await storeApi.sendOrderMessage(
        ord,
        {
          ...(tok ? { tracking_token: tok } : {}),
          ...(contact.trim() ? { contact: contact.trim() } : {}),
          message_text: cleanText,
        },
        accessToken,
      );
      setMessages((prev) => [...prev, created]);
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el mensaje');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section section--dark section--page">
      <div className="container narrow">
        <p className="eyebrow">Seguimiento y mensajería</p>
        <h1 className="page-title">Mis compras y mensajes con la tienda</h1>
        <p className="muted" style={{ marginBottom: 20 }}>
          Ingresa el número de orden y tu correo o teléfono registrado para abrir el chat privado de tu pedido.
        </p>

        <form className="checkout-card form" onSubmit={handleLookup}>
          <div className="form__row">
            <label>
              Número de orden *
              <input
                required
                maxLength={40}
                placeholder="PED-2026-XXXXXX"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
              />
            </label>
            <label>
              Correo o teléfono {accessToken || trackingToken ? '(opcional)' : '*'}
              <input
                required={!accessToken && !trackingToken}
                maxLength={190}
                placeholder="tu@correo.com o 0414-0000000"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
              />
            </label>
          </div>
          {error && <p className="form__error">{error}</p>}
          <button className="btn btn--primary" disabled={busy}>
            <Search size={15} /> {busy ? 'Buscando…' : 'Abrir seguimiento y chat'}
          </button>
        </form>

        {customerName && (
          <div className="checkout-card" style={{ marginTop: 20 }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 0 }}>
              <MessageSquare size={18} /> Conversación del pedido {orderNumber} ({customerName})
            </h2>
            <div className="chat-box">
              {messages.length === 0 ? (
                <p className="muted">Aún no hay mensajes. Escribe a la tienda para coordinar envío o entrega.</p>
              ) : (
                messages.map((m) => (
                  <div key={m.message_id} className={`chat-msg chat-msg--${m.sender_role}`}>
                    <strong>{m.sender_name}</strong>
                    <p>{m.message_text}</p>
                    <small>{new Date(m.created_at).toLocaleString()}</small>
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            <form className="pdp-form__row" onSubmit={handleSend} style={{ marginTop: 14 }}>
              <input
                required
                maxLength={1000}
                placeholder="Escribe un mensaje para la tienda..."
                value={text}
                onChange={(e) => setText(e.target.value)}
                style={{ flex: 1 }}
              />
              <button className="btn btn--primary" disabled={busy}>
                <Send size={15} /> Enviar
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
