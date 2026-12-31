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

fn first_num(obj: &Value, keys: &[&str]) -> f64 {
    for k in keys {
        let v = &obj[*k];
        let n = val_to_f64(v);
        if n > 0.0 {
            return n;
        }
        if v.is_object() {
            let nested = val_to_f64(&v["p"]);
            if nested > 0.0 {
                return nested;
            }
            let last = val_to_f64(&v["last"]);
            if last > 0.0 {
                return last;
            }
            let price = val_to_f64(&v["price"]);
            if price > 0.0 {
                return price;
            }
        }
    }
    0.0
}

async fn fetch_custom_json(
    client: &Client,
    url: &str,
    provider_name: Option<&str>,
) -> Result<LivePriceSnapshot, String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("آدرس API سفارشی در تنظیمات وارد نشده است.".to_string());
    }
    let resp = client
        .get(trimmed)
        .send()
        .await
        .map_err(|e| format!("خطای اتصال به API سفارشی: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("API سفارشی پاسخ HTTP {} برگرداند", resp.status()));
    }
    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("خطای پردازش JSON سفارشی: {e}"))?;

    let root = if json["current"].is_object() {
        &json["current"]
    } else if json["data"].is_object() {
        &json["data"]
    } else {
        &json
    };

    let usdt_tmn = first_num(root, &["usdt_tmn", "usdt", "USDT", "USDTIRT"]);
    let paxg_tmn = first_num(root, &["paxg_tmn", "paxg", "PAXG", "PAXGIRT"]);
    let xaut_tmn = first_num(root, &["xaut_tmn", "xaut", "XAUT", "XAUTIRT"]);
    let paxg_usd = first_num(root, &["paxg_usd", "PAXGUSDT"]);
    let xaut_usd = first_num(root, &["xaut_usd", "XAUTUSDT"]);

    let market_usd = first_num(root, &["usd_tmn", "usd", "USD", "price_dollar_rl"]);
    let market_eur = first_num(root, &["eur_tmn", "eur", "EUR", "price_eur"]);
    let market_aed = first_num(root, &["aed_tmn", "aed", "AED", "price_aed"]);
    let market_gold_750 = first_num(root, &["gold_750_tmn", "gold_750", "geram18"]);
    let market_coin = first_num(root, &["coin_emami_tmn", "coin_emami", "sekee"]);
    let market_oz = first_num(root, &["ounce_usd", "ons", "global_ounce_usd"]);

    if usdt_tmn <= 0.0
        && paxg_tmn <= 0.0
        && xaut_tmn <= 0.0
        && market_usd <= 0.0
        && market_gold_750 <= 0.0
        && market_coin <= 0.0
    {
        return Err("هیچ فیلد قیمت معتبری در پاسخ JSON سفارشی پیدا نشد.".to_string());
    }

    let label = match provider_name.map(|s| s.trim()).filter(|s| !s.is_empty()) {
        Some(n) => format!("{n}"),
        None => format!("API سفارشی ({})", trimmed),
    };
    let mut snap = build_snapshot(&label, usdt_tmn, paxg_tmn, xaut_tmn, paxg_usd, xaut_usd);
    snap.market_usd_tmn = format!("{}", market_usd.round() as i64);
    snap.market_eur_tmn = format!("{}", market_eur.round() as i64);
    snap.market_aed_tmn = format!("{}", market_aed.round() as i64);
    snap.market_gold_750_tmn = format!("{}", market_gold_750.round() as i64);
    snap.market_coin_emami_tmn = format!("{}", market_coin.round() as i64);
    snap.market_ounce_usd = if market_oz > 0.0 {
        format!("{:.2}", market_oz)
    } else {
        "0".to_string()
    };
    snap.market_source = if market_usd > 0.0 || market_gold_750 > 0.0 || market_coin > 0.0 {
        label.clone()
    } else {
        String::new()
    };
    Ok(snap)
}

pub async fn fetch_live_rates(
    source_pref: Option<String>,
    custom_url: Option<String>,
    include_market: Option<bool>,
    market_source_pref: Option<String>,
    market_custom_url: Option<String>,
    custom_name: Option<String>,
    market_custom_name: Option<String>,
) -> Result<LivePriceSnapshot, String> {
    let client = Client::builder()
        .timeout(Duration::from_secs(12))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) ZarrinAccounting/1.0")
        .build()
        .map_err(|e| format!("خطای ساخت کلاینت HTTP: {e}"))?;

    let pref = source_pref.as_deref().unwrap_or("auto");
    let fetch_market = include_market.unwrap_or(true);
    let m_pref = market_source_pref.as_deref().unwrap_or(if fetch_market { "tgju" } else { "none" });

    let crypto_res = match pref {
        "custom" => {
            fetch_custom_json(
                &client,
                custom_url.as_deref().unwrap_or(""),
                custom_name.as_deref(),
            )
            .await
        }
        "nobitex" => fetch_nobitex(&client).await,
        "wallex" => fetch_wallex(&client).await,
        _ => match fetch_nobitex(&client).await {
            Ok(snap) => Ok(snap),
            Err(nobitex_err) => fetch_wallex(&client)
                .await
                .map_err(|wallex_err| format!("{nobitex_err} | {wallex_err}")),
        },
    };

    if !fetch_market || m_pref == "none" {
        return crypto_res;
    }

    let market_res = if m_pref == "custom" {
        match fetch_custom_json(
            &client,
            market_custom_url.as_deref().unwrap_or(""),
            market_custom_name.as_deref(),
        )
        .await
        {
            Ok(s) => Ok((
                TgjuData {
                    usd_tmn: s.market_usd_tmn.parse().unwrap_or(0.0),
                    eur_tmn: s.market_eur_tmn.parse().unwrap_or(0.0),
                    aed_tmn: s.market_aed_tmn.parse().unwrap_or(0.0),
                    gold_750_tmn: s.market_gold_750_tmn.parse().unwrap_or(0.0),
                    coin_emami_tmn: s.market_coin_emami_tmn.parse().unwrap_or(0.0),
                    ounce_usd: s.market_ounce_usd.parse().unwrap_or(0.0),
                },
                s.source,
            )),
            Err(e) => Err(e),
        }
    } else {
        fetch_tgju(&client)
            .await
            .map(|tg| (tg, "شبکه طلا و ارز (TGJU)".to_string()))
    };

    match (crypto_res, market_res) {
        (Ok(mut snap), Ok((tg, m_label))) => {
            snap.market_usd_tmn = format!("{}", tg.usd_tmn.round() as i64);
            snap.market_eur_tmn = format!("{}", tg.eur_tmn.round() as i64);
            snap.market_aed_tmn = format!("{}", tg.aed_tmn.round() as i64);
            snap.market_gold_750_tmn = format!("{}", tg.gold_750_tmn.round() as i64);
            snap.market_coin_emami_tmn = format!("{}", tg.coin_emami_tmn.round() as i64);
            snap.market_ounce_usd = format!("{:.2}", tg.ounce_usd);
            snap.market_source = m_label;
            Ok(snap)
        }
        (Ok(snap), Err(_)) => Ok(snap),
        (Err(_), Ok((tg, m_label))) => Ok(LivePriceSnapshot {
            source: "ناموفق".to_string(),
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
            market_source: m_label,
            fetched_at: Local::now().format("%H:%M:%S").to_string(),
        }),
        (Err(e1), Err(e2)) => Err(format!("{e1} | {e2}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_snapshot_estimates_and_rounding() {
        let snap = build_snapshot("تست", 300_000.0, 1_050_000_000.0, 1_055_000_000.0, 0.0, 0.0);
        assert_eq!(snap.usdt_tmn, "300000");
        assert_eq!(snap.paxg_tmn, "1050000000");
        assert_eq!(snap.paxg_usd, "3500.00");
        let est750: i64 = snap.estimated_gold_750_tmn.parse().unwrap();
        // (1,050,000,000 / 31.1034768) * (750 / 999.9) = 25,321,245
        assert_eq!(est750, 25_321_245, "unexpected est750: {est750}");
    }
}
