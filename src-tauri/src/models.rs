use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppStateData {
    pub settings: BusinessSettings,
    pub rates: MarketRates,
    pub accounts: Vec<Account>,
    pub contacts: Vec<Contact>,
    pub journal_entries: Vec<JournalEntry>,
    pub invoices: Vec<Invoice>,
    pub gold_movements: Vec<GoldMovement>,
    pub fx_trades: Vec<FxTrade>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BusinessSettings {
    pub business_name: String,
    pub owner_name: String,
    pub phone: String,
    pub national_id: String,
    pub economic_code: String,
    pub address: String,
    pub default_gold_vat_percent: String,
    pub default_gold_profit_percent: String,
    pub currency_label: String,
    pub invoice_footer_note: String,
    #[serde(default = "default_font_family")]
    pub font_family: String,
    #[serde(default = "default_font_size_px")]
    pub font_size_px: String,
    #[serde(default = "default_price_source")]
    pub price_source: String,
    #[serde(default)]
    pub custom_api_url: String,
    #[serde(default = "default_true")]
    pub market_price_enabled: bool,
    #[serde(default = "default_market_price_source")]
    pub market_price_source: String,
    #[serde(default)]
    pub market_custom_api_url: String,
    #[serde(default = "default_json_array")]
    pub custom_api_providers_json: String,
    #[serde(default = "default_theme_id")]
    pub theme_id: String,
}

fn default_json_array() -> String {
    "[]".to_string()
}

fn default_theme_id() -> String {
    "gold-classic".to_string()
}

fn default_font_family() -> String {
    "Estedad".to_string()
}

fn default_font_size_px() -> String {
    "16".to_string()
}

fn default_price_source() -> String {
    "auto".to_string()
}

fn default_market_price_source() -> String {
    "tgju".to_string()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketRates {
    pub usd_rate: String,
    pub eur_rate: String,
    pub aed_rate: String,
    pub gold_750_gram: String,
    pub coin_emami: String,
    pub global_ounce_usd: String,
    #[serde(default)]
    pub usdt_rate: String,
    #[serde(default)]
    pub paxg_rate: String,
    #[serde(default)]
    pub xaut_rate: String,
    #[serde(default)]
    pub paxg_usd: String,
    #[serde(default)]
    pub xaut_usd: String,
    #[serde(default)]
    pub live_source: String,
    #[serde(default)]
    pub market_source: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LivePriceSnapshot {
    pub source: String,
    pub usdt_tmn: String,
    pub paxg_tmn: String,
    pub xaut_tmn: String,
    pub paxg_usd: String,
    pub xaut_usd: String,
    pub estimated_gold_750_tmn: String,
    pub estimated_coin_emami_tmn: String,
    #[serde(default)]
    pub market_usd_tmn: String,
    #[serde(default)]
    pub market_eur_tmn: String,
    #[serde(default)]
    pub market_aed_tmn: String,
    #[serde(default)]
    pub market_gold_750_tmn: String,
    #[serde(default)]
    pub market_coin_emami_tmn: String,
    #[serde(default)]
    pub market_ounce_usd: String,
    #[serde(default)]
    pub market_source: String,
    pub fetched_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Account {
    pub id: Option<i64>,
    pub code: String,
    pub name: String,
    pub category: String, // asset | liability | equity | revenue | expense
    pub currency: String, // IRR | USD | GOLD_750
    pub description: String,
    pub is_system: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Contact {
    pub id: Option<i64>,
    pub name: String,
    pub kind: String, // customer | vendor | goldsmith | exchanger
    pub phone: String,
    pub national_id: String,
    pub address: String,
    pub balance_irr: String,
    pub balance_usd: String,
    pub balance_gold_750: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalLine {
    pub id: Option<i64>,
    pub account_code: String,
    pub account_name: String,
    pub description: String,
    pub debit: String,
    pub credit: String,
    pub currency: String,
    pub fx_amount: String,
    pub gold_weight_750: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalEntry {
    pub id: Option<i64>,
    pub entry_no: String,
    pub date_jalali: String,
    pub description: String,
    pub reference_type: String, // manual | invoice | gold | fx
    pub total_debit: String,
    pub total_credit: String,
    pub lines: Vec<JournalLine>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InvoiceItem {
    pub id: Option<i64>,
    pub title: String,
    pub item_kind: String, // general | gold | coin | fx
    pub quantity: String,
    pub weight_gram: String,
    pub purity: String,
    pub weight_750: String,
    pub unit_price: String,
    pub making_fee_percent: String,
    pub making_fee_amount: String,
    pub profit_percent: String,
    pub profit_amount: String,
    pub tax_percent: String,
    pub tax_amount: String,
    pub discount: String,
    pub total_price: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Invoice {
    pub id: Option<i64>,
    pub invoice_no: String,
    pub invoice_type: String, // sale | purchase
    pub category: String,     // gold | fx | general
    pub date_jalali: String,
    pub contact_id: Option<i64>,
    pub contact_name: String,
    pub contact_phone: String,
    pub contact_national_id: String,
    pub contact_address: String,
    pub settlement_mode: String, // irr | usd | gold | mixed | credit
    pub usd_rate_at_issue: String,
    pub gold_rate_at_issue: String,
    pub subtotal: String,
    pub discount_total: String,
    pub tax_total: String,
    pub grand_total: String,
    pub paid_irr: String,
    pub paid_usd: String,
    pub paid_gold_750: String,
    pub notes: String,
    pub items: Vec<InvoiceItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GoldMovement {
    pub id: Option<i64>,
    pub date_jalali: String,
    pub movement_type: String, // in | out
    pub item_type: String,     // melted | crafted | coin | scrap
    pub title: String,
    pub contact_name: String,
    pub gross_weight: String,
    pub purity: String,
    pub weight_750: String,
    pub rate_per_gram_750: String,
    pub total_irr: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FxTrade {
    pub id: Option<i64>,
    pub date_jalali: String,
    pub trade_type: String, // buy | sell
    pub currency: String,   // USD | EUR | AED
    pub amount_fx: String,
    pub rate_irr: String,
    pub total_irr: String,
    pub contact_name: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrialBalanceRow {
    pub account_code: String,
    pub account_name: String,
    pub category: String,
    pub total_debit: String,
    pub total_credit: String,
    pub balance_debit: String,
    pub balance_credit: String,
}
