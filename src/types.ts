export interface CustomApiProvider {
  id: string;
  name: string;
  url: string;
  kind: 'crypto' | 'market';
}

export interface BusinessSettings {
  business_name: string;
  owner_name: string;
  phone: string;
  national_id: string;
  economic_code: string;
  address: string;
  default_gold_vat_percent: string;
  default_gold_profit_percent: string;
  currency_label: string;
  invoice_footer_note: string;
  font_family: string;
  font_size_px?: string;
  price_source: string;
  custom_api_url: string;
  market_price_enabled: boolean;
  market_price_source?: string;
  market_custom_api_url?: string;
  custom_api_providers_json?: string;
  theme_id?: 'gold-classic' | 'emerald-bank' | 'royal-navy' | 'obsidian-dark' | string;
}

export interface MarketRates {
  usd_rate: string;
  eur_rate: string;
  aed_rate: string;
  gold_750_gram: string;
  coin_emami: string;
  global_ounce_usd: string;
  usdt_rate: string;
  paxg_rate: string;
  xaut_rate: string;
  paxg_usd: string;
  xaut_usd: string;
  live_source: string;
  market_source?: string;
  updated_at: string;
}

export interface LivePriceSnapshot {
  source: string;
  usdt_tmn: string;
  paxg_tmn: string;
  xaut_tmn: string;
  paxg_usd: string;
  xaut_usd: string;
  estimated_gold_750_tmn: string;
  estimated_coin_emami_tmn: string;
  market_usd_tmn?: string;
  market_eur_tmn?: string;
  market_aed_tmn?: string;
  market_gold_750_tmn?: string;
  market_coin_emami_tmn?: string;
  market_ounce_usd?: string;
  market_source?: string;
  fetched_at: string;
}

export interface Account {
  id?: number;
  code: string;
  name: string;
  category: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense' | string;
  currency: 'IRR' | 'USD' | 'EUR' | 'GOLD_750' | string;
  description: string;
  is_system: boolean;
}

export interface Contact {
  id?: number;
  name: string;
  kind: 'customer' | 'vendor' | 'goldsmith' | 'exchanger' | string;
  phone: string;
  national_id: string;
  address: string;
  balance_irr: string;
  balance_usd: string;
  balance_gold_750: string;
  notes: string;
}

export interface JournalLine {
  id?: number;
  account_code: string;
  account_name: string;
  description: string;
  debit: string;
  credit: string;
  currency: string;
  fx_amount: string;
  gold_weight_750: string;
}

export interface JournalEntry {
  id?: number;
  entry_no: string;
  date_jalali: string;
  description: string;
  reference_type: string;
  total_debit: string;
  total_credit: string;
  lines: JournalLine[];
}

export interface InvoiceItem {
  id?: number;
  title: string;
  item_kind: 'general' | 'gold' | 'coin' | 'fx' | string;
  quantity: string;
  weight_gram: string;
  purity: string;
  weight_750: string;
  unit_price: string;
  making_fee_percent: string;
  making_fee_amount: string;
  profit_percent: string;
  profit_amount: string;
  tax_percent: string;
  tax_amount: string;
  discount: string;
  total_price: string;
}

export interface Invoice {
  id?: number;
  invoice_no: string;
  invoice_type: 'sale' | 'purchase' | string;
  category: 'gold' | 'fx' | 'general' | string;
  date_jalali: string;
  contact_id?: number | null;
  contact_name: string;
  contact_phone: string;
  contact_national_id: string;
  contact_address: string;
  settlement_mode: 'irr' | 'usd' | 'gold' | 'mixed' | 'credit' | string;
  usd_rate_at_issue: string;
  gold_rate_at_issue: string;
  subtotal: string;
  discount_total: string;
  tax_total: string;
  grand_total: string;
  paid_irr: string;
  paid_usd: string;
  paid_gold_750: string;
  notes: string;
  items: InvoiceItem[];
}

export interface GoldMovement {
  id?: number;
  date_jalali: string;
  movement_type: 'in' | 'out' | string;
  item_type: 'melted' | 'crafted' | 'coin' | 'scrap' | string;
  title: string;
  contact_name: string;
  gross_weight: string;
  purity: string;
  weight_750: string;
  rate_per_gram_750: string;
  total_irr: string;
  notes: string;
}

export interface FxTrade {
  id?: number;
  date_jalali: string;
  trade_type: 'buy' | 'sell' | string;
  currency: 'USD' | 'EUR' | 'AED' | string;
  amount_fx: string;
  rate_irr: string;
  total_irr: string;
  contact_name: string;
  notes: string;
}

export interface TrialBalanceRow {
  account_code: string;
  account_name: string;
  category: string;
  total_debit: string;
  total_credit: string;
  balance_debit: string;
  balance_credit: string;
}

export interface AppStateData {
  settings: BusinessSettings;
  rates: MarketRates;
  accounts: Account[];
  contacts: Contact[];
  journal_entries: JournalEntry[];
  invoices: Invoice[];
  gold_movements: GoldMovement[];
  fx_trades: FxTrade[];
}

export type ActiveTab =
  | 'dashboard'
  | 'invoices'
  | 'gold'
  | 'fx'
  | 'journal'
  | 'contacts'
  | 'accounts'
  | 'settings';
