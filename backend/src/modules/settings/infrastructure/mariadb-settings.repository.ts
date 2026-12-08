import { dbPool } from '../../../shared/infrastructure/database/pool.js';
import {
  DEFAULT_PAYMENT_ACCOUNTS,
  type PaymentAccountsConfig,
  type SettingsRepositoryPort,
  type StoreSettingsEntity,
  type UpdateStoreSettingsInput,
} from '../domain/settings.repository.js';

interface MetodoPagoRow {
  tipo: string;
  banco: string | null;
  titular: string | null;
  documento_identidad: string | null;
  numero_cuenta_telefono: string | null;
  correo: string | null;
  activo: number;
}

export class MariaDbSettingsRepository implements SettingsRepositoryPort {
  async getSettings(): Promise<StoreSettingsEntity> {
    try {
      const configRows = (await dbPool.query(
        `SELECT clave, valor FROM configuracion WHERE clave IN (
          'tasa_bcv', 'moneda_principal', 'empresa_telefono',
          'pago_movil_banco', 'pago_movil_telefono', 'pago_movil_rif',
          'transf_banco', 'transf_cuenta', 'transf_titular', 'transf_rif',
          'zelle_email', 'zelle_titular', 'binance_pay_id', 'binance_email',
          'tienda_free_shipping_threshold', 'tienda_free_shipping_enabled',
          'tienda_show_bs_prices', 'tienda_whatsapp_phone', 'tienda_shipping_agencies'
        )`,
      )) as { clave: string; valor: string }[];

      const configMap: Record<string, string> = {};
      for (const row of configRows) {
        configMap[row.clave] = row.valor;
      }

      const mpRows = (await dbPool.query(
        `SELECT tipo, banco, titular, documento_identidad, numero_cuenta_telefono, correo, activo
           FROM metodos_pago
          WHERE tipo IN ('pago_movil', 'transferencia', 'zelle', 'binance')
          ORDER BY orden ASC`,
      )) as MetodoPagoRow[];

      const mpMap = new Map<string, MetodoPagoRow>();
      for (const row of mpRows) {
        mpMap.set(row.tipo, row);
      }

      const bcvRate = Number(configMap['tasa_bcv']) || 88.0;
      const currency = (configMap['moneda_principal'] || 'USD').toUpperCase();
      const freeShippingThreshold =
        configMap['tienda_free_shipping_threshold'] !== undefined
          ? Number(configMap['tienda_free_shipping_threshold']) || 0
          : 150;
      const freeShippingEnabled =
        configMap['tienda_free_shipping_enabled'] !== undefined
          ? configMap['tienda_free_shipping_enabled'] !== '0' &&
            configMap['tienda_free_shipping_enabled'] !== 'false'
          : true;
      const showBsPrices =
        configMap['tienda_show_bs_prices'] !== undefined
          ? configMap['tienda_show_bs_prices'] !== '0' &&
            configMap['tienda_show_bs_prices'] !== 'false'
          : true;
      const whatsappPhone =
        configMap['tienda_whatsapp_phone'] || configMap['empresa_telefono'] || '';
      const shippingAgencies = (
        configMap['tienda_shipping_agencies'] || 'MRW,Zoom,Tealca,Domesa'
      )
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const pm = mpMap.get('pago_movil');
      const tr = mpMap.get('transferencia');
      const ze = mpMap.get('zelle');
      const bi = mpMap.get('binance');

      const paymentAccounts: PaymentAccountsConfig = {
        pago_movil: {
          enabled: pm ? Boolean(pm.activo) : true,
          bank: pm?.banco || configMap['pago_movil_banco'] || 'Banesco (0134)',
          phone: pm?.numero_cuenta_telefono || configMap['pago_movil_telefono'] || '0414-0000000',
          document_id: pm?.documento_identidad || configMap['pago_movil_rif'] || 'J-00000000-0',
          holder_name: pm?.titular || configMap['transf_titular'] || 'Mi Empresa C.A.',
        },
        transferencia: {
          enabled: tr ? Boolean(tr.activo) : true,
          bank: tr?.banco || configMap['transf_banco'] || 'Banesco Banco Universal',
          account_number:
            tr?.numero_cuenta_telefono ||
            configMap['transf_cuenta'] ||
            '0134-0000-00-0000000000',
          account_type: 'Corriente',
          document_id: tr?.documento_identidad || configMap['transf_rif'] || 'J-00000000-0',
          holder_name: tr?.titular || configMap['transf_titular'] || 'Mi Empresa C.A.',
        },
        zelle: {
          enabled: ze ? Boolean(ze.activo) : Boolean(configMap['zelle_email']),
          email: ze?.correo || configMap['zelle_email'] || '',
          holder_name: ze?.titular || configMap['zelle_titular'] || 'Mi Empresa LLC',
        },
        binance: {
          enabled: bi
            ? Boolean(bi.activo)
            : Boolean(configMap['binance_pay_id'] || configMap['binance_email']),
          pay_id: bi?.numero_cuenta_telefono || configMap['binance_pay_id'] || '',
          email: bi?.correo || configMap['binance_email'] || '',
          holder_name: bi?.titular || 'Binance Pay',
        },
      };

      return {
        free_shipping_threshold: freeShippingThreshold,
        free_shipping_enabled: freeShippingEnabled,
        currency,
        bcv_rate: bcvRate,
        show_bs_prices: showBsPrices,
        whatsapp_phone: whatsappPhone,
        shipping_agencies: shippingAgencies,
        payment_accounts: paymentAccounts,
        updated_at: new Date().toISOString(),
      };
    } catch {
      return {
        free_shipping_threshold: 150,
        free_shipping_enabled: true,
        currency: 'USD',
        bcv_rate: 88.0,
        show_bs_prices: true,
        whatsapp_phone: '',
        shipping_agencies: ['MRW', 'Zoom', 'Tealca', 'Domesa'],
        payment_accounts: DEFAULT_PAYMENT_ACCOUNTS,
        updated_at: new Date().toISOString(),
      };
    }
  }

  async updateSettings(
    input: UpdateStoreSettingsInput,
    _actorUserId: number,
  ): Promise<StoreSettingsEntity> {
    const pairs: [string, string][] = [
      ['tasa_bcv', String(input.bcv_rate)],
      ['moneda_principal', input.currency.toUpperCase()],
      ['tienda_free_shipping_threshold', String(input.free_shipping_threshold)],
      ['tienda_free_shipping_enabled', input.free_shipping_enabled ? '1' : '0'],
      ['tienda_show_bs_prices', input.show_bs_prices ? '1' : '0'],
    ];

    for (const [clave, valor] of pairs) {
      await dbPool.query(
        `INSERT INTO configuracion (clave, valor) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
        [clave, valor.slice(0, 255)],
      );
    }

    if (input.payment_accounts) {
      const pa = input.payment_accounts;
      await dbPool.query(
        `UPDATE metodos_pago SET activo = ?, banco = ?, numero_cuenta_telefono = ?, documento_identidad = ?, titular = ? WHERE tipo = 'pago_movil'`,
        [
          pa.pago_movil.enabled ? 1 : 0,
          pa.pago_movil.bank,
          pa.pago_movil.phone,
          pa.pago_movil.document_id,
          pa.pago_movil.holder_name,
        ],
      );
      await dbPool.query(
        `UPDATE metodos_pago SET activo = ?, banco = ?, numero_cuenta_telefono = ?, documento_identidad = ?, titular = ? WHERE tipo = 'transferencia'`,
        [
          pa.transferencia.enabled ? 1 : 0,
          pa.transferencia.bank,
          pa.transferencia.account_number,
          pa.transferencia.document_id,
          pa.transferencia.holder_name,
        ],
      );
      await dbPool.query(
        `UPDATE metodos_pago SET activo = ?, correo = ?, titular = ? WHERE tipo = 'zelle'`,
        [pa.zelle.enabled ? 1 : 0, pa.zelle.email, pa.zelle.holder_name],
      );
      await dbPool.query(
        `UPDATE metodos_pago SET activo = ?, numero_cuenta_telefono = ?, correo = ?, titular = ? WHERE tipo = 'binance'`,
        [
          pa.binance.enabled ? 1 : 0,
          pa.binance.pay_id,
          pa.binance.email,
          pa.binance.holder_name,
        ],
      );
    }

    return this.getSettings();
  }
}
