use crate::models::*;
use rusqlite::{params, Connection};
use rust_decimal::Decimal;
use std::collections::HashMap;
use std::path::Path;
use std::str::FromStr;

fn parse_dec(s: &str) -> Decimal {
    let cleaned = s.trim().replace(',', "");
    if cleaned.is_empty() {
        return Decimal::ZERO;
    }
    Decimal::from_str(&cleaned).unwrap_or(Decimal::ZERO)
}

fn fmt_dec(d: Decimal) -> String {
    d.normalize().to_string()
}

pub fn init_db(db_path: &Path) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Failed to create data dir: {e}"))?;
    }
    let conn = Connection::open(db_path).map_err(|e| format!("Failed to open SQLite: {e}"))?;
    setup_schema_and_seed(&conn)?;
    Ok(conn)
}

#[cfg(test)]
fn init_in_memory_db() -> Result<Connection, String> {
    let conn = Connection::open_in_memory().map_err(|e| format!("Failed to open in-memory SQLite: {e}"))?;
    setup_schema_and_seed(&conn)?;
    Ok(conn)
}

fn setup_schema_and_seed(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            business_name TEXT NOT NULL,
            owner_name TEXT NOT NULL,
            phone TEXT NOT NULL,
            national_id TEXT NOT NULL,
            economic_code TEXT NOT NULL,
            address TEXT NOT NULL,
            default_gold_vat_percent TEXT NOT NULL,
            default_gold_profit_percent TEXT NOT NULL,
            currency_label TEXT NOT NULL,
            invoice_footer_note TEXT NOT NULL,
            font_family TEXT NOT NULL DEFAULT 'Estedad',
            font_size_px TEXT NOT NULL DEFAULT '16',
            price_source TEXT NOT NULL DEFAULT 'auto',
            custom_api_url TEXT NOT NULL DEFAULT '',
            market_price_enabled INTEGER NOT NULL DEFAULT 1,
            market_price_source TEXT NOT NULL DEFAULT 'tgju',
            market_custom_api_url TEXT NOT NULL DEFAULT '',
            custom_api_providers_json TEXT NOT NULL DEFAULT '[]',
            theme_id TEXT NOT NULL DEFAULT 'gold-classic'
        );

        CREATE TABLE IF NOT EXISTS rates (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            usd_rate TEXT NOT NULL,
            eur_rate TEXT NOT NULL,
            aed_rate TEXT NOT NULL,
            gold_750_gram TEXT NOT NULL,
            coin_emami TEXT NOT NULL,
            global_ounce_usd TEXT NOT NULL,
            usdt_rate TEXT NOT NULL DEFAULT '0',
            paxg_rate TEXT NOT NULL DEFAULT '0',
            xaut_rate TEXT NOT NULL DEFAULT '0',
            paxg_usd TEXT NOT NULL DEFAULT '0',
            xaut_usd TEXT NOT NULL DEFAULT '0',
            live_source TEXT NOT NULL DEFAULT 'دستی',
            market_source TEXT NOT NULL DEFAULT 'دستی',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS accounts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            currency TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            is_system INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS contacts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            kind TEXT NOT NULL,
            phone TEXT NOT NULL DEFAULT '',
            national_id TEXT NOT NULL DEFAULT '',
            address TEXT NOT NULL DEFAULT '',
            balance_irr TEXT NOT NULL DEFAULT '0',
            balance_usd TEXT NOT NULL DEFAULT '0',
            balance_gold_750 TEXT NOT NULL DEFAULT '0',
            notes TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS journal_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            entry_no TEXT NOT NULL UNIQUE,
            date_jalali TEXT NOT NULL,
            description TEXT NOT NULL,
            reference_type TEXT NOT NULL DEFAULT 'manual',
            total_debit TEXT NOT NULL,
            total_credit TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS journal_lines (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            entry_id INTEGER NOT NULL,
            account_code TEXT NOT NULL,
            account_name TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            debit TEXT NOT NULL DEFAULT '0',
            credit TEXT NOT NULL DEFAULT '0',
            currency TEXT NOT NULL DEFAULT 'IRR',
            fx_amount TEXT NOT NULL DEFAULT '0',
            gold_weight_750 TEXT NOT NULL DEFAULT '0',
            FOREIGN KEY (entry_id) REFERENCES journal_entries(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS invoices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            invoice_no TEXT NOT NULL UNIQUE,
            invoice_type TEXT NOT NULL,
            category TEXT NOT NULL,
            date_jalali TEXT NOT NULL,
            contact_id INTEGER,
            contact_name TEXT NOT NULL,
            contact_phone TEXT NOT NULL DEFAULT '',
            contact_national_id TEXT NOT NULL DEFAULT '',
            contact_address TEXT NOT NULL DEFAULT '',
            settlement_mode TEXT NOT NULL DEFAULT 'irr',
            usd_rate_at_issue TEXT NOT NULL DEFAULT '0',
            gold_rate_at_issue TEXT NOT NULL DEFAULT '0',
            subtotal TEXT NOT NULL DEFAULT '0',
            discount_total TEXT NOT NULL DEFAULT '0',
            tax_total TEXT NOT NULL DEFAULT '0',
            grand_total TEXT NOT NULL DEFAULT '0',
            paid_irr TEXT NOT NULL DEFAULT '0',
            paid_usd TEXT NOT NULL DEFAULT '0',
            paid_gold_750 TEXT NOT NULL DEFAULT '0',
            notes TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS invoice_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            invoice_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            item_kind TEXT NOT NULL DEFAULT 'general',
            quantity TEXT NOT NULL DEFAULT '1',
            weight_gram TEXT NOT NULL DEFAULT '0',
            purity TEXT NOT NULL DEFAULT '750',
            weight_750 TEXT NOT NULL DEFAULT '0',
            unit_price TEXT NOT NULL DEFAULT '0',
            making_fee_percent TEXT NOT NULL DEFAULT '0',
            making_fee_amount TEXT NOT NULL DEFAULT '0',
            profit_percent TEXT NOT NULL DEFAULT '0',
            profit_amount TEXT NOT NULL DEFAULT '0',
            tax_percent TEXT NOT NULL DEFAULT '0',
            tax_amount TEXT NOT NULL DEFAULT '0',
            discount TEXT NOT NULL DEFAULT '0',
            total_price TEXT NOT NULL DEFAULT '0',
            FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS gold_movements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date_jalali TEXT NOT NULL,
            movement_type TEXT NOT NULL,
            item_type TEXT NOT NULL,
            title TEXT NOT NULL,
            contact_name TEXT NOT NULL DEFAULT '',
            gross_weight TEXT NOT NULL DEFAULT '0',
            purity TEXT NOT NULL DEFAULT '750',
            weight_750 TEXT NOT NULL DEFAULT '0',
            rate_per_gram_750 TEXT NOT NULL DEFAULT '0',
            total_irr TEXT NOT NULL DEFAULT '0',
            notes TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS fx_trades (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date_jalali TEXT NOT NULL,
            trade_type TEXT NOT NULL,
            currency TEXT NOT NULL,
            amount_fx TEXT NOT NULL DEFAULT '0',
            rate_irr TEXT NOT NULL DEFAULT '0',
            total_irr TEXT NOT NULL DEFAULT '0',
            contact_name TEXT NOT NULL DEFAULT '',
            notes TEXT NOT NULL DEFAULT ''
        );
        ",
    )
    .map_err(|e| format!("Schema error: {e}"))?;

    seed_defaults(conn)?;
    migrate_rates_columns(conn);
    Ok(())
}

fn migrate_rates_columns(conn: &Connection) {
    let additions = [
        "ALTER TABLE rates ADD COLUMN usdt_rate TEXT NOT NULL DEFAULT '0'",
        "ALTER TABLE rates ADD COLUMN paxg_rate TEXT NOT NULL DEFAULT '0'",
        "ALTER TABLE rates ADD COLUMN xaut_rate TEXT NOT NULL DEFAULT '0'",
        "ALTER TABLE rates ADD COLUMN paxg_usd TEXT NOT NULL DEFAULT '0'",
        "ALTER TABLE rates ADD COLUMN xaut_usd TEXT NOT NULL DEFAULT '0'",
        "ALTER TABLE rates ADD COLUMN live_source TEXT NOT NULL DEFAULT 'دستی'",
        "ALTER TABLE rates ADD COLUMN market_source TEXT NOT NULL DEFAULT 'دستی'",
        "ALTER TABLE settings ADD COLUMN font_family TEXT NOT NULL DEFAULT 'Estedad'",
        "ALTER TABLE settings ADD COLUMN font_size_px TEXT NOT NULL DEFAULT '16'",
        "ALTER TABLE settings ADD COLUMN price_source TEXT NOT NULL DEFAULT 'auto'",
        "ALTER TABLE settings ADD COLUMN custom_api_url TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE settings ADD COLUMN market_price_enabled INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE settings ADD COLUMN market_price_source TEXT NOT NULL DEFAULT 'tgju'",
        "ALTER TABLE settings ADD COLUMN market_custom_api_url TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE settings ADD COLUMN custom_api_providers_json TEXT NOT NULL DEFAULT '[]'",
        "ALTER TABLE settings ADD COLUMN theme_id TEXT NOT NULL DEFAULT 'gold-classic'",
    ];
    for sql in additions {
        let _ = conn.execute(sql, []);
    }
}

fn seed_defaults(conn: &Connection) -> Result<(), String> {
    let settings_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM settings", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if settings_count == 0 {
        conn.execute(
            "INSERT INTO settings (id, business_name, owner_name, phone, national_id, economic_code, address, default_gold_vat_percent, default_gold_profit_percent, currency_label, invoice_footer_note)
             VALUES (1, 'گالری و حسابداری زرین', 'مدیریت مجموعه', '021-00000000', '', '', 'تهران، بازار بزرگ', '10', '7', 'تومان', 'این فاکتور بدون مهر و امضای معتبر فاقد اعتبار است.')",
            [],
        )
        .map_err(|e| e.to_string())?;
    }

    let rates_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM rates", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if rates_count == 0 {
        conn.execute(
            "INSERT INTO rates (id, usd_rate, eur_rate, aed_rate, gold_750_gram, coin_emami, global_ounce_usd, updated_at)
             VALUES (1, '82000', '88500', '22300', '6450000', '74500000', '2750', 'پیش‌فرض اولیه')",
            [],
        )
        .map_err(|e| e.to_string())?;
    }

    let account_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM accounts", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if account_count == 0 {
        let defaults = [
            ("1101", "صندوق ریالی", "asset", "IRR", "موجودی نقد ریالی/تومانی"),
            ("1102", "بانک مرکزی / حساب جاری", "asset", "IRR", "موجودی حساب‌های بانکی"),
            ("1103", "صندوق ارزی (دلار USD)", "asset", "USD", "موجودی نقد دلاری"),
            ("1104", "صندوق ارزی (یورو EUR)", "asset", "EUR", "موجودی نقد یورویی"),
            ("1201", "موجودی طلای ۱۸ عیار (۷۵۰)", "asset", "GOLD_750", "موجودی آب‌شده و ساخته معادل ۷۵۰"),
            ("1202", "موجودی سکه", "asset", "IRR", "سکه امامی، نیم، ربع و گرمی"),
            ("1301", "حساب‌های دریافتنی (بدهکاران)", "asset", "IRR", "مطالبات از مشتریان"),
            ("2101", "حساب‌های پرداختنی (بستانکاران)", "liability", "IRR", "بدهی به تأمین‌کنندگان و بنکداران"),
            ("2102", "مالیات بر ارزش افزوده پرداختنی", "liability", "IRR", "مالیات فروش"),
            ("3101", "سرمایه اولیه", "equity", "IRR", "سرمایه مالک"),
            ("4101", "فروش طلا و جواهر", "revenue", "IRR", "درآمد فروش طلا"),
            ("4102", "درآمد اجرت ساخت", "revenue", "IRR", "درآمد اجرت"),
            ("4103", "فروش کالا و خدمات", "revenue", "IRR", "درآمد فروش عمومی"),
            ("4104", "سود تسعیر ارز و طلا", "revenue", "IRR", "سود ناشی از نوسان نرخ"),
            ("5101", "بهای تمام‌شده کالای فروش‌رفته", "expense", "IRR", "بهای تمام‌شده"),
            ("5102", "هزینه‌های جاری و عملیاتی", "expense", "IRR", "اجاره، حقوق، آب و برق"),
            ("5103", "زیان تسعیر ارز و طلا", "expense", "IRR", "زیان ناشی از نوسان نرخ"),
        ];
        for (code, name, cat, cur, desc) in defaults {
            conn.execute(
                "INSERT INTO accounts (code, name, category, currency, description, is_system) VALUES (?1, ?2, ?3, ?4, ?5, 1)",
                params![code, name, cat, cur, desc],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

pub fn load_all_state(conn: &Connection) -> Result<AppStateData, String> {
    let settings = conn
        .query_row(
            "SELECT business_name, owner_name, phone, national_id, economic_code, address, default_gold_vat_percent, default_gold_profit_percent, currency_label, invoice_footer_note, font_family, font_size_px, price_source, custom_api_url, market_price_enabled, market_price_source, market_custom_api_url, custom_api_providers_json, theme_id FROM settings WHERE id = 1",
            [],
            |r| {
                Ok(BusinessSettings {
                    business_name: r.get(0)?,
                    owner_name: r.get(1)?,
                    phone: r.get(2)?,
                    national_id: r.get(3)?,
                    economic_code: r.get(4)?,
                    address: r.get(5)?,
                    default_gold_vat_percent: r.get(6)?,
                    default_gold_profit_percent: r.get(7)?,
                    currency_label: r.get(8)?,
                    invoice_footer_note: r.get(9)?,
                    font_family: r.get(10)?,
                    font_size_px: r.get(11)?,
                    price_source: r.get(12)?,
                    custom_api_url: r.get(13)?,
                    market_price_enabled: r.get::<_, i64>(14)? != 0,
                    market_price_source: r.get(15)?,
                    market_custom_api_url: r.get(16)?,
                    custom_api_providers_json: r.get(17)?,
                    theme_id: r.get(18)?,
                })
            },
        )
        .map_err(|e| e.to_string())?;

    let rates = conn
        .query_row(
            "SELECT usd_rate, eur_rate, aed_rate, gold_750_gram, coin_emami, global_ounce_usd, usdt_rate, paxg_rate, xaut_rate, paxg_usd, xaut_usd, live_source, market_source, updated_at FROM rates WHERE id = 1",
            [],
            |r| {
                Ok(MarketRates {
                    usd_rate: r.get(0)?,
                    eur_rate: r.get(1)?,
                    aed_rate: r.get(2)?,
                    gold_750_gram: r.get(3)?,
                    coin_emami: r.get(4)?,
                    global_ounce_usd: r.get(5)?,
                    usdt_rate: r.get(6)?,
                    paxg_rate: r.get(7)?,
                    xaut_rate: r.get(8)?,
                    paxg_usd: r.get(9)?,
                    xaut_usd: r.get(10)?,
                    live_source: r.get(11)?,
                    market_source: r.get(12)?,
                    updated_at: r.get(13)?,
                })
            },
        )
        .map_err(|e| e.to_string())?;

    let accounts = {
        let mut stmt = conn
            .prepare("SELECT id, code, name, category, currency, description, is_system FROM accounts ORDER BY code ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(Account {
                    id: Some(r.get(0)?),
                    code: r.get(1)?,
                    name: r.get(2)?,
                    category: r.get(3)?,
                    currency: r.get(4)?,
                    description: r.get(5)?,
                    is_system: r.get::<_, i64>(6)? != 0,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?
    };

    let contacts = {
        let mut stmt = conn
            .prepare("SELECT id, name, kind, phone, national_id, address, balance_irr, balance_usd, balance_gold_750, notes FROM contacts ORDER BY id DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(Contact {
                    id: Some(r.get(0)?),
                    name: r.get(1)?,
                    kind: r.get(2)?,
                    phone: r.get(3)?,
                    national_id: r.get(4)?,
                    address: r.get(5)?,
                    balance_irr: r.get(6)?,
                    balance_usd: r.get(7)?,
                    balance_gold_750: r.get(8)?,
                    notes: r.get(9)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?
    };

    let journal_entries = {
        let mut stmt = conn
            .prepare("SELECT id, entry_no, date_jalali, description, reference_type, total_debit, total_credit FROM journal_entries ORDER BY id DESC")
            .map_err(|e| e.to_string())?;
        let entries_raw = stmt
            .query_map([], |r| {
                Ok(JournalEntry {
                    id: Some(r.get(0)?),
                    entry_no: r.get(1)?,
                    date_jalali: r.get(2)?,
                    description: r.get(3)?,
                    reference_type: r.get(4)?,
                    total_debit: r.get(5)?,
                    total_credit: r.get(6)?,
                    lines: Vec::new(),
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut result = Vec::with_capacity(entries_raw.len());
        let mut line_stmt = conn
            .prepare("SELECT id, account_code, account_name, description, debit, credit, currency, fx_amount, gold_weight_750 FROM journal_lines WHERE entry_id = ?1 ORDER BY id ASC")
            .map_err(|e| e.to_string())?;
        for mut entry in entries_raw {
            if let Some(eid) = entry.id {
                let lines = line_stmt
                    .query_map(params![eid], |r| {
                        Ok(JournalLine {
                            id: Some(r.get(0)?),
                            account_code: r.get(1)?,
                            account_name: r.get(2)?,
                            description: r.get(3)?,
                            debit: r.get(4)?,
                            credit: r.get(5)?,
                            currency: r.get(6)?,
                            fx_amount: r.get(7)?,
                            gold_weight_750: r.get(8)?,
                        })
                    })
                    .map_err(|e| e.to_string())?
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(|e| e.to_string())?;
                entry.lines = lines;
            }
            result.push(entry);
        }
        result
    };

    let invoices = {
        let mut stmt = conn
            .prepare("SELECT id, invoice_no, invoice_type, category, date_jalali, contact_id, contact_name, contact_phone, contact_national_id, contact_address, settlement_mode, usd_rate_at_issue, gold_rate_at_issue, subtotal, discount_total, tax_total, grand_total, paid_irr, paid_usd, paid_gold_750, notes FROM invoices ORDER BY id DESC")
            .map_err(|e| e.to_string())?;
        let inv_raw = stmt
            .query_map([], |r| {
                Ok(Invoice {
                    id: Some(r.get(0)?),
                    invoice_no: r.get(1)?,
                    invoice_type: r.get(2)?,
                    category: r.get(3)?,
                    date_jalali: r.get(4)?,
                    contact_id: r.get(5)?,
                    contact_name: r.get(6)?,
                    contact_phone: r.get(7)?,
                    contact_national_id: r.get(8)?,
                    contact_address: r.get(9)?,
                    settlement_mode: r.get(10)?,
                    usd_rate_at_issue: r.get(11)?,
                    gold_rate_at_issue: r.get(12)?,
                    subtotal: r.get(13)?,
                    discount_total: r.get(14)?,
                    tax_total: r.get(15)?,
                    grand_total: r.get(16)?,
                    paid_irr: r.get(17)?,
                    paid_usd: r.get(18)?,
                    paid_gold_750: r.get(19)?,
                    notes: r.get(20)?,
                    items: Vec::new(),
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut result = Vec::with_capacity(inv_raw.len());
        let mut item_stmt = conn
            .prepare("SELECT id, title, item_kind, quantity, weight_gram, purity, weight_750, unit_price, making_fee_percent, making_fee_amount, profit_percent, profit_amount, tax_percent, tax_amount, discount, total_price FROM invoice_items WHERE invoice_id = ?1 ORDER BY id ASC")
            .map_err(|e| e.to_string())?;
        for mut inv in inv_raw {
            if let Some(iid) = inv.id {
                let items = item_stmt
                    .query_map(params![iid], |r| {
                        Ok(InvoiceItem {
                            id: Some(r.get(0)?),
                            title: r.get(1)?,
                            item_kind: r.get(2)?,
                            quantity: r.get(3)?,
                            weight_gram: r.get(4)?,
                            purity: r.get(5)?,
                            weight_750: r.get(6)?,
                            unit_price: r.get(7)?,
                            making_fee_percent: r.get(8)?,
                            making_fee_amount: r.get(9)?,
                            profit_percent: r.get(10)?,
                            profit_amount: r.get(11)?,
                            tax_percent: r.get(12)?,
                            tax_amount: r.get(13)?,
                            discount: r.get(14)?,
                            total_price: r.get(15)?,
                        })
                    })
                    .map_err(|e| e.to_string())?
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(|e| e.to_string())?;
                inv.items = items;
            }
            result.push(inv);
        }
        result
    };

    let gold_movements = {
        let mut stmt = conn
            .prepare("SELECT id, date_jalali, movement_type, item_type, title, contact_name, gross_weight, purity, weight_750, rate_per_gram_750, total_irr, notes FROM gold_movements ORDER BY id DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(GoldMovement {
                    id: Some(r.get(0)?),
                    date_jalali: r.get(1)?,
                    movement_type: r.get(2)?,
                    item_type: r.get(3)?,
                    title: r.get(4)?,
                    contact_name: r.get(5)?,
                    gross_weight: r.get(6)?,
                    purity: r.get(7)?,
                    weight_750: r.get(8)?,
                    rate_per_gram_750: r.get(9)?,
                    total_irr: r.get(10)?,
                    notes: r.get(11)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?
    };

    let fx_trades = {
        let mut stmt = conn
            .prepare("SELECT id, date_jalali, trade_type, currency, amount_fx, rate_irr, total_irr, contact_name, notes FROM fx_trades ORDER BY id DESC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(FxTrade {
                    id: Some(r.get(0)?),
                    date_jalali: r.get(1)?,
                    trade_type: r.get(2)?,
                    currency: r.get(3)?,
                    amount_fx: r.get(4)?,
                    rate_irr: r.get(5)?,
                    total_irr: r.get(6)?,
                    contact_name: r.get(7)?,
                    notes: r.get(8)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?
    };

    Ok(AppStateData {
        settings,
        rates,
        accounts,
        contacts,
        journal_entries,
        invoices,
        gold_movements,
        fx_trades,
    })
}

pub fn save_settings(conn: &Connection, s: &BusinessSettings) -> Result<(), String> {
    conn.execute(
        "UPDATE settings SET business_name=?1, owner_name=?2, phone=?3, national_id=?4, economic_code=?5, address=?6, default_gold_vat_percent=?7, default_gold_profit_percent=?8, currency_label=?9, invoice_footer_note=?10, font_family=?11, font_size_px=?12, price_source=?13, custom_api_url=?14, market_price_enabled=?15, market_price_source=?16, market_custom_api_url=?17, custom_api_providers_json=?18, theme_id=?19 WHERE id = 1",
        params![
            s.business_name,
            s.owner_name,
            s.phone,
            s.national_id,
            s.economic_code,
            s.address,
            s.default_gold_vat_percent,
            s.default_gold_profit_percent,
            s.currency_label,
            s.invoice_footer_note,
            s.font_family,
            s.font_size_px,
            s.price_source,
            s.custom_api_url,
            if s.market_price_enabled { 1 } else { 0 },
            s.market_price_source,
            s.market_custom_api_url,
            s.custom_api_providers_json,
            s.theme_id
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn save_rates(conn: &Connection, r: &MarketRates) -> Result<(), String> {
    conn.execute(
        "UPDATE rates SET usd_rate=?1, eur_rate=?2, aed_rate=?3, gold_750_gram=?4, coin_emami=?5, global_ounce_usd=?6, usdt_rate=?7, paxg_rate=?8, xaut_rate=?9, paxg_usd=?10, xaut_usd=?11, live_source=?12, market_source=?13, updated_at=?14 WHERE id = 1",
        params![
            r.usd_rate,
            r.eur_rate,
            r.aed_rate,
            r.gold_750_gram,
            r.coin_emami,
            r.global_ounce_usd,
            r.usdt_rate,
            r.paxg_rate,
            r.xaut_rate,
            r.paxg_usd,
            r.xaut_usd,
            r.live_source,
            r.market_source,
            r.updated_at
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn upsert_account(conn: &Connection, a: &Account) -> Result<(), String> {
    if let Some(id) = a.id {
        conn.execute(
            "UPDATE accounts SET code=?1, name=?2, category=?3, currency=?4, description=?5 WHERE id=?6",
            params![a.code, a.name, a.category, a.currency, a.description, id],
        )
        .map_err(|e| e.to_string())?;
    } else {
        conn.execute(
            "INSERT INTO accounts (code, name, category, currency, description, is_system) VALUES (?1, ?2, ?3, ?4, ?5, 0)",
            params![a.code, a.name, a.category, a.currency, a.description],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn delete_account(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("DELETE FROM accounts WHERE id=?1 AND is_system=0", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn upsert_contact(conn: &Connection, c: &Contact) -> Result<i64, String> {
    if let Some(id) = c.id {
        conn.execute(
            "UPDATE contacts SET name=?1, kind=?2, phone=?3, national_id=?4, address=?5, balance_irr=?6, balance_usd=?7, balance_gold_750=?8, notes=?9 WHERE id=?10",
            params![
                c.name,
                c.kind,
                c.phone,
                c.national_id,
                c.address,
                c.balance_irr,
                c.balance_usd,
                c.balance_gold_750,
                c.notes,
                id
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO contacts (name, kind, phone, national_id, address, balance_irr, balance_usd, balance_gold_750, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                c.name,
                c.kind,
                c.phone,
                c.national_id,
                c.address,
                c.balance_irr,
                c.balance_usd,
                c.balance_gold_750,
                c.notes
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }
}

pub fn delete_contact(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("DELETE FROM contacts WHERE id=?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn add_journal_entry(conn: &mut Connection, entry: &JournalEntry) -> Result<i64, String> {
    if entry.lines.len() < 2 {
        return Err("هر سند حسابداری باید حداقل ۲ آرتیکل داشته باشد.".to_string());
    }
    let mut total_debit = Decimal::ZERO;
    let mut total_credit = Decimal::ZERO;
    for line in &entry.lines {
        total_debit += parse_dec(&line.debit);
        total_credit += parse_dec(&line.credit);
    }
    if total_debit <= Decimal::ZERO {
        return Err("جمع سند باید بزرگ‌تر از صفر باشد.".to_string());
    }
    if (total_debit - total_credit).abs() > Decimal::new(1, 2) {
        return Err(format!(
            "سند تراز نیست! بدهکار ({}) ≠ بستانکار ({})",
            fmt_dec(total_debit),
            fmt_dec(total_credit)
        ));
    }

    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO journal_entries (entry_no, date_jalali, description, reference_type, total_debit, total_credit) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            entry.entry_no,
            entry.date_jalali,
            entry.description,
            entry.reference_type,
            fmt_dec(total_debit),
            fmt_dec(total_credit)
        ],
    )
    .map_err(|e| e.to_string())?;
    let entry_id = tx.last_insert_rowid();

    for line in &entry.lines {
        tx.execute(
            "INSERT INTO journal_lines (entry_id, account_code, account_name, description, debit, credit, currency, fx_amount, gold_weight_750) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                entry_id,
                line.account_code,
                line.account_name,
                line.description,
                fmt_dec(parse_dec(&line.debit)),
                fmt_dec(parse_dec(&line.credit)),
                line.currency,
                line.fx_amount,
                line.gold_weight_750
            ],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(entry_id)
}

pub fn delete_journal_entry(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("DELETE FROM journal_entries WHERE id=?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn add_invoice(conn: &mut Connection, inv: &Invoice) -> Result<i64, String> {
    if inv.items.is_empty() {
        return Err("فاکتور باید حداقل یک ردیف داشته باشد.".to_string());
    }
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO invoices (invoice_no, invoice_type, category, date_jalali, contact_id, contact_name, contact_phone, contact_national_id, contact_address, settlement_mode, usd_rate_at_issue, gold_rate_at_issue, subtotal, discount_total, tax_total, grand_total, paid_irr, paid_usd, paid_gold_750, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)",
        params![
            inv.invoice_no,
            inv.invoice_type,
            inv.category,
            inv.date_jalali,
            inv.contact_id,
            inv.contact_name,
            inv.contact_phone,
            inv.contact_national_id,
            inv.contact_address,
            inv.settlement_mode,
            inv.usd_rate_at_issue,
            inv.gold_rate_at_issue,
            inv.subtotal,
            inv.discount_total,
            inv.tax_total,
            inv.grand_total,
            inv.paid_irr,
            inv.paid_usd,
            inv.paid_gold_750,
            inv.notes
        ],
    )
    .map_err(|e| e.to_string())?;
    let invoice_id = tx.last_insert_rowid();

    let mut total_gold_750 = Decimal::ZERO;
    for item in &inv.items {
        total_gold_750 += parse_dec(&item.weight_750);
        tx.execute(
            "INSERT INTO invoice_items (invoice_id, title, item_kind, quantity, weight_gram, purity, weight_750, unit_price, making_fee_percent, making_fee_amount, profit_percent, profit_amount, tax_percent, tax_amount, discount, total_price)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
            params![
                invoice_id,
                item.title,
                item.item_kind,
                item.quantity,
                item.weight_gram,
                item.purity,
                item.weight_750,
                item.unit_price,
                item.making_fee_percent,
                item.making_fee_amount,
                item.profit_percent,
                item.profit_amount,
                item.tax_percent,
                item.tax_amount,
                item.discount,
                item.total_price
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    // Automatic gold inventory movement for gold invoices
    if inv.category == "gold" && total_gold_750 > Decimal::ZERO {
        let mov_type = if inv.invoice_type == "purchase" {
            "in"
        } else {
            "out"
        };
        tx.execute(
            "INSERT INTO gold_movements (date_jalali, movement_type, item_type, title, contact_name, gross_weight, purity, weight_750, rate_per_gram_750, total_irr, notes)
             VALUES (?1, ?2, 'crafted', ?3, ?4, ?5, '750', ?6, ?7, ?8, ?9)",
            params![
                inv.date_jalali,
                mov_type,
                format!("بابت فاکتور {}", inv.invoice_no),
                inv.contact_name,
                fmt_dec(total_gold_750),
                fmt_dec(total_gold_750),
                inv.gold_rate_at_issue,
                inv.grand_total,
                inv.notes
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    // Update contact balance & create automatic balanced double-entry journal entry
    let grand = parse_dec(&inv.grand_total);
    let tax = parse_dec(&inv.tax_total).max(Decimal::ZERO);
    let paid_irr = parse_dec(&inv.paid_irr).max(Decimal::ZERO);
    let usd_rate = parse_dec(&inv.usd_rate_at_issue);
    let paid_usd = parse_dec(&inv.paid_usd).max(Decimal::ZERO);
    let paid_usd_irr = paid_usd * usd_rate;
    let gold_rate = parse_dec(&inv.gold_rate_at_issue);
    let paid_gold = parse_dec(&inv.paid_gold_750).max(Decimal::ZERO);
    let paid_gold_irr = paid_gold * gold_rate;
    let total_paid = paid_irr + paid_usd_irr + paid_gold_irr;
    let unpaid = grand - total_paid;

    if let Some(cid) = inv.contact_id {
        if unpaid.abs() > Decimal::ZERO {
            let delta = if inv.invoice_type == "sale" {
                unpaid
            } else {
                -unpaid
            };
            let current_str: String = tx
                .query_row(
                    "SELECT balance_irr FROM contacts WHERE id=?1",
                    params![cid],
                    |r| r.get(0),
                )
                .unwrap_or_else(|_| "0".to_string());
            let new_bal = parse_dec(&current_str) + delta;
            tx.execute(
                "UPDATE contacts SET balance_irr=?1 WHERE id=?2",
                params![fmt_dec(new_bal), cid],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    // Automatic double-entry journal entry linked to invoice
    if grand > Decimal::ZERO {
        let entry_no = format!("INV-{}", inv.invoice_no);
        let ref_type = format!("invoice:{}", inv.invoice_no);
        let desc = format!(
            "ثبت خودکار {} ({}) — {}",
            if inv.invoice_type == "sale" {
                "فاکتور فروش"
            } else {
                "فاکتور خرید"
            },
            inv.invoice_no,
            inv.contact_name
        );

        let mut lines: Vec<(&str, &str, Decimal, Decimal, &str, Decimal, Decimal)> = Vec::new();
        if inv.invoice_type == "sale" {
            let net_rev = (grand - tax).max(Decimal::ZERO);
            let (rev_code, rev_name) = match inv.category.as_str() {
                "gold" => ("4101", "فروش طلا و جواهر"),
                "fx" => ("4104", "سود تسعیر ارز و طلا"),
                _ => ("4103", "فروش کالا و خدمات"),
            };
            if net_rev > Decimal::ZERO {
                lines.push((rev_code, rev_name, Decimal::ZERO, net_rev, "IRR", Decimal::ZERO, Decimal::ZERO));
            }
            if tax > Decimal::ZERO {
                lines.push(("2102", "مالیات بر ارزش افزوده پرداختنی", Decimal::ZERO, tax, "IRR", Decimal::ZERO, Decimal::ZERO));
            }
            if paid_irr > Decimal::ZERO {
                lines.push(("1101", "صندوق ریالی", paid_irr, Decimal::ZERO, "IRR", Decimal::ZERO, Decimal::ZERO));
            }
            if paid_usd_irr > Decimal::ZERO {
                lines.push(("1103", "صندوق ارزی (دلار USD)", paid_usd_irr, Decimal::ZERO, "USD", paid_usd, Decimal::ZERO));
            }
            if paid_gold_irr > Decimal::ZERO {
                lines.push(("1201", "موجودی طلای ۱۸ عیار (۷۵۰)", paid_gold_irr, Decimal::ZERO, "GOLD_750", Decimal::ZERO, paid_gold));
            }
            if unpaid > Decimal::ZERO {
                lines.push(("1301", "حساب‌های دریافتنی (بدهکاران)", unpaid, Decimal::ZERO, "IRR", Decimal::ZERO, Decimal::ZERO));
            } else if unpaid < Decimal::ZERO {
                lines.push(("2101", "حساب‌های پرداختنی (بستانکاران)", Decimal::ZERO, -unpaid, "IRR", Decimal::ZERO, Decimal::ZERO));
            }
        } else {
            let (inv_code, inv_name) = match inv.category.as_str() {
                "gold" => ("1201", "موجودی طلای ۱۸ عیار (۷۵۰)"),
                "fx" => ("1103", "صندوق ارزی (دلار USD)"),
                _ => ("5101", "بهای تمام‌شده کالای فروش‌رفته"),
            };
            lines.push((inv_code, inv_name, grand, Decimal::ZERO, "IRR", Decimal::ZERO, Decimal::ZERO));
            if paid_irr > Decimal::ZERO {
                lines.push(("1101", "صندوق ریالی", Decimal::ZERO, paid_irr, "IRR", Decimal::ZERO, Decimal::ZERO));
            }
            if paid_usd_irr > Decimal::ZERO {
                lines.push(("1103", "صندوق ارزی (دلار USD)", Decimal::ZERO, paid_usd_irr, "USD", paid_usd, Decimal::ZERO));
            }
            if paid_gold_irr > Decimal::ZERO {
                lines.push(("1201", "موجودی طلای ۱۸ عیار (۷۵۰)", Decimal::ZERO, paid_gold_irr, "GOLD_750", Decimal::ZERO, paid_gold));
            }
            if unpaid > Decimal::ZERO {
                lines.push(("2101", "حساب‌های پرداختنی (بستانکاران)", Decimal::ZERO, unpaid, "IRR", Decimal::ZERO, Decimal::ZERO));
            } else if unpaid < Decimal::ZERO {
                lines.push(("1301", "حساب‌های دریافتنی (بدهکاران)", -unpaid, Decimal::ZERO, "IRR", Decimal::ZERO, Decimal::ZERO));
            }
        }

        let total_deb: Decimal = lines.iter().map(|l| l.2).sum();
        let total_cred: Decimal = lines.iter().map(|l| l.3).sum();
        if lines.len() >= 2 && (total_deb - total_cred).abs() <= Decimal::new(1, 2) {
            let _ = tx.execute(
                "INSERT OR IGNORE INTO journal_entries (entry_no, date_jalali, description, reference_type, total_debit, total_credit) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![entry_no, inv.date_jalali, desc, ref_type, fmt_dec(total_deb), fmt_dec(total_cred)],
            );
            if let Ok(entry_id) = tx.query_row(
                "SELECT id FROM journal_entries WHERE entry_no = ?1",
                params![entry_no],
                |r| r.get::<_, i64>(0),
            ) {
                let _ = tx.execute("DELETE FROM journal_lines WHERE entry_id = ?1", params![entry_id]);
                for (code, name, deb, cred, cur, fx_amt, gw) in lines {
                    let _ = tx.execute(
                        "INSERT INTO journal_lines (entry_id, account_code, account_name, description, debit, credit, currency, fx_amount, gold_weight_750) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                        params![
                            entry_id,
                            code,
                            name,
                            desc,
                            fmt_dec(deb),
                            fmt_dec(cred),
                            cur,
                            fmt_dec(fx_amt),
                            fmt_dec(gw)
                        ],
                    );
                }
            }
        }
    }

    tx.commit().map_err(|e| e.to_string())?;
    Ok(invoice_id)
}

pub fn delete_invoice(conn: &mut Connection, id: i64) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let row = tx.query_row(
        "SELECT invoice_no, invoice_type, contact_id, grand_total, paid_irr, paid_usd, paid_gold_750, usd_rate_at_issue, gold_rate_at_issue FROM invoices WHERE id=?1",
        params![id],
        |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, Option<i64>>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, String>(5)?,
                r.get::<_, String>(6)?,
                r.get::<_, String>(7)?,
                r.get::<_, String>(8)?,
            ))
        },
    );

    if let Ok((inv_no, inv_type, contact_id, grand_s, paid_irr_s, paid_usd_s, paid_gold_s, usd_rate_s, gold_rate_s)) = row {
        // 1. Reverse contact balance delta
        if let Some(cid) = contact_id {
            let grand = parse_dec(&grand_s);
            let paid_irr = parse_dec(&paid_irr_s);
            let paid_usd_irr = parse_dec(&paid_usd_s) * parse_dec(&usd_rate_s);
            let paid_gold_irr = parse_dec(&paid_gold_s) * parse_dec(&gold_rate_s);
            let unpaid = grand - paid_irr - paid_usd_irr - paid_gold_irr;
            if unpaid.abs() > Decimal::ZERO {
                let reverse_delta = if inv_type == "sale" { -unpaid } else { unpaid };
                let current_str: String = tx
                    .query_row(
                        "SELECT balance_irr FROM contacts WHERE id=?1",
                        params![cid],
                        |r| r.get(0),
                    )
                    .unwrap_or_else(|_| "0".to_string());
                let new_bal = parse_dec(&current_str) + reverse_delta;
                let _ = tx.execute(
                    "UPDATE contacts SET balance_irr=?1 WHERE id=?2",
                    params![fmt_dec(new_bal), cid],
                );
            }
        }
        // 2. Remove auto-generated gold movement
        let mov_title = format!("بابت فاکتور {inv_no}");
        let _ = tx.execute("DELETE FROM gold_movements WHERE title=?1", params![mov_title]);
        // 3. Remove auto-generated journal entry (cascades journal_lines)
        let ref_type = format!("invoice:{inv_no}");
        let _ = tx.execute("DELETE FROM journal_entries WHERE reference_type=?1", params![ref_type]);
    }

    // 4. Delete invoice (cascades invoice_items)
    tx.execute("DELETE FROM invoices WHERE id=?1", params![id])
        .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn restore_state(conn: &mut Connection, data: &AppStateData) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute_batch(
        "
        DELETE FROM journal_lines;
        DELETE FROM journal_entries;
        DELETE FROM invoice_items;
        DELETE FROM invoices;
        DELETE FROM gold_movements;
        DELETE FROM fx_trades;
        DELETE FROM contacts;
        DELETE FROM accounts;
        ",
    )
    .map_err(|e| e.to_string())?;

    let s = &data.settings;
    tx.execute(
        "UPDATE settings SET business_name=?1, owner_name=?2, phone=?3, national_id=?4, economic_code=?5, address=?6, default_gold_vat_percent=?7, default_gold_profit_percent=?8, currency_label=?9, invoice_footer_note=?10, font_family=?11, font_size_px=?12, price_source=?13, custom_api_url=?14, market_price_enabled=?15, market_price_source=?16, market_custom_api_url=?17, custom_api_providers_json=?18, theme_id=?19 WHERE id = 1",
        params![
            s.business_name,
            s.owner_name,
            s.phone,
            s.national_id,
            s.economic_code,
            s.address,
            s.default_gold_vat_percent,
            s.default_gold_profit_percent,
            s.currency_label,
            s.invoice_footer_note,
            s.font_family,
            s.font_size_px,
            s.price_source,
            s.custom_api_url,
            if s.market_price_enabled { 1 } else { 0 },
            s.market_price_source,
            s.market_custom_api_url,
            s.custom_api_providers_json,
            s.theme_id
        ],
    )
    .map_err(|e| e.to_string())?;

    let r = &data.rates;
    tx.execute(
        "UPDATE rates SET usd_rate=?1, eur_rate=?2, aed_rate=?3, gold_750_gram=?4, coin_emami=?5, global_ounce_usd=?6, usdt_rate=?7, paxg_rate=?8, xaut_rate=?9, paxg_usd=?10, xaut_usd=?11, live_source=?12, market_source=?13, updated_at=?14 WHERE id = 1",
        params![
            r.usd_rate,
            r.eur_rate,
            r.aed_rate,
            r.gold_750_gram,
            r.coin_emami,
            r.global_ounce_usd,
            r.usdt_rate,
            r.paxg_rate,
            r.xaut_rate,
            r.paxg_usd,
            r.xaut_usd,
            r.live_source,
            r.market_source,
            r.updated_at
        ],
    )
    .map_err(|e| e.to_string())?;

    for a in &data.accounts {
        tx.execute(
            "INSERT INTO accounts (code, name, category, currency, description, is_system) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![a.code, a.name, a.category, a.currency, a.description, if a.is_system { 1 } else { 0 }],
        )
        .map_err(|e| e.to_string())?;
    }

    for c in &data.contacts {
        tx.execute(
            "INSERT INTO contacts (id, name, kind, phone, national_id, address, balance_irr, balance_usd, balance_gold_750, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![c.id, c.name, c.kind, c.phone, c.national_id, c.address, c.balance_irr, c.balance_usd, c.balance_gold_750, c.notes],
        )
        .map_err(|e| e.to_string())?;
    }

    for entry in &data.journal_entries {
        tx.execute(
            "INSERT INTO journal_entries (entry_no, date_jalali, description, reference_type, total_debit, total_credit) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![entry.entry_no, entry.date_jalali, entry.description, entry.reference_type, entry.total_debit, entry.total_credit],
        )
        .map_err(|e| e.to_string())?;
        let eid = tx.last_insert_rowid();
        for l in &entry.lines {
            tx.execute(
                "INSERT INTO journal_lines (entry_id, account_code, account_name, description, debit, credit, currency, fx_amount, gold_weight_750) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![eid, l.account_code, l.account_name, l.description, l.debit, l.credit, l.currency, l.fx_amount, l.gold_weight_750],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    for inv in &data.invoices {
        tx.execute(
            "INSERT INTO invoices (invoice_no, invoice_type, category, date_jalali, contact_id, contact_name, contact_phone, contact_national_id, contact_address, settlement_mode, usd_rate_at_issue, gold_rate_at_issue, subtotal, discount_total, tax_total, grand_total, paid_irr, paid_usd, paid_gold_750, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)",
            params![
                inv.invoice_no, inv.invoice_type, inv.category, inv.date_jalali, inv.contact_id,
                inv.contact_name, inv.contact_phone, inv.contact_national_id, inv.contact_address,
                inv.settlement_mode, inv.usd_rate_at_issue, inv.gold_rate_at_issue, inv.subtotal,
                inv.discount_total, inv.tax_total, inv.grand_total, inv.paid_irr, inv.paid_usd,
                inv.paid_gold_750, inv.notes
            ],
        )
        .map_err(|e| e.to_string())?;
        let iid = tx.last_insert_rowid();
        for it in &inv.items {
            tx.execute(
                "INSERT INTO invoice_items (invoice_id, title, item_kind, quantity, weight_gram, purity, weight_750, unit_price, making_fee_percent, making_fee_amount, profit_percent, profit_amount, tax_percent, tax_amount, discount, total_price)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
                params![
                    iid, it.title, it.item_kind, it.quantity, it.weight_gram, it.purity,
                    it.weight_750, it.unit_price, it.making_fee_percent, it.making_fee_amount,
                    it.profit_percent, it.profit_amount, it.tax_percent, it.tax_amount,
                    it.discount, it.total_price
                ],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    for m in &data.gold_movements {
        tx.execute(
            "INSERT INTO gold_movements (date_jalali, movement_type, item_type, title, contact_name, gross_weight, purity, weight_750, rate_per_gram_750, total_irr, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                m.date_jalali, m.movement_type, m.item_type, m.title, m.contact_name,
                m.gross_weight, m.purity, m.weight_750, m.rate_per_gram_750, m.total_irr, m.notes
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    for t in &data.fx_trades {
        tx.execute(
            "INSERT INTO fx_trades (date_jalali, trade_type, currency, amount_fx, rate_irr, total_irr, contact_name, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                t.date_jalali, t.trade_type, t.currency, t.amount_fx, t.rate_irr, t.total_irr, t.contact_name, t.notes
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn add_gold_movement(conn: &Connection, m: &GoldMovement) -> Result<i64, String> {
    let gross = parse_dec(&m.gross_weight);
    let purity = parse_dec(&m.purity);
    let w750 = if gross > Decimal::ZERO && purity > Decimal::ZERO {
        (gross * purity) / Decimal::from(750)
    } else {
        parse_dec(&m.weight_750)
    };
    let rate = parse_dec(&m.rate_per_gram_750);
    let total = if rate > Decimal::ZERO {
        w750 * rate
    } else {
        parse_dec(&m.total_irr)
    };

    conn.execute(
        "INSERT INTO gold_movements (date_jalali, movement_type, item_type, title, contact_name, gross_weight, purity, weight_750, rate_per_gram_750, total_irr, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            m.date_jalali,
            m.movement_type,
            m.item_type,
            m.title,
            m.contact_name,
            fmt_dec(gross),
            fmt_dec(purity),
            fmt_dec(w750.round_dp(4)),
            fmt_dec(rate),
            fmt_dec(total.round_dp(0)),
            m.notes
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(conn.last_insert_rowid())
}

pub fn delete_gold_movement(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("DELETE FROM gold_movements WHERE id=?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn add_fx_trade(conn: &Connection, t: &FxTrade) -> Result<i64, String> {
    let amount = parse_dec(&t.amount_fx);
    let rate = parse_dec(&t.rate_irr);
    let total = amount * rate;
    conn.execute(
        "INSERT INTO fx_trades (date_jalali, trade_type, currency, amount_fx, rate_irr, total_irr, contact_name, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            t.date_jalali,
            t.trade_type,
            t.currency,
            fmt_dec(amount),
            fmt_dec(rate),
            fmt_dec(total.round_dp(0)),
            t.contact_name,
            t.notes
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(conn.last_insert_rowid())
}

pub fn delete_fx_trade(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("DELETE FROM fx_trades WHERE id=?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn compute_trial_balance(conn: &Connection) -> Result<Vec<TrialBalanceRow>, String> {
    let mut stmt = conn
        .prepare("SELECT code, name, category FROM accounts ORDER BY code ASC")
        .map_err(|e| e.to_string())?;
    let accounts = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut totals: HashMap<String, (Decimal, Decimal)> = HashMap::new();
    let mut lstmt = conn
        .prepare("SELECT account_code, debit, credit FROM journal_lines")
        .map_err(|e| e.to_string())?;
    let lines = lstmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })
        .map_err(|e| e.to_string())?;

    for row in lines {
        let (code, deb_s, cred_s) = row.map_err(|e| e.to_string())?;
        let entry = totals.entry(code).or_insert((Decimal::ZERO, Decimal::ZERO));
        entry.0 += parse_dec(&deb_s);
        entry.1 += parse_dec(&cred_s);
    }

    let mut result = Vec::with_capacity(accounts.len());
    for (code, name, category) in accounts {
        let (deb, cred) = totals.get(&code).copied().unwrap_or((Decimal::ZERO, Decimal::ZERO));
        let diff = deb - cred;
        let (bal_deb, bal_cred) = if diff >= Decimal::ZERO {
            (diff, Decimal::ZERO)
        } else {
            (Decimal::ZERO, -diff)
        };
        result.push(TrialBalanceRow {
            account_code: code,
            account_name: name,
            category,
            total_debit: fmt_dec(deb),
            total_credit: fmt_dec(cred),
            balance_debit: fmt_dec(bal_deb),
            balance_credit: fmt_dec(bal_cred),
        });
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_journal_entry_rejects_unbalanced() {
        let mut conn = init_in_memory_db().expect("init in-memory db");
        let entry = JournalEntry {
            id: None,
            entry_no: "DOC-BAD-1".to_string(),
            date_jalali: "1405/10/09".to_string(),
            description: "سند نامتوازن تستی".to_string(),
            reference_type: "manual".to_string(),
            total_debit: "100000".to_string(),
            total_credit: "99000".to_string(),
            lines: vec![
                JournalLine {
                    id: None,
                    account_code: "1101".to_string(),
                    account_name: "صندوق ریالی".to_string(),
                    description: "".to_string(),
                    debit: "100000".to_string(),
                    credit: "0".to_string(),
                    currency: "IRR".to_string(),
                    fx_amount: "0".to_string(),
                    gold_weight_750: "0".to_string(),
                },
                JournalLine {
                    id: None,
                    account_code: "4101".to_string(),
                    account_name: "فروش طلا و جواهر".to_string(),
                    description: "".to_string(),
                    debit: "0".to_string(),
                    credit: "99000".to_string(),
                    currency: "IRR".to_string(),
                    fx_amount: "0".to_string(),
                    gold_weight_750: "0".to_string(),
                },
            ],
        };
        let res = add_journal_entry(&mut conn, &entry);
        assert!(res.is_err(), "Unbalanced journal entry must be rejected");
    }

    #[test]
    fn test_journal_entry_accepts_balanced_and_trial_balance() {
        let mut conn = init_in_memory_db().expect("init in-memory db");
        let entry = JournalEntry {
            id: None,
            entry_no: "DOC-OK-1".to_string(),
            date_jalali: "1405/10/09".to_string(),
            description: "سند تراز تستی".to_string(),
            reference_type: "manual".to_string(),
            total_debit: "100000".to_string(),
            total_credit: "100000".to_string(),
            lines: vec![
                JournalLine {
                    id: None,
                    account_code: "1101".to_string(),
                    account_name: "صندوق ریالی".to_string(),
                    description: "".to_string(),
                    debit: "100000".to_string(),
                    credit: "0".to_string(),
                    currency: "IRR".to_string(),
                    fx_amount: "0".to_string(),
                    gold_weight_750: "0".to_string(),
                },
                JournalLine {
                    id: None,
                    account_code: "4101".to_string(),
                    account_name: "فروش طلا و جواهر".to_string(),
                    description: "".to_string(),
                    debit: "0".to_string(),
                    credit: "100000".to_string(),
                    currency: "IRR".to_string(),
                    fx_amount: "0".to_string(),
                    gold_weight_750: "0".to_string(),
                },
            ],
        };
        let id = add_journal_entry(&mut conn, &entry).expect("balanced entry should succeed");
        assert!(id > 0);

        let tb = compute_trial_balance(&conn).expect("trial balance");
        let cash = tb.iter().find(|r| r.account_code == "1101").expect("cash row");
        let rev = tb.iter().find(|r| r.account_code == "4101").expect("rev row");
        assert_eq!(cash.total_debit, "100000");
        assert_eq!(cash.balance_debit, "100000");
        assert_eq!(rev.total_credit, "100000");
        assert_eq!(rev.balance_credit, "100000");
    }

    #[test]
    fn test_invoice_auto_journal_and_full_reversal_on_delete() {
        let mut conn = init_in_memory_db().expect("init in-memory db");
        let contact_id = upsert_contact(
            &conn,
            &Contact {
                id: None,
                name: "مشتری تست".to_string(),
                kind: "customer".to_string(),
                phone: "09120000000".to_string(),
                national_id: "".to_string(),
                address: "".to_string(),
                balance_irr: "0".to_string(),
                balance_usd: "0".to_string(),
                balance_gold_750: "0".to_string(),
                notes: "".to_string(),
            },
        )
        .expect("create contact");

        let inv = Invoice {
            id: None,
            invoice_no: "T-1001".to_string(),
            invoice_type: "sale".to_string(),
            category: "gold".to_string(),
            date_jalali: "1405/10/09".to_string(),
            contact_id: Some(contact_id),
            contact_name: "مشتری تست".to_string(),
            contact_phone: "".to_string(),
            contact_national_id: "".to_string(),
            contact_address: "".to_string(),
            settlement_mode: "mixed".to_string(),
            usd_rate_at_issue: "290000".to_string(),
            gold_rate_at_issue: "25000000".to_string(),
            subtotal: "1000000".to_string(),
            discount_total: "0".to_string(),
            tax_total: "100000".to_string(),
            grand_total: "1100000".to_string(),
            paid_irr: "400000".to_string(),
            paid_usd: "0".to_string(),
            paid_gold_750: "0".to_string(),
            notes: "".to_string(),
            items: vec![InvoiceItem {
                id: None,
                title: "انگشتر تست".to_string(),
                item_kind: "gold".to_string(),
                quantity: "1".to_string(),
                weight_gram: "2".to_string(),
                purity: "750".to_string(),
                weight_750: "2".to_string(),
                unit_price: "25000000".to_string(),
                making_fee_percent: "0".to_string(),
                making_fee_amount: "0".to_string(),
                profit_percent: "0".to_string(),
                profit_amount: "0".to_string(),
                tax_percent: "10".to_string(),
                tax_amount: "100000".to_string(),
                discount: "0".to_string(),
                total_price: "1100000".to_string(),
            }],
        };

        let inv_id = add_invoice(&mut conn, &inv).expect("add invoice");

        let state = load_all_state(&conn).expect("load state");
        let contact = state.contacts.iter().find(|c| c.id == Some(contact_id)).unwrap();
        assert_eq!(contact.balance_irr, "700000", "Unpaid amount must be 700,000");

        let auto_entry = state
            .journal_entries
            .iter()
            .find(|e| e.reference_type == "invoice:T-1001")
            .expect("auto journal entry must exist");
        assert_eq!(auto_entry.total_debit, "1100000");
        assert_eq!(auto_entry.total_credit, "1100000");
        assert_eq!(state.gold_movements.len(), 1, "auto gold movement must be created");

        // Now delete the invoice and verify full reversal
        delete_invoice(&mut conn, inv_id).expect("delete invoice");
        let state_after = load_all_state(&conn).expect("load state after delete");
        let contact_after = state_after
            .contacts
            .iter()
            .find(|c| c.id == Some(contact_id))
            .unwrap();
        assert_eq!(contact_after.balance_irr, "0", "Contact balance must return to 0");
        assert_eq!(state_after.gold_movements.len(), 0, "Auto gold movement must be removed");
        assert!(
            state_after
                .journal_entries
                .iter()
                .all(|e| e.reference_type != "invoice:T-1001"),
            "Auto journal entry must be removed"
        );
    }

    #[test]
    fn test_gold_movement_purity_conversion_and_rounding() {
        let conn = init_in_memory_db().expect("init in-memory db");
        let mov = GoldMovement {
            id: None,
            date_jalali: "1405/10/09".to_string(),
            movement_type: "in".to_string(),
            item_type: "melted".to_string(),
            title: "آب‌شده ۹۰۰".to_string(),
            contact_name: "".to_string(),
            gross_weight: "10".to_string(),
            purity: "900".to_string(),
            weight_750: "0".to_string(),
            rate_per_gram_750: "6500000".to_string(),
            total_irr: "0".to_string(),
            notes: "".to_string(),
        };
        add_gold_movement(&conn, &mov).expect("add gold movement");
        let state = load_all_state(&conn).expect("load state");
        let saved = &state.gold_movements[0];
        // 10 * 900 / 750 = 12 grams of 750 gold
        assert_eq!(saved.weight_750, "12");
        // 12 * 6,500,000 = 78,000,000
        assert_eq!(saved.total_irr, "78000000");
    }

    #[test]
    fn test_settings_default_estedad_and_custom_api_providers_roundtrip() {
        let conn = init_in_memory_db().expect("init in-memory db");
        let mut s = load_all_state(&conn).expect("load state").settings;
        assert_eq!(s.font_family, "Estedad");
        s.custom_api_providers_json =
            r#"[{"id":"1","name":"صرافی تست","url":"https://example.com/a.json","kind":"crypto"}]"#
                .to_string();
        s.market_price_source = "custom:1".to_string();
        save_settings(&conn, &s).expect("save settings");

        let reloaded = load_all_state(&conn).expect("reload state").settings;
        assert_eq!(reloaded.font_family, "Estedad");
        assert_eq!(reloaded.market_price_source, "custom:1");
        assert!(reloaded.custom_api_providers_json.contains("صرافی تست"));
    }
}
