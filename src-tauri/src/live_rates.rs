use crate::models::LivePriceSnapshot;
use chrono::Local;
use reqwest::Client;
use serde_json::Value;
use std::time::Duration;

const TROY_OUNCE_GRAMS: f64 = 31.1034768;
const EMAMI_COIN_750_GRAMS: f64 = 8.133 * (900.0 / 750.0); // ~9.7596g of 750 gold (without bubble)

fn val_to_f64(v: &Value) -> f64 {
    if let Some(n) = v.as_f64() {
        return n;
    }
    if let Some(s) = v.as_str() {
        return s.trim().replace(',', "").parse::<f64>().unwrap_or(0.0);
    }
    0.0
}

#[derive(Default)]
struct TgjuData {
    usd_tmn: f64,
    eur_tmn: f64,
    aed_tmn: f64,
    gold_750_tmn: f64,
    coin_emami_tmn: f64,
    ounce_usd: f64,
}

async fn fetch_tgju(client: &Client) -> Result<TgjuData, String> {
    let resp = client
        .get("https://call4.tgju.org/ajax.json")
        .header("Referer", "https://www.tgju.org/")
        .send()
        .await
        .map_err(|e| format!("خطای اتصال به TGJU: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("TGJU پاسخ HTTP {} برگرداند", resp.status()));
    }
    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("خطای پردازش JSON TGJU: {e}"))?;

    let cur = &json["current"];
    // TGJU returns Iranian currency/gold/coin values in Rials -> divide by 10 for Toman
    let usd_tmn = val_to_f64(&cur["price_dollar_rl"]["p"]) / 10.0;
    let eur_tmn = val_to_f64(&cur["price_eur"]["p"]) / 10.0;
    let aed_tmn = val_to_f64(&cur["price_aed"]["p"]) / 10.0;
    let gold_750_tmn = val_to_f64(&cur["geram18"]["p"]) / 10.0;
    let coin_emami_tmn = val_to_f64(&cur["sekee"]["p"]) / 10.0;
    let ounce_usd = val_to_f64(&cur["ons"]["p"]);

    if usd_tmn <= 0.0 && gold_750_tmn <= 0.0 && coin_emami_tmn <= 0.0 {
        return Err("داده‌های معتبری از TGJU دریافت نشد.".to_string());
    }

    Ok(TgjuData {
        usd_tmn,
        eur_tmn,
        aed_tmn,
        gold_750_tmn,
        coin_emami_tmn,
        ounce_usd,
    })
}

fn build_snapshot(
    source: &str,
    usdt_tmn: f64,
    paxg_tmn: f64,
    xaut_tmn: f64,
    paxg_usd: f64,
    xaut_usd: f64,
) -> LivePriceSnapshot {
    let ref_oz_tmn = if paxg_tmn > 0.0 {
        paxg_tmn
    } else if xaut_tmn > 0.0 {
        xaut_tmn
    } else {
        0.0
    };
    let est_750 = if ref_oz_tmn > 0.0 {
        (ref_oz_tmn / TROY_OUNCE_GRAMS) * (750.0 / 999.9)
    } else {
        0.0
    };
    let est_coin = est_750 * EMAMI_COIN_750_GRAMS;

    let final_paxg_usd = if paxg_usd > 0.0 {
        paxg_usd
    } else if usdt_tmn > 0.0 && paxg_tmn > 0.0 {
        paxg_tmn / usdt_tmn
    } else {
        0.0
    };
    let final_xaut_usd = if xaut_usd > 0.0 {
        xaut_usd
    } else if usdt_tmn > 0.0 && xaut_tmn > 0.0 {
        xaut_tmn / usdt_tmn
    } else {
        0.0
    };

    LivePriceSnapshot {
        source: source.to_string(),
        usdt_tmn: format!("{}", usdt_tmn.round() as i64),
        paxg_tmn: format!("{}", paxg_tmn.round() as i64),
        xaut_tmn: format!("{}", xaut_tmn.round() as i64),
        paxg_usd: format!("{:.2}", final_paxg_usd),
        xaut_usd: format!("{:.2}", final_xaut_usd),
        estimated_gold_750_tmn: format!("{}", est_750.round() as i64),
        estimated_coin_emami_tmn: format!("{}", est_coin.round() as i64),
        market_usd_tmn: "0".to_string(),
        market_eur_tmn: "0".to_string(),
        market_aed_tmn: "0".to_string(),
        market_gold_750_tmn: "0".to_string(),
        market_coin_emami_tmn: "0".to_string(),
        market_ounce_usd: "0".to_string(),
        market_source: String::new(),
        fetched_at: Local::now().format("%H:%M:%S").to_string(),
    }
}

async fn fetch_nobitex(client: &Client) -> Result<LivePriceSnapshot, String> {
    let resp = client
        .get("https://apiv2.nobitex.ir/v3/orderbook/all")
        .send()
        .await
        .map_err(|e| format!("خطای اتصال به نوبیتکس: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("نوبیتکس پاسخ HTTP {} برگرداند", resp.status()));
    }
    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("خطای پردازش JSON نوبیتکس: {e}"))?;

    // Nobitex IRT markets are denominated in Rial -> divide by 10 for Toman
    let usdt_tmn = val_to_f64(&json["USDTIRT"]["lastTradePrice"]) / 10.0;
    let paxg_tmn = val_to_f64(&json["PAXGIRT"]["lastTradePrice"]) / 10.0;
    let xaut_tmn = val_to_f64(&json["XAUTIRT"]["lastTradePrice"]) / 10.0;
    let paxg_usd = val_to_f64(&json["PAXGUSDT"]["lastTradePrice"]);
    let xaut_usd = val_to_f64(&json["XAUTUSDT"]["lastTradePrice"]);

    if usdt_tmn <= 0.0 && paxg_tmn <= 0.0 && xaut_tmn <= 0.0 {
        return Err("داده‌های معتبری از نوبیتکس دریافت نشد.".to_string());
    }

    Ok(build_snapshot(
        "نوبیتکس (Nobitex)",
        usdt_tmn,
        paxg_tmn,
        xaut_tmn,
        paxg_usd,
        xaut_usd,
    ))
}

async fn fetch_wallex(client: &Client) -> Result<LivePriceSnapshot, String> {
    let resp = client
        .get("https://api.wallex.ir/v1/markets")
        .send()
        .await
        .map_err(|e| format!("خطای اتصال به والکس: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("والکس پاسخ HTTP {} برگرداند", resp.status()));
    }
    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("خطای پردازش JSON والکس: {e}"))?;

    let syms = &json["result"]["symbols"];
    let usdt_tmn = val_to_f64(&syms["USDTTMN"]["stats"]["lastPrice"]);
    let paxg_tmn = val_to_f64(&syms["PAXGTMN"]["stats"]["lastPrice"]);
    let xaut_tmn = val_to_f64(&syms["XAUTTMN"]["stats"]["lastPrice"]);
    let paxg_usd = val_to_f64(&syms["PAXGUSDT"]["stats"]["lastPrice"]);
    let xaut_usd = val_to_f64(&syms["XAUTUSDT"]["stats"]["lastPrice"]);

    if usdt_tmn <= 0.0 && paxg_tmn <= 0.0 && xaut_tmn <= 0.0 {
        return Err("داده‌های معتبری از والکس دریافت نشد.".to_string());
    }

    Ok(build_snapshot(
        "والکس (Wallex)",
        usdt_tmn,
        paxg_tmn,
        xaut_tmn,
        paxg_usd,
        xaut_usd,
    ))
}

pub async fn fetch_live_rates(source_pref: Option<String>) -> Result<LivePriceSnapshot, String> {
    let client = Client::builder()
        .timeout(Duration::from_secs(12))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) ZarrinAccounting/1.0")
        .build()
        .map_err(|e| format!("خطای ساخت کلاینت HTTP: {e}"))?;

    let crypto_res = match source_pref.as_deref().unwrap_or("auto") {
        "nobitex" => fetch_nobitex(&client).await,
        "wallex" => fetch_wallex(&client).await,
        _ => match fetch_nobitex(&client).await {
            Ok(snap) => Ok(snap),
            Err(nobitex_err) => fetch_wallex(&client)
                .await
                .map_err(|wallex_err| format!("{nobitex_err} | {wallex_err}")),
        },
    };

    let market_res = fetch_tgju(&client).await;

    match (crypto_res, market_res) {
        (Ok(mut snap), Ok(tg)) => {
            snap.market_usd_tmn = format!("{}", tg.usd_tmn.round() as i64);
            snap.market_eur_tmn = format!("{}", tg.eur_tmn.round() as i64);
            snap.market_aed_tmn = format!("{}", tg.aed_tmn.round() as i64);
            snap.market_gold_750_tmn = format!("{}", tg.gold_750_tmn.round() as i64);
            snap.market_coin_emami_tmn = format!("{}", tg.coin_emami_tmn.round() as i64);
            snap.market_ounce_usd = format!("{:.2}", tg.ounce_usd);
            snap.market_source = "بازار (TGJU)".to_string();
            snap.source = format!("{} + TGJU", snap.source);
            Ok(snap)
        }
        (Ok(snap), Err(_)) => Ok(snap),
        (Err(_), Ok(tg)) => Ok(LivePriceSnapshot {
            source: "بازار (TGJU)".to_string(),
            usdt_tmn: "0".to_string(),
            paxg_tmn: "0".to_string(),
            xaut_tmn: "0".to_string(),
            paxg_usd: "0".to_string(),
            xaut_usd: "0".to_string(),
            estimated_gold_750_tmn: format!("{}", tg.gold_750_tmn.round() as i64),
            estimated_coin_emami_tmn: format!("{}", tg.coin_emami_tmn.round() as i64),
            market_usd_tmn: format!("{}", tg.usd_tmn.round() as i64),
            market_eur_tmn: format!("{}", tg.eur_tmn.round() as i64),
            market_aed_tmn: format!("{}", tg.aed_tmn.round() as i64),
            market_gold_750_tmn: format!("{}", tg.gold_750_tmn.round() as i64),
            market_coin_emami_tmn: format!("{}", tg.coin_emami_tmn.round() as i64),
            market_ounce_usd: format!("{:.2}", tg.ounce_usd),
            market_source: "بازار (TGJU)".to_string(),
            fetched_at: Local::now().format("%H:%M:%S").to_string(),
        }),
        (Err(e1), Err(e2)) => Err(format!("{e1} | {e2}")),
    }
}
