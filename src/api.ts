import { invoke } from '@tauri-apps/api/core';
import type {
  Account,
  AppStateData,
  BusinessSettings,
  Contact,
  FxTrade,
  GoldMovement,
  Invoice,
  JournalEntry,
  LivePriceSnapshot,
  MarketRates,
  TrialBalanceRow,
} from './types';
import { toNum } from './utils';

const STORAGE_KEY = 'zarrin_accounting_web_state_v1';

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const DEFAULT_STATE: AppStateData = {
  settings: {
    business_name: 'گالری و حسابداری زرین',
    owner_name: 'مدیریت مجموعه',
    phone: '021-00000000',
    national_id: '',
    economic_code: '',
    address: 'تهران، بازار بزرگ',
    default_gold_vat_percent: '10',
    default_gold_profit_percent: '7',
    currency_label: 'تومان',
    invoice_footer_note: 'این فاکتور بدون مهر و امضای معتبر فاقد اعتبار است.',
    font_family: 'Estedad',
    font_size_px: '16',
    price_source: 'auto',
    custom_api_url: '',
    market_price_enabled: true,
    market_price_source: 'tgju',
    market_custom_api_url: '',
    custom_api_providers_json: '[]',
    theme_id: 'gold-classic',
  },
  rates: {
    usd_rate: '82000',
    eur_rate: '88500',
    aed_rate: '22300',
    gold_750_gram: '6450000',
    coin_emami: '74500000',
    global_ounce_usd: '2750',
    usdt_rate: '0',
    paxg_rate: '0',
    xaut_rate: '0',
    paxg_usd: '0',
    xaut_usd: '0',
    live_source: 'دستی',
    market_source: 'دستی',
    updated_at: 'پیش‌فرض اولیه',
  },
  accounts: [
    { id: 1, code: '1101', name: 'صندوق ریالی', category: 'asset', currency: 'IRR', description: 'موجودی نقد ریالی/تومانی', is_system: true },
    { id: 2, code: '1102', name: 'بانک / حساب جاری', category: 'asset', currency: 'IRR', description: 'موجودی حساب‌های بانکی', is_system: true },
    { id: 3, code: '1103', name: 'صندوق ارزی (دلار USD)', category: 'asset', currency: 'USD', description: 'موجودی نقد دلاری', is_system: true },
    { id: 4, code: '1104', name: 'صندوق ارزی (یورو EUR)', category: 'asset', currency: 'EUR', description: 'موجودی نقد یورویی', is_system: true },
    { id: 5, code: '1201', name: 'موجودی طلای ۱۸ عیار (۷۵۰)', category: 'asset', currency: 'GOLD_750', description: 'موجودی آب‌شده و ساخته معادل ۷۵۰', is_system: true },
    { id: 6, code: '1301', name: 'حساب‌های دریافتنی (بدهکاران)', category: 'asset', currency: 'IRR', description: 'مطالبات از مشتریان', is_system: true },
    { id: 7, code: '2101', name: 'حساب‌های پرداختنی (بستانکاران)', category: 'liability', currency: 'IRR', description: 'بدهی به تأمین‌کنندگان', is_system: true },
    { id: 8, code: '3101', name: 'سرمایه اولیه', category: 'equity', currency: 'IRR', description: 'سرمایه مالک', is_system: true },
    { id: 9, code: '4101', name: 'فروش طلا و جواهر', category: 'revenue', currency: 'IRR', description: 'درآمد فروش طلا', is_system: true },
    { id: 10, code: '5102', name: 'هزینه‌های جاری و عملیاتی', category: 'expense', currency: 'IRR', description: 'اجاره، حقوق و هزینه‌ها', is_system: true },
  ],
  contacts: [],
  journal_entries: [],
  invoices: [],
  gold_movements: [],
  fx_trades: [],
};

function readWebState(): AppStateData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STATE;
  }
}

function writeWebState(s: AppStateData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

export const api = {
  isDesktop: isTauri,

  async getAllState(): Promise<AppStateData> {
    if (isTauri()) return invoke<AppStateData>('get_all_state');
    return readWebState();
  },

  async saveSettings(settings: BusinessSettings): Promise<void> {
    if (isTauri()) return invoke('save_settings', { settings });
    const s = readWebState();
    s.settings = settings;
    writeWebState(s);
  },

  async saveRates(rates: MarketRates): Promise<void> {
    if (isTauri()) return invoke('save_rates', { rates });
    const s = readWebState();
    s.rates = rates;
    writeWebState(s);
  },

  async upsertAccount(account: Account): Promise<void> {
    if (isTauri()) return invoke('upsert_account', { account });
    const s = readWebState();
    if (account.id) {
      s.accounts = s.accounts.map((a) => (a.id === account.id ? account : a));
    } else {
      const nextId = Math.max(0, ...s.accounts.map((a) => a.id ?? 0)) + 1;
      s.accounts.push({ ...account, id: nextId, is_system: false });
    }
    writeWebState(s);
  },

  async deleteAccount(id: number): Promise<void> {
    if (isTauri()) return invoke('delete_account', { id });
    const s = readWebState();
    s.accounts = s.accounts.filter((a) => a.id !== id || a.is_system);
    writeWebState(s);
  },

  async upsertContact(contact: Contact): Promise<number> {
    if (isTauri()) return invoke<number>('upsert_contact', { contact });
    const s = readWebState();
    if (contact.id) {
      s.contacts = s.contacts.map((c) => (c.id === contact.id ? contact : c));
      writeWebState(s);
      return contact.id;
    }
    const nextId = Math.max(0, ...s.contacts.map((c) => c.id ?? 0)) + 1;
    s.contacts.unshift({ ...contact, id: nextId });
    writeWebState(s);
    return nextId;
  },

  async deleteContact(id: number): Promise<void> {
    if (isTauri()) return invoke('delete_contact', { id });
    const s = readWebState();
    s.contacts = s.contacts.filter((c) => c.id !== id);
    writeWebState(s);
  },

  async addJournalEntry(entry: JournalEntry): Promise<number> {
    if (isTauri()) return invoke<number>('add_journal_entry', { entry });
    const s = readWebState();
    const nextId = Math.max(0, ...s.journal_entries.map((e) => e.id ?? 0)) + 1;
    s.journal_entries.unshift({ ...entry, id: nextId });
    writeWebState(s);
    return nextId;
  },

  async deleteJournalEntry(id: number): Promise<void> {
    if (isTauri()) return invoke('delete_journal_entry', { id });
    const s = readWebState();
    s.journal_entries = s.journal_entries.filter((e) => e.id !== id);
    writeWebState(s);
  },

  async addInvoice(invoice: Invoice): Promise<number> {
    if (isTauri()) return invoke<number>('add_invoice', { invoice });
    const s = readWebState();
    const nextId = Math.max(0, ...s.invoices.map((i) => i.id ?? 0)) + 1;
    s.invoices.unshift({ ...invoice, id: nextId });
    writeWebState(s);
    return nextId;
  },

  async deleteInvoice(id: number): Promise<void> {
    if (isTauri()) return invoke('delete_invoice', { id });
    const s = readWebState();
    s.invoices = s.invoices.filter((i) => i.id !== id);
    writeWebState(s);
  },

  async addGoldMovement(movement: GoldMovement): Promise<number> {
    if (isTauri()) return invoke<number>('add_gold_movement', { movement });
    const s = readWebState();
    const nextId = Math.max(0, ...s.gold_movements.map((g) => g.id ?? 0)) + 1;
    s.gold_movements.unshift({ ...movement, id: nextId });
    writeWebState(s);
    return nextId;
  },

  async deleteGoldMovement(id: number): Promise<void> {
    if (isTauri()) return invoke('delete_gold_movement', { id });
    const s = readWebState();
    s.gold_movements = s.gold_movements.filter((g) => g.id !== id);
    writeWebState(s);
  },

  async addFxTrade(trade: FxTrade): Promise<number> {
    if (isTauri()) return invoke<number>('add_fx_trade', { trade });
    const s = readWebState();
    const nextId = Math.max(0, ...s.fx_trades.map((t) => t.id ?? 0)) + 1;
    s.fx_trades.unshift({ ...trade, id: nextId });
    writeWebState(s);
    return nextId;
  },

  async deleteFxTrade(id: number): Promise<void> {
    if (isTauri()) return invoke('delete_fx_trade', { id });
    const s = readWebState();
    s.fx_trades = s.fx_trades.filter((t) => t.id !== id);
    writeWebState(s);
  },

  async getTrialBalance(): Promise<TrialBalanceRow[]> {
    if (isTauri()) return invoke<TrialBalanceRow[]>('get_trial_balance');
    const s = readWebState();
    const map = new Map<string, { d: number; c: number }>();
    for (const entry of s.journal_entries) {
      for (const line of entry.lines) {
        const cur = map.get(line.account_code) ?? { d: 0, c: 0 };
        cur.d += toNum(line.debit);
        cur.c += toNum(line.credit);
        map.set(line.account_code, cur);
      }
    }
    return s.accounts.map((a) => {
      const t = map.get(a.code) ?? { d: 0, c: 0 };
      const diff = t.d - t.c;
      return {
        account_code: a.code,
        account_name: a.name,
        category: a.category,
        total_debit: String(t.d),
        total_credit: String(t.c),
        balance_debit: String(diff >= 0 ? diff : 0),
        balance_credit: String(diff < 0 ? -diff : 0),
      };
    });
  },

  async fetchLiveRates(
    source: string = 'auto',
    customUrl = '',
    includeMarket = true,
    marketSource: string = 'tgju',
    marketCustomUrl = '',
    customName = '',
    marketCustomName = ''
  ): Promise<LivePriceSnapshot> {
    if (isTauri()) {
      return invoke<LivePriceSnapshot>('fetch_live_rates', {
        source,
        customUrl: customUrl || null,
        includeMarket,
        marketSource,
        marketCustomUrl: marketCustomUrl || null,
        customName: customName || null,
        marketCustomName: marketCustomName || null,
      });
    }
    // Web preview fallback (subject to browser CORS)
    const fetchWallex = async (): Promise<LivePriceSnapshot> => {
      const r = await fetch('https://api.wallex.ir/v1/markets');
      if (!r.ok) throw new Error(`والکس پاسخ HTTP ${r.status} برگرداند`);
      const j = await r.json();
      const s = j?.result?.symbols ?? {};
      const usdt = Number(s?.USDTTMN?.stats?.lastPrice ?? 0);
      const paxg = Number(s?.PAXGTMN?.stats?.lastPrice ?? 0);
      const xaut = Number(s?.XAUTTMN?.stats?.lastPrice ?? 0);
      const paxgUsd = Number(s?.PAXGUSDT?.stats?.lastPrice ?? 0) || (usdt > 0 ? paxg / usdt : 0);
      const xautUsd = Number(s?.XAUTUSDT?.stats?.lastPrice ?? 0) || (usdt > 0 ? xaut / usdt : 0);
      const refOz = paxg > 0 ? paxg : xaut;
      const est750 = refOz > 0 ? (refOz / 31.1034768) * (750 / 999.9) : 0;
      const estCoin = est750 * (8.133 * (900 / 750));
      return {
        source: 'والکس (Wallex)',
        usdt_tmn: String(Math.round(usdt)),
        paxg_tmn: String(Math.round(paxg)),
        xaut_tmn: String(Math.round(xaut)),
        paxg_usd: paxgUsd.toFixed(2),
        xaut_usd: xautUsd.toFixed(2),
        estimated_gold_750_tmn: String(Math.round(est750)),
        estimated_coin_emami_tmn: String(Math.round(estCoin)),
        fetched_at: new Date().toLocaleTimeString('fa-IR'),
      };
    };
    const fetchNobitex = async (): Promise<LivePriceSnapshot> => {
      const r = await fetch('https://apiv2.nobitex.ir/v3/orderbook/all');
      if (!r.ok) throw new Error(`نوبیتکس پاسخ HTTP ${r.status} برگرداند`);
      const j = await r.json();
      const usdt = Number(j?.USDTIRT?.lastTradePrice ?? 0) / 10;
      const paxg = Number(j?.PAXGIRT?.lastTradePrice ?? 0) / 10;
      const xaut = Number(j?.XAUTIRT?.lastTradePrice ?? 0) / 10;
      const paxgUsd = Number(j?.PAXGUSDT?.lastTradePrice ?? 0) || (usdt > 0 ? paxg / usdt : 0);
      const xautUsd = Number(j?.XAUTUSDT?.lastTradePrice ?? 0) || (usdt > 0 ? xaut / usdt : 0);
      const refOz = paxg > 0 ? paxg : xaut;
      const est750 = refOz > 0 ? (refOz / 31.1034768) * (750 / 999.9) : 0;
      const estCoin = est750 * (8.133 * (900 / 750));
      return {
        source: 'نوبیتکس (Nobitex)',
        usdt_tmn: String(Math.round(usdt)),
        paxg_tmn: String(Math.round(paxg)),
        xaut_tmn: String(Math.round(xaut)),
        paxg_usd: paxgUsd.toFixed(2),
        xaut_usd: xautUsd.toFixed(2),
        estimated_gold_750_tmn: String(Math.round(est750)),
        estimated_coin_emami_tmn: String(Math.round(estCoin)),
        fetched_at: new Date().toLocaleTimeString('fa-IR'),
      };
    };
    if (source === 'nobitex') return fetchNobitex();
    if (source === 'wallex') return fetchWallex();
    try {
      return await fetchNobitex();
    } catch {
      return await fetchWallex();
    }
  },

  async restoreState(data: AppStateData): Promise<void> {
    if (isTauri()) return invoke('restore_state', { data });
    writeWebState(data);
  },

  async getDbPath(): Promise<string> {
    if (isTauri()) return invoke<string>('get_db_path');
    return 'ذخیره‌سازی محلی مرورگر (پیش‌نمایش)';
  },
};
