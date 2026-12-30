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
  },
  rates: {
    usd_rate: '82000',
    eur_rate: '88500',
    aed_rate: '22300',
    gold_750_gram: '6450000',
    coin_emami: '74500000',
    global_ounce_usd: '2750',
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

  async getDbPath(): Promise<string> {
    if (isTauri()) return invoke<string>('get_db_path');
    return 'ذخیره‌سازی محلی مرورگر (پیش‌نمایش)';
  },
};
