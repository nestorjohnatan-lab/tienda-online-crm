import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { storeApi } from '../api/client';
import type { StoreSettings } from '../api/contracts';

export const DEFAULT_SETTINGS: StoreSettings = {
  free_shipping_threshold: 150,
  free_shipping_enabled: true,
  currency: 'USD',
  bcv_rate: 88,
  show_bs_prices: true,
  whatsapp_phone: '',
  shipping_agencies: ['MRW', 'Zoom', 'Tealca', 'Domesa'],
  payment_accounts: {
    pago_movil: { enabled: false, bank: '', phone: '', document_id: '', holder_name: '' },
    transferencia: { enabled: false, bank: '', account_number: '', account_type: 'Corriente', document_id: '', holder_name: '' },
    zelle: { enabled: false, email: '', holder_name: '' },
    binance: { enabled: false, pay_id: '', email: '', holder_name: '' },
  },
};

interface StoreSettingsContextValue {
  readonly data: StoreSettings;
  readonly settings: StoreSettings;
  readonly loading: boolean;
  readonly isFallback: boolean;
}

const StoreSettingsContext = createContext<StoreSettingsContextValue>({
  data: DEFAULT_SETTINGS,
  settings: DEFAULT_SETTINGS,
  loading: true,
  isFallback: false,
});

export function StoreSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [isFallback, setIsFallback] = useState(false);

  useEffect(() => {
    let cancelled = false;
    storeApi
      .settings()
      .then((data) => {
        if (!cancelled) {
          setSettings(data);
          setLoading(false);
          setIsFallback(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSettings(DEFAULT_SETTINGS);
          setLoading(false);
          setIsFallback(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <StoreSettingsContext.Provider value={{ data: settings, settings, loading, isFallback }}>
      {children}
    </StoreSettingsContext.Provider>
  );
}

export function useStoreSettings(): StoreSettingsContextValue {
  return useContext(StoreSettingsContext);
}

if (import.meta.hot) {
  import.meta.hot.invalidate();
}
