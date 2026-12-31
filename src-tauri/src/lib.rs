mod db;
mod live_rates;
mod models;

use models::*;
use rusqlite::Connection;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Manager, State};

struct AppDb {
    conn: Mutex<Connection>,
    path: PathBuf,
}

#[tauri::command]
fn get_all_state(db: State<AppDb>) -> Result<AppStateData, String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::load_all_state(&conn)
}

#[tauri::command]
fn save_settings(db: State<AppDb>, settings: BusinessSettings) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::save_settings(&conn, &settings)
}

#[tauri::command]
fn save_rates(db: State<AppDb>, rates: MarketRates) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::save_rates(&conn, &rates)
}

#[tauri::command]
fn upsert_account(db: State<AppDb>, account: Account) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::upsert_account(&conn, &account)
}

#[tauri::command]
fn delete_account(db: State<AppDb>, id: i64) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::delete_account(&conn, id)
}

#[tauri::command]
fn upsert_contact(db: State<AppDb>, contact: Contact) -> Result<i64, String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::upsert_contact(&conn, &contact)
}

#[tauri::command]
fn delete_contact(db: State<AppDb>, id: i64) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::delete_contact(&conn, id)
}

#[tauri::command]
fn add_journal_entry(db: State<AppDb>, entry: JournalEntry) -> Result<i64, String> {
    let mut conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::add_journal_entry(&mut conn, &entry)
}

#[tauri::command]
fn delete_journal_entry(db: State<AppDb>, id: i64) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::delete_journal_entry(&conn, id)
}

#[tauri::command]
fn add_invoice(db: State<AppDb>, invoice: Invoice) -> Result<i64, String> {
    let mut conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::add_invoice(&mut conn, &invoice)
}

#[tauri::command]
fn delete_invoice(db: State<AppDb>, id: i64) -> Result<(), String> {
    let mut conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::delete_invoice(&mut conn, id)
}

#[tauri::command]
fn restore_state(db: State<AppDb>, data: AppStateData) -> Result<(), String> {
    let mut conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::restore_state(&mut conn, &data)
}

#[tauri::command]
fn add_gold_movement(db: State<AppDb>, movement: GoldMovement) -> Result<i64, String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::add_gold_movement(&conn, &movement)
}

#[tauri::command]
fn delete_gold_movement(db: State<AppDb>, id: i64) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::delete_gold_movement(&conn, id)
}

#[tauri::command]
fn add_fx_trade(db: State<AppDb>, trade: FxTrade) -> Result<i64, String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::add_fx_trade(&conn, &trade)
}

#[tauri::command]
fn delete_fx_trade(db: State<AppDb>, id: i64) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::delete_fx_trade(&conn, id)
}

#[tauri::command]
fn get_trial_balance(db: State<AppDb>) -> Result<Vec<TrialBalanceRow>, String> {
    let conn = db.conn.lock().map_err(|_| "Database lock failed".to_string())?;
    db::compute_trial_balance(&conn)
}

#[tauri::command]
async fn fetch_live_rates(
    source: Option<String>,
    custom_url: Option<String>,
    include_market: Option<bool>,
    market_source: Option<String>,
    market_custom_url: Option<String>,
    custom_name: Option<String>,
    market_custom_name: Option<String>,
) -> Result<LivePriceSnapshot, String> {
    live_rates::fetch_live_rates(
        source,
        custom_url,
        include_market,
        market_source,
        market_custom_url,
        custom_name,
        market_custom_name,
    )
    .await
}

#[tauri::command]
fn get_db_path(db: State<AppDb>) -> String {
    db.path.to_string_lossy().to_string()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from("."));
            let db_path = data_dir.join("zarrin_accounting.db");
            let conn = db::init_db(&db_path).expect("failed to initialize database");
            app.manage(AppDb {
                conn: Mutex::new(conn),
                path: db_path,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_all_state,
            save_settings,
            save_rates,
            upsert_account,
            delete_account,
            upsert_contact,
            delete_contact,
            add_journal_entry,
            delete_journal_entry,
            add_invoice,
            delete_invoice,
            restore_state,
            add_gold_movement,
            delete_gold_movement,
            add_fx_trade,
            delete_fx_trade,
            get_trial_balance,
            fetch_live_rates,
            get_db_path,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
