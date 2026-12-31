import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Gem,
  DollarSign,
  BookOpen,
  Users,
  Layers,
  Settings,
  Plus,
  Trash2,
  Printer,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Calculator,
  ArrowUpDown,
} from 'lucide-react';
import { api } from './api';
import type {
  Account,
  ActiveTab,
  AppStateData,
  BusinessSettings,
  Contact,
  CustomApiProvider,
  FxTrade,
  GoldMovement,
  Invoice,
  InvoiceItem,
  JournalEntry,
  JournalLine,
  MarketRates,
  TrialBalanceRow,
} from './types';
import {
  calculateGoldLine,
  convertTo750,
  exportToCsv,
  fmtMoney,
  fmtWeight,
  gram750ToMazeneh,
  gramToMesghal,
  mazenehToGram750,
  todayJalali,
  toNum,
} from './utils';
import { InvoicePrintModal } from './components/InvoicePrintModal';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'داشبورد', icon: LayoutDashboard },
  { id: 'invoices', label: 'فاکتور و خروجی استاندارد', icon: FileSpreadsheet },
  { id: 'gold', label: 'طلا، عیار و کاردکس', icon: Gem },
  { id: 'fx', label: 'دلار و تسعیر ارز', icon: DollarSign },
  { id: 'journal', label: 'اسناد حسابداری و تراز', icon: BookOpen },
  { id: 'contacts', label: 'اشخاص و طرف‌های حساب', icon: Users },
  { id: 'accounts', label: 'کدینگ حساب‌ها', icon: Layers },
  { id: 'settings', label: 'تنظیمات و پشتیبان', icon: Settings },
];

const CATEGORY_LABELS: Record<string, string> = {
  asset: 'دارایی',
  liability: 'بدهی',
  equity: 'سرمایه',
  revenue: 'درآمد',
  expense: 'هزینه',
};

const CONTACT_KIND_LABELS: Record<string, string> = {
  customer: 'مشتری',
  vendor: 'تأمین‌کننده',
  goldsmith: 'طلاساز / بنکدار',
  exchanger: 'صراف',
};

const FONT_OPTIONS: { value: string; label: string }[] = [
  { value: 'Estedad', label: 'استعداد (Estedad) — پیش‌فرض، متن‌باز (SIL OFL 1.1)' },
  { value: 'Shabnam', label: 'شبنم (Shabnam) — متن‌باز (SIL OFL 1.1)' },
  { value: 'Sahel', label: 'ساحل (Sahel) — متن‌باز (SIL OFL 1.1)' },
  { value: 'Samim', label: 'صمیم (Samim) — متن‌باز (SIL OFL 1.1)' },
  { value: 'Tahoma', label: 'تاهوما (Tahoma) — فونت سیستمی ویندوز' },
];

const THEME_OPTIONS: {
  id: string;
  name: string;
  desc: string;
  sidebar: string;
  accent: string;
  bg: string;
}[] = [
  {
    id: 'gold-classic',
    name: 'زرین کلاسیک',
    desc: 'سرمه‌ای زغالی با درخشش طلایی',
    sidebar: '#0f172a',
    accent: '#f59e0b',
    bg: '#f8fafc',
  },
  {
    id: 'emerald-bank',
    name: 'زمرد بانکی',
    desc: 'سبز یشمی تیره، حس مالی و مدرن',
    sidebar: '#062820',
    accent: '#10b981',
    bg: '#f2f8f5',
  },
  {
    id: 'royal-navy',
    name: 'سرمه‌ای سلطنتی',
    desc: 'آبی لاجوردی و فیروزه‌ای سازمانی',
    sidebar: '#0c1f3d',
    accent: '#38bdf8',
    bg: '#f3f6fb',
  },
  {
    id: 'obsidian-dark',
    name: 'تاریک حرفه‌ای (Dark)',
    desc: 'چشم‌نواز برای کار طولانی در شب',
    sidebar: '#060a14',
    accent: '#f59e0b',
    bg: '#0b1120',
  },
];

const SOURCE_LABELS: Record<string, string> = {
  auto: 'خودکار (نوبیتکس ← والکس)',
  nobitex: 'نوبیتکس (Nobitex)',
  wallex: 'والکس (Wallex)',
  custom: 'API سفارشی (JSON)',
};

const MARKET_SOURCE_LABELS: Record<string, string> = {
  tgju: 'شبکه طلا و ارز (TGJU)',
  custom: 'API سفارشی (JSON)',
  none: 'غیرفعال (ثبت دستی)',
};

const GOLD_TYPE_LABELS: Record<string, string> = {
  melted: 'آب‌شده',
  crafted: 'ساخته',
  coin: 'سکه',
  scrap: 'متفرقه / کهنه',
};

export default function App() {
  const [tab, setTab] = useState<ActiveTab>('dashboard');
  const [state, setState] = useState<AppStateData | null>(null);
  const [trialBalance, setTrialBalance] = useState<TrialBalanceRow[]>([]);
  const [dbPath, setDbPath] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [printInvoice, setPrintInvoice] = useState<Invoice | null>(null);

  // Market rates editor
  const [ratesDraft, setRatesDraft] = useState<MarketRates>({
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
    updated_at: '',
  });
  const [liveSourcePref, setLiveSourcePref] = useState<string>('auto');
  const [applyDerivedGold, setApplyDerivedGold] = useState(true);
  const [fetchingLive, setFetchingLive] = useState(false);
  const [ledgerContact, setLedgerContact] = useState<Contact | null>(null);
  const [newCryptoName, setNewCryptoName] = useState('');
  const [newCryptoUrl, setNewCryptoUrl] = useState('');
  const [newMarketName, setNewMarketName] = useState('');
  const [newMarketUrl, setNewMarketUrl] = useState('');

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<BusinessSettings | null>(null);

  // Gold calculator & movement form
  const [goldForm, setGoldForm] = useState<GoldMovement>({
    date_jalali: todayJalali(),
    movement_type: 'in',
    item_type: 'melted',
    title: '',
    contact_name: '',
    gross_weight: '',
    purity: '750',
    weight_750: '0',
    rate_per_gram_750: '',
    total_irr: '0',
    notes: '',
  });
  const [calcWeight, setCalcWeight] = useState('10');
  const [calcPurity, setCalcPurity] = useState('750');
  const [calcMakingPct, setCalcMakingPct] = useState('12');
  const [calcProfitPct, setCalcProfitPct] = useState('7');
  const [calcVatPct, setCalcVatPct] = useState('10');
  const [calcMazeneh, setCalcMazeneh] = useState('');

  // FX trade form
  const [fxForm, setFxForm] = useState<FxTrade>({
    date_jalali: todayJalali(),
    trade_type: 'buy',
    currency: 'USD',
    amount_fx: '',
    rate_irr: '',
    total_irr: '0',
    contact_name: '',
    notes: '',
  });

  // Contact form
  const [contactForm, setContactForm] = useState<Contact>({
    name: '',
    kind: 'customer',
    phone: '',
    national_id: '',
    address: '',
    balance_irr: '0',
    balance_usd: '0',
    balance_gold_750: '0',
    notes: '',
  });

  // Account form
  const [accountForm, setAccountForm] = useState<Account>({
    code: '',
    name: '',
    category: 'asset',
    currency: 'IRR',
    description: '',
    is_system: false,
  });

  // Journal entry form
  const [journalSubTab, setJournalSubTab] = useState<'entries' | 'trial'>('entries');
  const [journalForm, setJournalForm] = useState<JournalEntry>({
    entry_no: '',
    date_jalali: todayJalali(),
    description: '',
    reference_type: 'manual',
    total_debit: '0',
    total_credit: '0',
    lines: [
      { account_code: '1101', account_name: 'صندوق ریالی', description: '', debit: '', credit: '', currency: 'IRR', fx_amount: '0', gold_weight_750: '0' },
      { account_code: '4101', account_name: 'فروش طلا و جواهر', description: '', debit: '', credit: '', currency: 'IRR', fx_amount: '0', gold_weight_750: '0' },
    ],
  });

  // Invoice builder form
  const [invType, setInvType] = useState<'sale' | 'purchase'>('sale');
  const [invCategory, setInvCategory] = useState<'gold' | 'general' | 'fx'>('gold');
  const [invNo, setInvNo] = useState('');
  const [invDate, setInvDate] = useState(todayJalali());
  const [invContactId, setInvContactId] = useState<string>('');
  const [invContactName, setInvContactName] = useState('');
  const [invContactPhone, setInvContactPhone] = useState('');
  const [invContactNationalId, setInvContactNationalId] = useState('');
  const [invContactAddress, setInvContactAddress] = useState('');
  const [invSettlement, setInvSettlement] = useState<'irr' | 'usd' | 'gold' | 'mixed' | 'credit'>('irr');
  const [invPaidIrr, setInvPaidIrr] = useState('');
  const [invPaidUsd, setInvPaidUsd] = useState('');
  const [invPaidGold, setInvPaidGold] = useState('');
  const [invNotes, setInvNotes] = useState('');

  const [itemTitle, setItemTitle] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemWeight, setItemWeight] = useState('');
  const [itemPurity, setItemPurity] = useState('750');
  const [itemUnitPrice, setItemUnitPrice] = useState('');
  const [itemMakingPct, setItemMakingPct] = useState('10');
  const [itemMakingFixed, setItemMakingFixed] = useState('0');
  const [itemProfitPct, setItemProfitPct] = useState('7');
  const [itemTaxPct, setItemTaxPct] = useState('10');
  const [itemDiscount, setItemDiscount] = useState('0');
  const [draftItems, setDraftItems] = useState<InvoiceItem[]>([]);

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  };

  const reload = async () => {
    try {
      const [data, tb, path] = await Promise.all([
        api.getAllState(),
        api.getTrialBalance(),
        api.getDbPath(),
      ]);
      setState(data);
      setTrialBalance(tb);
      setDbPath(path);
      setRatesDraft(data.rates);
      setSettingsDraft(data.settings);
      if (data.settings.price_source) {
        setLiveSourcePref(data.settings.price_source);
      }
      setItemProfitPct(data.settings.default_gold_profit_percent || '7');
      setItemTaxPct(data.settings.default_gold_vat_percent || '10');
      setCalcProfitPct(data.settings.default_gold_profit_percent || '7');
      setCalcVatPct(data.settings.default_gold_vat_percent || '10');
      setGoldForm((f) => ({
        ...f,
        rate_per_gram_750: f.rate_per_gram_750 || data.rates.gold_750_gram,
      }));
      setFxForm((f) => ({
        ...f,
        rate_irr: f.rate_irr || data.rates.usd_rate,
      }));
      setInvNo(`INV-${1001 + data.invoices.length}`);
      setJournalForm((j) => ({
        ...j,
        entry_no: `DOC-${101 + data.journal_entries.length}`,
      }));
    } catch (err) {
      showToast('err', `خطا در بارگذاری داده‌ها: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload();
  }, []);

  // Apply chosen Persian font, size, and theme globally
  useEffect(() => {
    const chosen = settingsDraft?.font_family || state?.settings.font_family || 'Estedad';
    const sizeNum = Math.min(22, Math.max(13, toNum(settingsDraft?.font_size_px || state?.settings.font_size_px || '16') || 16));
    const themeId = settingsDraft?.theme_id || state?.settings.theme_id || 'gold-classic';
    document.documentElement.style.setProperty(
      '--app-font',
      `"${chosen}", 'Estedad', 'Shabnam', 'Tahoma', sans-serif`
    );
    document.documentElement.style.setProperty('--app-font-size', `${sizeNum}px`);
    document.documentElement.setAttribute('data-theme', themeId);
  }, [settingsDraft?.font_family, settingsDraft?.font_size_px, settingsDraft?.theme_id, state?.settings.font_family, state?.settings.font_size_px, state?.settings.theme_id]);

  // Computed KPIs
  const kpis = useMemo(() => {
    if (!state) {
      return {
        goldStock750: 0,
        usdStock: 0,
        usdAvgBuyRate: 0,
        usdRevaluationPL: 0,
        totalSalesIrr: 0,
        totalPurchasesIrr: 0,
        receivablesIrr: 0,
        payablesIrr: 0,
        netGoldValueIrr: 0,
        netUsdValueIrr: 0,
      };
    }
    const goldStock750 = state.gold_movements.reduce(
      (sum, m) => sum + (m.movement_type === 'in' ? toNum(m.weight_750) : -toNum(m.weight_750)),
      0
    );

    let usdBought = 0;
    let usdBoughtIrr = 0;
    let usdSold = 0;
    for (const t of state.fx_trades) {
      if (t.currency === 'USD') {
        const amt = toNum(t.amount_fx);
        const irr = toNum(t.total_irr);
        if (t.trade_type === 'buy') {
          usdBought += amt;
          usdBoughtIrr += irr;
        } else {
          usdSold += amt;
        }
      }
    }
    const usdStock = usdBought - usdSold;
    const usdAvgBuyRate = usdBought > 0 ? usdBoughtIrr / usdBought : toNum(state.rates.usd_rate);
    const currentUsdRate = toNum(state.rates.usd_rate);
    const usdRevaluationPL = usdStock * (currentUsdRate - usdAvgBuyRate);

    const totalSalesIrr = state.invoices
      .filter((i) => i.invoice_type === 'sale')
      .reduce((s, i) => s + toNum(i.grand_total), 0);
    const totalPurchasesIrr = state.invoices
      .filter((i) => i.invoice_type === 'purchase')
      .reduce((s, i) => s + toNum(i.grand_total), 0);

    const receivablesIrr = state.contacts
      .filter((c) => toNum(c.balance_irr) > 0)
      .reduce((s, c) => s + toNum(c.balance_irr), 0);
    const payablesIrr = state.contacts
      .filter((c) => toNum(c.balance_irr) < 0)
      .reduce((s, c) => s + Math.abs(toNum(c.balance_irr)), 0);

    return {
      goldStock750,
      usdStock,
      usdAvgBuyRate,
      usdRevaluationPL,
      totalSalesIrr,
      totalPurchasesIrr,
      receivablesIrr,
      payablesIrr,
      netGoldValueIrr: goldStock750 * toNum(state.rates.gold_750_gram),
      netUsdValueIrr: usdStock * currentUsdRate,
    };
  }, [state]);

  const unit = state?.settings.currency_label || 'تومان';

  const handleSaveRates = async () => {
    const updated: MarketRates = {
      ...ratesDraft,
      live_source: ratesDraft.live_source || 'دستی',
      updated_at: todayJalali(),
    };
    try {
      await api.saveRates(updated);
      showToast('ok', 'نرخ‌های روز با موفقیت ذخیره شد.');
      await reload();
    } catch (e) {
      showToast('err', String(e));
    }
  };

  const customProviders = useMemo<CustomApiProvider[]>(() => {
    try {
      const raw = settingsDraft?.custom_api_providers_json || state?.settings.custom_api_providers_json || '[]';
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [settingsDraft?.custom_api_providers_json, state?.settings.custom_api_providers_json]);

  const savedCryptoProviders = useMemo(
    () => customProviders.filter((p) => p.kind === 'crypto'),
    [customProviders]
  );
  const savedMarketProviders = useMemo(
    () => customProviders.filter((p) => p.kind === 'market'),
    [customProviders]
  );

  const handleAddCustomProvider = async (kind: 'crypto' | 'market') => {
    if (!settingsDraft) return;
    const name = (kind === 'crypto' ? newCryptoName : newMarketName).trim();
    const url = (kind === 'crypto' ? newCryptoUrl : newMarketUrl).trim();
    if (!name || !url) {
      showToast('err', 'نام ارائه‌دهنده و آدرس API را هر دو وارد کنید.');
      return;
    }
    const newItem: CustomApiProvider = {
      id: `${Date.now()}`,
      name,
      url,
      kind,
    };
    const nextList = [...customProviders, newItem];
    const nextSettings: BusinessSettings = {
      ...settingsDraft,
      custom_api_providers_json: JSON.stringify(nextList),
      ...(kind === 'crypto'
        ? { price_source: `custom:${newItem.id}`, custom_api_url: url }
        : {
            market_price_source: `custom:${newItem.id}`,
            market_custom_api_url: url,
            market_price_enabled: true,
          }),
    };
    try {
      await api.saveSettings(nextSettings);
      setSettingsDraft(nextSettings);
      if (kind === 'crypto') {
        setLiveSourcePref(`custom:${newItem.id}`);
        setNewCryptoName('');
        setNewCryptoUrl('');
      } else {
        setNewMarketName('');
        setNewMarketUrl('');
      }
      showToast('ok', `ارائه‌دهنده «${name}» ذخیره و انتخاب شد.`);
      await reload();
    } catch (err) {
      showToast('err', String(err));
    }
  };

  const handleDeleteCustomProvider = async (id: string) => {
    if (!settingsDraft) return;
    const nextList = customProviders.filter((p) => p.id !== id);
    const nextSettings: BusinessSettings = {
      ...settingsDraft,
      custom_api_providers_json: JSON.stringify(nextList),
      price_source:
        settingsDraft.price_source === `custom:${id}` ? 'auto' : settingsDraft.price_source,
      market_price_source:
        settingsDraft.market_price_source === `custom:${id}`
          ? 'tgju'
          : settingsDraft.market_price_source,
    };
    try {
      await api.saveSettings(nextSettings);
      setSettingsDraft(nextSettings);
      if (liveSourcePref === `custom:${id}`) setLiveSourcePref('auto');
      showToast('ok', 'ارائه‌دهنده سفارشی حذف شد.');
      await reload();
    } catch (err) {
      showToast('err', String(err));
    }
  };

  const handleFetchLiveRates = async () => {
    setFetchingLive(true);
    try {
      let src = liveSourcePref;
      let customUrl = settingsDraft?.custom_api_url || state?.settings.custom_api_url || '';
      let customName = '';
      if (src.startsWith('custom:')) {
        const pid = src.slice(7);
        const found = savedCryptoProviders.find((p) => p.id === pid);
        src = 'custom';
        if (found) {
          customUrl = found.url;
          customName = found.name;
        }
      }

      let marketSrc = settingsDraft?.market_price_source || state?.settings.market_price_source || 'tgju';
      let marketCustomUrl = settingsDraft?.market_custom_api_url || state?.settings.market_custom_api_url || '';
      let marketCustomName = '';
      if (marketSrc.startsWith('custom:')) {
        const pid = marketSrc.slice(7);
        const found = savedMarketProviders.find((p) => p.id === pid);
        marketSrc = 'custom';
        if (found) {
          marketCustomUrl = found.url;
          marketCustomName = found.name;
        }
      }

      const includeMarket = marketSrc !== 'none';
      const snap = await api.fetchLiveRates(
        src,
        customUrl,
        includeMarket,
        marketSrc,
        marketCustomUrl,
        customName,
        marketCustomName
      );
      const mult = state?.settings.currency_label === 'ریال' ? 10 : 1;
      const scale = (v: string) => {
        const n = toNum(v);
        return n > 0 ? String(Math.round(n * mult)) : '0';
      };
      const usdtVal = scale(snap.usdt_tmn);
      const paxgVal = scale(snap.paxg_tmn);
      const xautVal = scale(snap.xaut_tmn);
      const marketUsd = scale(snap.market_usd_tmn || '0');
      const marketEur = scale(snap.market_eur_tmn || '0');
      const marketAed = scale(snap.market_aed_tmn || '0');
      const marketGold750 = scale(snap.market_gold_750_tmn || '0');
      const marketCoin = scale(snap.market_coin_emami_tmn || '0');
      const estGold750 = scale(snap.estimated_gold_750_tmn);
      const estCoin = scale(snap.estimated_coin_emami_tmn);
      const ozUsd =
        toNum(snap.market_ounce_usd) > 0
          ? snap.market_ounce_usd!
          : toNum(snap.paxg_usd) > 0
            ? snap.paxg_usd
            : snap.xaut_usd;

      const updated: MarketRates = {
        ...ratesDraft,
        usdt_rate: toNum(usdtVal) > 0 ? usdtVal : ratesDraft.usdt_rate,
        paxg_rate: toNum(paxgVal) > 0 ? paxgVal : ratesDraft.paxg_rate,
        xaut_rate: toNum(xautVal) > 0 ? xautVal : ratesDraft.xaut_rate,
        paxg_usd: toNum(snap.paxg_usd) > 0 ? snap.paxg_usd : ratesDraft.paxg_usd,
        xaut_usd: toNum(snap.xaut_usd) > 0 ? snap.xaut_usd : ratesDraft.xaut_usd,
        usd_rate:
          toNum(marketUsd) > 0
            ? marketUsd
            : toNum(usdtVal) > 0
              ? usdtVal
              : ratesDraft.usd_rate,
        eur_rate: toNum(marketEur) > 0 ? marketEur : ratesDraft.eur_rate,
        aed_rate: toNum(marketAed) > 0 ? marketAed : ratesDraft.aed_rate,
        global_ounce_usd: toNum(ozUsd) > 0 ? ozUsd : ratesDraft.global_ounce_usd,
        gold_750_gram:
          toNum(marketGold750) > 0
            ? marketGold750
            : applyDerivedGold && toNum(estGold750) > 0
              ? estGold750
              : ratesDraft.gold_750_gram,
        coin_emami:
          toNum(marketCoin) > 0
            ? marketCoin
            : applyDerivedGold && toNum(estCoin) > 0
              ? estCoin
              : ratesDraft.coin_emami,
        live_source: snap.source !== 'ناموفق' ? snap.source : ratesDraft.live_source,
        market_source: snap.market_source || ratesDraft.market_source || 'دستی',
        updated_at: `${todayJalali()} ${snap.fetched_at}`,
      };
      setRatesDraft(updated);
      await api.saveRates(updated);
      showToast(
        'ok',
        `نرخ‌ها به‌روز شدند — ارز دیجیتال: ${snap.source}${snap.market_source ? ` | بازار: ${snap.market_source}` : ''}`
      );
      await reload();
    } catch (e) {
      showToast('err', `خطا در دریافت نرخ زنده: ${String(e)}`);
    } finally {
      setFetchingLive(false);
    }
  };

  const handleAddGoldMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goldForm.title.trim() || toNum(goldForm.gross_weight) <= 0) {
      showToast('err', 'شرح و وزن طلا را وارد کنید.');
      return;
    }
    try {
      await api.addGoldMovement(goldForm);
      showToast('ok', 'گردش وزنی طلا ثبت شد.');
      setGoldForm({
        ...goldForm,
        title: '',
        gross_weight: '',
        notes: '',
      });
      await reload();
    } catch (err) {
      showToast('err', String(err));
    }
  };

  const handleAddFxTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (toNum(fxForm.amount_fx) <= 0 || toNum(fxForm.rate_irr) <= 0) {
      showToast('err', 'مبلغ ارز و نرخ را وارد کنید.');
      return;
    }
    try {
      await api.addFxTrade(fxForm);
      showToast('ok', 'معامله ارزی ثبت شد.');
      setFxForm({ ...fxForm, amount_fx: '', contact_name: '', notes: '' });
      await reload();
    } catch (err) {
      showToast('err', String(err));
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim()) {
      showToast('err', 'نام طرف حساب الزامی است.');
      return;
    }
    try {
      await api.upsertContact(contactForm);
      showToast('ok', 'اطلاعات طرف حساب ذخیره شد.');
      setContactForm({
        name: '',
        kind: 'customer',
        phone: '',
        national_id: '',
        address: '',
        balance_irr: '0',
        balance_usd: '0',
        balance_gold_750: '0',
        notes: '',
      });
      await reload();
    } catch (err) {
      showToast('err', String(err));
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountForm.code.trim() || !accountForm.name.trim()) {
      showToast('err', 'کد و نام حساب الزامی است.');
      return;
    }
    try {
      await api.upsertAccount(accountForm);
      showToast('ok', 'حساب جدید به کدینگ اضافه شد.');
      setAccountForm({
        code: '',
        name: '',
        category: 'asset',
        currency: 'IRR',
        description: '',
        is_system: false,
      });
      await reload();
    } catch (err) {
      showToast('err', String(err));
    }
  };

  const handleAddJournalEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalD = journalForm.lines.reduce((s, l) => s + toNum(l.debit), 0);
    const totalC = journalForm.lines.reduce((s, l) => s + toNum(l.credit), 0);
    if (totalD <= 0 || Math.abs(totalD - totalC) > 0.01) {
      showToast('err', `سند تراز نیست! بدهکار (${fmtMoney(totalD)}) ≠ بستانکار (${fmtMoney(totalC)})`);
      return;
    }
    try {
      await api.addJournalEntry({
        ...journalForm,
        total_debit: String(totalD),
        total_credit: String(totalC),
      });
      showToast('ok', 'سند حسابداری با موفقیت ثبت شد.');
      setJournalForm({
        entry_no: `DOC-${102 + (state?.journal_entries.length ?? 0)}`,
        date_jalali: todayJalali(),
        description: '',
        reference_type: 'manual',
        total_debit: '0',
        total_credit: '0',
        lines: [
          { account_code: '1101', account_name: 'صندوق ریالی', description: '', debit: '', credit: '', currency: 'IRR', fx_amount: '0', gold_weight_750: '0' },
          { account_code: '4101', account_name: 'فروش طلا و جواهر', description: '', debit: '', credit: '', currency: 'IRR', fx_amount: '0', gold_weight_750: '0' },
        ],
      });
      await reload();
    } catch (err) {
      showToast('err', String(err));
    }
  };

  const handleAddInvoiceItem = () => {
    if (!itemTitle.trim()) {
      showToast('err', 'شرح ردیف فاکتور را وارد کنید.');
      return;
    }
    if (invCategory === 'gold') {
      const calc = calculateGoldLine({
        weightGram: toNum(itemWeight),
        purity: toNum(itemPurity) || 750,
        ratePerGram750: toNum(state?.rates.gold_750_gram),
        makingFeePercent: toNum(itemMakingPct),
        makingFeeFixed: toNum(itemMakingFixed),
        profitPercent: toNum(itemProfitPct),
        taxPercent: toNum(itemTaxPct),
        discount: toNum(itemDiscount),
      });
      const newItem: InvoiceItem = {
        title: itemTitle,
        item_kind: 'gold',
        quantity: itemQty || '1',
        weight_gram: itemWeight || '0',
        purity: itemPurity || '750',
        weight_750: String(calc.weight750),
        unit_price: state?.rates.gold_750_gram || '0',
        making_fee_percent: itemMakingPct || '0',
        making_fee_amount: String(calc.makingFee),
        profit_percent: itemProfitPct || '0',
        profit_amount: String(calc.profit),
        tax_percent: itemTaxPct || '0',
        tax_amount: String(calc.tax),
        discount: itemDiscount || '0',
        total_price: String(calc.total),
      };
      setDraftItems((prev) => [...prev, newItem]);
    } else {
      const qty = toNum(itemQty) || 1;
      const price = toNum(itemUnitPrice);
      const base = qty * price;
      const disc = toNum(itemDiscount);
      const tax = ((base - disc) * toNum(itemTaxPct)) / 100;
      const total = Math.max(0, base - disc + tax);
      const newItem: InvoiceItem = {
        title: itemTitle,
        item_kind: invCategory,
        quantity: String(qty),
        weight_gram: '0',
        purity: '0',
        weight_750: '0',
        unit_price: String(price),
        making_fee_percent: '0',
        making_fee_amount: '0',
        profit_percent: '0',
        profit_amount: '0',
        tax_percent: itemTaxPct || '0',
        tax_amount: String(Math.round(tax)),
        discount: String(disc),
        total_price: String(Math.round(total)),
      };
      setDraftItems((prev) => [...prev, newItem]);
    }
    setItemTitle('');
    setItemWeight('');
    setItemUnitPrice('');
    setItemDiscount('0');
  };

  const draftTotals = useMemo(() => {
    const taxTotal = draftItems.reduce((s, it) => s + toNum(it.tax_amount), 0);
    const discTotal = draftItems.reduce((s, it) => s + toNum(it.discount), 0);
    const grandTotal = draftItems.reduce((s, it) => s + toNum(it.total_price), 0);
    const subtotal = grandTotal - taxTotal + discTotal;
    return { subtotal, discTotal, taxTotal, grandTotal };
  }, [draftItems]);

  const handleSaveInvoice = async () => {
    if (draftItems.length === 0) {
      showToast('err', 'حداقل یک ردیف به فاکتور اضافه کنید.');
      return;
    }
    const inv: Invoice = {
      invoice_no: invNo || `INV-${Date.now()}`,
      invoice_type: invType,
      category: invCategory,
      date_jalali: invDate,
      contact_id: invContactId ? Number(invContactId) : null,
      contact_name: invContactName || 'مشتری حضوری',
      contact_phone: invContactPhone,
      contact_national_id: invContactNationalId,
      contact_address: invContactAddress,
      settlement_mode: invSettlement,
      usd_rate_at_issue: state?.rates.usd_rate || '0',
      gold_rate_at_issue: state?.rates.gold_750_gram || '0',
      subtotal: String(Math.round(draftTotals.subtotal)),
      discount_total: String(Math.round(draftTotals.discTotal)),
      tax_total: String(Math.round(draftTotals.taxTotal)),
      grand_total: String(Math.round(draftTotals.grandTotal)),
      paid_irr: invPaidIrr || (invSettlement === 'irr' ? String(Math.round(draftTotals.grandTotal)) : '0'),
      paid_usd: invPaidUsd || '0',
      paid_gold_750: invPaidGold || '0',
      notes: invNotes,
      items: draftItems,
    };
    try {
      await api.addInvoice(inv);
      showToast('ok', `فاکتور ${inv.invoice_no} ثبت شد و آماده چاپ است.`);
      setDraftItems([]);
      setInvPaidIrr('');
      setInvPaidUsd('');
      setInvPaidGold('');
      setInvNotes('');
      setPrintInvoice(inv);
      await reload();
    } catch (err) {
      showToast('err', String(err));
    }
  };

  const handleSelectContactForInvoice = (idStr: string) => {
    setInvContactId(idStr);
    const c = state?.contacts.find((x) => String(x.id) === idStr);
    if (c) {
      setInvContactName(c.name);
      setInvContactPhone(c.phone);
      setInvContactNationalId(c.national_id);
      setInvContactAddress(c.address);
    }
  };

  const goldCalcPreview = useMemo(() => {
    return calculateGoldLine({
      weightGram: toNum(calcWeight),
      purity: toNum(calcPurity) || 750,
      ratePerGram750: toNum(ratesDraft.gold_750_gram),
      makingFeePercent: toNum(calcMakingPct),
      makingFeeFixed: 0,
      profitPercent: toNum(calcProfitPct),
      taxPercent: toNum(calcVatPct),
      discount: 0,
    });
  }, [calcWeight, calcPurity, calcMakingPct, calcProfitPct, calcVatPct, ratesDraft.gold_750_gram]);

  if (loading || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-amber-400">
        <div className="text-center space-y-3">
          <Gem className="w-12 h-12 mx-auto animate-pulse" />
          <div className="text-lg font-bold">در حال بارگذاری حسابداری زرین...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-floral-subtle text-slate-900">
      {/* Sidebar */}
      <aside className="no-print w-64 bg-sidebar-floral text-slate-100 flex flex-col shrink-0 border-l shadow-xl">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/20">
            <Gem className="w-6 h-6 text-slate-950" />
          </div>
          <div>
            <div className="font-extrabold text-base text-white leading-tight">حسابداری زرین</div>
            <div className="text-[11px] text-amber-400">طلا • دلار • فاکتور استاندارد</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'theme-nav-active font-bold shadow-md'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div className="flex items-center justify-between">
            <span>موتور داده:</span>
            <span className="text-emerald-400 font-semibold">
              {api.isDesktop() ? 'Rust + SQLite' : 'پیش‌نمایش وب'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>تاریخ امروز:</span>
            <span className="tabular-nums text-slate-200">{todayJalali()}</span>
          </div>
          <div className="pt-2 mt-1 border-t border-slate-800/80 text-[10px] text-slate-400 leading-relaxed">
            توسعه‌دهنده: <span className="text-amber-300 font-semibold">سید احمد حسینی‌پور</span>
            <div>نسخه رایگان</div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Live Rates Bar */}
        <header className="no-print theme-header backdrop-blur-md border-b px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
              <Gem className="w-3.5 h-3.5 text-amber-600" />
              <span className="text-slate-600">گرم ۷۵۰:</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {fmtMoney(state.rates.gold_750_gram)} {unit}
              </span>
            </div>
            <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg">
              <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-slate-600">تتر/دلار:</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {fmtMoney(toNum(state.rates.usdt_rate) > 0 ? state.rates.usdt_rate : state.rates.usd_rate)} {unit}
              </span>
            </div>
            {toNum(state.rates.paxg_rate) > 0 && (
              <div className="flex items-center gap-1.5 bg-yellow-50 border border-yellow-300/80 px-2.5 py-1.5 rounded-lg">
                <span className="text-slate-600">PAXG:</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {fmtMoney(state.rates.paxg_rate)} {unit}
                </span>
              </div>
            )}
            {toNum(state.rates.xaut_rate) > 0 && (
              <div className="flex items-center gap-1.5 bg-teal-50 border border-teal-200 px-2.5 py-1.5 rounded-lg">
                <span className="text-slate-600">XAUT:</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {fmtMoney(state.rates.xaut_rate)} {unit}
                </span>
              </div>
            )}
            <div className="hidden lg:flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
              <span className="text-slate-600">مظنه مثقال:</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {fmtMoney(gram750ToMazeneh(toNum(state.rates.gold_750_gram)))} {unit}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleFetchLiveRates}
              disabled={fetchingLive}
              className="flex items-center gap-1.5 text-xs bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 font-bold px-3 py-1.5 rounded-lg transition shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fetchingLive ? 'animate-spin' : ''}`} />
              {fetchingLive ? 'در حال دریافت...' : 'نرخ زنده (نوبیتکس/والکس)'}
            </button>
            <button
              onClick={reload}
              className="flex items-center gap-1.5 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              بازخوانی
            </button>
          </div>
        </header>

        {/* Toast */}
        {toast && (
          <div
            className={`no-print fixed bottom-5 left-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold text-white ${
              toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'
            }`}
          >
            {toast.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            {toast.text}
          </div>
        )}

        {/* Active View */}
        <main className="no-print flex-1 p-6 overflow-y-auto space-y-6 relative">
          {/* ================= DASHBOARD ================= */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-extrabold text-slate-900">{state.settings.business_name}</h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    خلاصه وضعیت مالی، موجودی طلا و ارز و دسترسی سریع به فاکتور استاندارد
                  </p>
                </div>
                <button
                  onClick={() => setTab('invoices')}
                  className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-4 py-2.5 rounded-xl shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  صدور فاکتور جدید
                </button>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span>موجودی طلا (معادل ۷۵۰)</span>
                    <Gem className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums text-slate-900">
                    {fmtWeight(kpis.goldStock750)} <span className="text-xs font-medium text-slate-500">گرم</span>
                  </div>
                  <div className="text-xs text-amber-700 mt-1 tabular-nums">
                    معادل {fmtWeight(gramToMesghal(kpis.goldStock750))} مثقال • ارزش: {fmtMoney(kpis.netGoldValueIrr)} {unit}
                  </div>
                </div>

                <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span>موجودی دلاری (USD)</span>
                    <DollarSign className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums text-slate-900">
                    {fmtMoney(kpis.usdStock, 2)} <span className="text-xs font-medium text-slate-500">USD</span>
                  </div>
                  <div
                    className={`text-xs mt-1 tabular-nums font-medium ${
                      kpis.usdRevaluationPL >= 0 ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    سود/زیان تسعیر: {fmtMoney(kpis.usdRevaluationPL)} {unit}
                  </div>
                </div>

                <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span>کل فروش ثبت‌شده</span>
                    <FileSpreadsheet className="w-4 h-4 text-blue-500" />
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums text-slate-900">
                    {fmtMoney(kpis.totalSalesIrr)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    کل خرید: {fmtMoney(kpis.totalPurchasesIrr)} {unit}
                  </div>
                </div>

                <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span>مطالبات و بدهی اشخاص</span>
                    <Users className="w-4 h-4 text-indigo-500" />
                  </div>
                  <div className="text-sm font-bold text-emerald-700 tabular-nums">
                    طلب: {fmtMoney(kpis.receivablesIrr)} {unit}
                  </div>
                  <div className="text-sm font-bold text-red-600 mt-1 tabular-nums">
                    بدهی: {fmtMoney(kpis.payablesIrr)} {unit}
                  </div>
                </div>
              </div>

              {/* Quick Market Rates Editor */}
              <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900">بروزرسانی نرخ‌های روز بازار و قیمت زنده صرافی</h3>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-1">
                      <span>آخرین بروزرسانی: <span className="tabular-nums font-semibold text-slate-700">{state.rates.updated_at}</span></span>
                      <span className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
                        کارگزاری ارز دیجیتال: {state.rates.live_source || 'دستی'}
                      </span>
                      <span className="bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded-full font-semibold">
                        بازار طلا و ارز ایران: {state.rates.market_source || 'دستی'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={liveSourcePref}
                      onChange={(e) => setLiveSourcePref(e.target.value)}
                      className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="auto">{SOURCE_LABELS.auto}</option>
                      <option value="nobitex">{SOURCE_LABELS.nobitex}</option>
                      <option value="wallex">{SOURCE_LABELS.wallex}</option>
                      {savedCryptoProviders.map((p) => (
                        <option key={p.id} value={`custom:${p.id}`}>
                          سفارشی: {p.name}
                        </option>
                      ))}
                      {!savedCryptoProviders.length && (
                        <option value="custom">{SOURCE_LABELS.custom}</option>
                      )}
                    </select>
                    <button
                      onClick={handleFetchLiveRates}
                      disabled={fetchingLive}
                      className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 text-xs font-bold px-3.5 py-2 rounded-xl transition shadow-sm"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${fetchingLive ? 'animate-spin' : ''}`} />
                      {fetchingLive ? 'در حال دریافت...' : 'دریافت نرخ زنده'}
                    </button>
                  </div>
                </div>

                {/* Live Crypto Gold Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-amber-50/50 border border-amber-200/70 rounded-xl p-3">
                  <div className="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-slate-200/80">
                    <div>
                      <div className="text-[11px] text-slate-500">تتر (USDT)</div>
                      <div className="font-bold text-sm tabular-nums text-emerald-700">
                        {toNum(ratesDraft.usdt_rate) > 0 ? `${fmtMoney(ratesDraft.usdt_rate)} ${unit}` : 'ثبت نشده'}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">معادل دلار</span>
                  </div>
                  <div className="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-slate-200/80">
                    <div>
                      <div className="text-[11px] text-slate-500">پکس‌گلد (PAXG)</div>
                      <div className="font-bold text-sm tabular-nums text-amber-800">
                        {toNum(ratesDraft.paxg_rate) > 0 ? `${fmtMoney(ratesDraft.paxg_rate)} ${unit}` : 'ثبت نشده'}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">
                      {toNum(ratesDraft.paxg_usd) > 0 ? `$${ratesDraft.paxg_usd}` : '۱ اونس'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-slate-200/80">
                    <div>
                      <div className="text-[11px] text-slate-500">تترگلد (XAUT)</div>
                      <div className="font-bold text-sm tabular-nums text-teal-800">
                        {toNum(ratesDraft.xaut_rate) > 0 ? `${fmtMoney(ratesDraft.xaut_rate)} ${unit}` : 'ثبت نشده'}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono bg-teal-100 text-teal-900 px-2 py-0.5 rounded-full">
                      {toNum(ratesDraft.xaut_usd) > 0 ? `$${ratesDraft.xaut_usd}` : '۱ اونس'}
                    </span>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyDerivedGold}
                    onChange={(e) => setApplyDerivedGold(e.target.checked)}
                    className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                  />
                  محاسبه خودکار نرخ طلا ۱۸ عیار و سکه امامی (ذاتی/بدون حباب) از روی قیمت اونس پکس‌گلد / تترگلد هنگام دریافت زنده
                </label>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[
                    { key: 'gold_750_gram', label: 'طلا ۱۸ عیار (گرم)' },
                    { key: 'usd_rate', label: 'دلار (USD)' },
                    { key: 'eur_rate', label: 'یورو (EUR)' },
                    { key: 'aed_rate', label: 'درهم (AED)' },
                    { key: 'coin_emami', label: 'سکه امامی' },
                    { key: 'global_ounce_usd', label: 'اونس جهانی ($)' },
                  ].map((field) => (
                    <div key={field.key}>
                      <label className="block text-[11px] text-slate-500 mb-1">{field.label}</label>
                      <input
                        type="text"
                        value={ratesDraft[field.key as keyof MarketRates]}
                        onChange={(e) =>
                          setRatesDraft({ ...ratesDraft, [field.key]: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={handleSaveRates}
                    className="bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold px-4 py-2 rounded-xl transition"
                  >
                    ذخیره نرخ‌های دستی
                  </button>
                </div>
              </div>

              {/* Recent Invoices */}
              <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                <h3 className="font-bold text-slate-900 mb-3">آخرین فاکتورهای صادرشده</h3>
                {state.invoices.length === 0 ? (
                  <p className="text-sm text-slate-400 py-4 text-center">
                    هنوز فاکتوری ثبت نشده است. از منوی فاکتور می‌توانید اولین فاکتور رسمی خود را صادر کنید.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-xs text-slate-500 border-b border-slate-200">
                          <th className="py-2 text-right">شماره</th>
                          <th className="py-2 text-right">نوع</th>
                          <th className="py-2 text-right">طرف حساب</th>
                          <th className="py-2 text-right">تاریخ</th>
                          <th className="py-2 text-right">مبلغ کل ({unit})</th>
                          <th className="py-2 text-center">عملیات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {state.invoices.slice(0, 6).map((inv) => (
                          <tr key={inv.id} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="py-2.5 font-semibold tabular-nums">{inv.invoice_no}</td>
                            <td className="py-2.5 text-xs">
                              {inv.invoice_type === 'sale' ? 'فروش' : 'خرید'} /{' '}
                              {inv.category === 'gold' ? 'طلا' : inv.category === 'fx' ? 'ارز' : 'عمومی'}
                            </td>
                            <td className="py-2.5">{inv.contact_name}</td>
                            <td className="py-2.5 tabular-nums text-slate-600">{inv.date_jalali}</td>
                            <td className="py-2.5 font-bold tabular-nums">{fmtMoney(inv.grand_total)}</td>
                            <td className="py-2.5 text-center">
                              <button
                                onClick={() => setPrintInvoice(inv)}
                                className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 hover:bg-amber-200 px-2.5 py-1 rounded-lg font-medium"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                چاپ
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= INVOICES ================= */}
          {tab === 'invoices' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold">صدور فاکتور استاندارد (طلا، ارز، کالا)</h2>
                  <p className="text-xs text-slate-500">
                    محاسبه دقیق اجرت، سود، مالیات بر ارزش افزوده (روی اجرت + سود)، چاپ A4/A5 و فیش پرینتر 80mm
                  </p>
                </div>
                <button
                  onClick={() =>
                    exportToCsv(
                      `invoices-${todayJalali().replace(/\//g, '-')}`,
                      ['شماره', 'نوع', 'دسته', 'تاریخ', 'طرف حساب', 'مالیات', 'جمع کل'],
                      state.invoices.map((i) => [
                        i.invoice_no,
                        i.invoice_type === 'sale' ? 'فروش' : 'خرید',
                        i.category,
                        i.date_jalali,
                        i.contact_name,
                        i.tax_total,
                        i.grand_total,
                      ])
                    )
                  }
                  className="flex items-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl font-semibold"
                >
                  <Download className="w-4 h-4" />
                  خروجی Excel (CSV)
                </button>
              </div>

              {/* Invoice Builder Card */}
              <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">شماره فاکتور</label>
                    <input
                      value={invNo}
                      onChange={(e) => setInvNo(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">تاریخ شمسی</label>
                    <input
                      value={invDate}
                      onChange={(e) => setInvDate(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">نوع فاکتور</label>
                    <select
                      value={invType}
                      onChange={(e) => setInvType(e.target.value as 'sale' | 'purchase')}
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                    >
                      <option value="sale">فروش</option>
                      <option value="purchase">خرید</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">دسته</label>
                    <select
                      value={invCategory}
                      onChange={(e) => {
                        setInvCategory(e.target.value as 'gold' | 'general' | 'fx');
                        setDraftItems([]);
                      }}
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                    >
                      <option value="gold">طلا و جواهر (وزنی)</option>
                      <option value="general">کالا و خدمات عمومی</option>
                      <option value="fx">ارز و دلار</option>
                    </select>
                  </div>
                </div>

                {/* Contact Info */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">انتخاب از اشخاص</label>
                    <select
                      value={invContactId}
                      onChange={(e) => handleSelectContactForInvoice(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                    >
                      <option value="">-- مشتری جدید / حضوری --</option>
                      {state.contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">نام خریدار / فروشنده</label>
                    <input
                      value={invContactName}
                      onChange={(e) => setInvContactName(e.target.value)}
                      placeholder="نام کامل..."
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">شماره تماس</label>
                    <input
                      value={invContactPhone}
                      onChange={(e) => setInvContactPhone(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">نحوه تسویه</label>
                    <select
                      value={invSettlement}
                      onChange={(e) =>
                        setInvSettlement(
                          e.target.value as 'irr' | 'usd' | 'gold' | 'mixed' | 'credit'
                        )
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                    >
                      <option value="irr">نقدی ({unit})</option>
                      <option value="usd">دلاری (USD)</option>
                      <option value="gold">وزنی طلا (گرم ۷۵۰)</option>
                      <option value="mixed">ترکیبی</option>
                      <option value="credit">نسیه / دفتری</option>
                    </select>
                  </div>
                </div>

                {/* Add Item Row */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-700">افزودن ردیف به فاکتور</div>
                  <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
                    <div className="col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">شرح کالا / قطعه</label>
                      <input
                        value={itemTitle}
                        onChange={(e) => setItemTitle(e.target.value)}
                        placeholder={invCategory === 'gold' ? 'مثلاً دستبند کارتیه ۱۸ عیار' : 'شرح...'}
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                      />
                    </div>
                    {invCategory === 'gold' ? (
                      <>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">وزن (گرم)</label>
                          <input
                            value={itemWeight}
                            onChange={(e) => setItemWeight(e.target.value)}
                            placeholder="12.45"
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">عیار</label>
                          <input
                            value={itemPurity}
                            onChange={(e) => setItemPurity(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">اجرت (%)</label>
                          <input
                            value={itemMakingPct}
                            onChange={(e) => setItemMakingPct(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">سود (%) / مالیات (%)</label>
                          <div className="flex gap-1">
                            <input
                              value={itemProfitPct}
                              onChange={(e) => setItemProfitPct(e.target.value)}
                              className="w-1/2 border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white tabular-nums"
                              title="سود فروشنده %"
                            />
                            <input
                              value={itemTaxPct}
                              onChange={(e) => setItemTaxPct(e.target.value)}
                              className="w-1/2 border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white tabular-nums"
                              title="مالیات %"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">تعداد / مقدار</label>
                          <input
                            value={itemQty}
                            onChange={(e) => setItemQty(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">فی واحد ({unit})</label>
                          <input
                            value={itemUnitPrice}
                            onChange={(e) => setItemUnitPrice(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">تخفیف</label>
                          <input
                            value={itemDiscount}
                            onChange={(e) => setItemDiscount(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">مالیات (%)</label>
                          <input
                            value={itemTaxPct}
                            onChange={(e) => setItemTaxPct(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white tabular-nums"
                          />
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddInvoiceItem}
                      className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      افزودن ردیف
                    </button>
                  </div>
                </div>

                {/* Draft items table */}
                {draftItems.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-100 text-slate-600">
                        <tr>
                          <th className="p-2 text-right">شرح</th>
                          {invCategory === 'gold' && (
                            <>
                              <th className="p-2">وزن / عیار</th>
                              <th className="p-2">معادل ۷۵۰</th>
                              <th className="p-2">اجرت + سود</th>
                            </>
                          )}
                          <th className="p-2">مالیات</th>
                          <th className="p-2">مبلغ کل</th>
                          <th className="p-2 w-10">حذف</th>
                        </tr>
                      </thead>
                      <tbody>
                        {draftItems.map((it, idx) => (
                          <tr key={idx} className="border-t border-slate-200">
                            <td className="p-2 font-semibold">{it.title}</td>
                            {invCategory === 'gold' && (
                              <>
                                <td className="p-2 text-center tabular-nums">
                                  {fmtWeight(it.weight_gram)} / {it.purity}
                                </td>
                                <td className="p-2 text-center tabular-nums font-bold">
                                  {fmtWeight(it.weight_750)}
                                </td>
                                <td className="p-2 text-center tabular-nums">
                                  {fmtMoney(toNum(it.making_fee_amount) + toNum(it.profit_amount))}
                                </td>
                              </>
                            )}
                            <td className="p-2 text-center tabular-nums">{fmtMoney(it.tax_amount)}</td>
                            <td className="p-2 text-center tabular-nums font-bold">
                              {fmtMoney(it.total_price)}
                            </td>
                            <td className="p-2 text-center">
                              <button
                                onClick={() =>
                                  setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="text-red-500 hover:text-red-700"
                              >
                                <Trash2 className="w-4 h-4 mx-auto" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Settlement inputs & submit */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-200 items-end">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">پرداختی {unit}</label>
                    <input
                      value={invPaidIrr}
                      onChange={(e) => setInvPaidIrr(e.target.value)}
                      placeholder={String(Math.round(draftTotals.grandTotal))}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">پرداختی دلار (USD)</label>
                    <input
                      value={invPaidUsd}
                      onChange={(e) => setInvPaidUsd(e.target.value)}
                      placeholder="0"
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">تسویه طلا (گرم ۷۵۰)</label>
                    <input
                      value={invPaidGold}
                      onChange={(e) => setInvPaidGold(e.target.value)}
                      placeholder="0"
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div className="text-left">
                    <div className="text-xs text-slate-500 mb-1">
                      جمع نهایی:{' '}
                      <span className="font-extrabold text-lg text-slate-900 tabular-nums">
                        {fmtMoney(draftTotals.grandTotal)}
                      </span>{' '}
                      {unit}
                    </div>
                    <button
                      onClick={handleSaveInvoice}
                      className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold py-2 rounded-xl transition shadow-sm"
                    >
                      ثبت و چاپ فاکتور استاندارد
                    </button>
                  </div>
                </div>
              </div>

              {/* Invoice List */}
              <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                <h3 className="font-bold mb-3">آرشیو فاکتورها ({state.invoices.length})</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs text-slate-500 border-b border-slate-200">
                        <th className="py-2 text-right">شماره</th>
                        <th className="py-2 text-right">نوع</th>
                        <th className="py-2 text-right">طرف حساب</th>
                        <th className="py-2 text-right">تاریخ</th>
                        <th className="py-2 text-right">مالیات</th>
                        <th className="py-2 text-right">مبلغ کل ({unit})</th>
                        <th className="py-2 text-center">عملیات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.invoices.map((inv) => (
                        <tr key={inv.id} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="py-2.5 font-semibold tabular-nums">{inv.invoice_no}</td>
                          <td className="py-2.5 text-xs">
                            {inv.invoice_type === 'sale' ? 'فروش' : 'خرید'} •{' '}
                            {inv.category === 'gold' ? 'طلا' : inv.category === 'fx' ? 'ارز' : 'عمومی'}
                          </td>
                          <td className="py-2.5">{inv.contact_name}</td>
                          <td className="py-2.5 tabular-nums">{inv.date_jalali}</td>
                          <td className="py-2.5 tabular-nums text-slate-500">{fmtMoney(inv.tax_total)}</td>
                          <td className="py-2.5 font-bold tabular-nums">{fmtMoney(inv.grand_total)}</td>
                          <td className="py-2.5 text-center space-x-2 space-x-reverse">
                            <button
                              onClick={() => setPrintInvoice(inv)}
                              className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 hover:bg-amber-200 px-2.5 py-1 rounded-lg font-medium"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              چاپ / PDF
                            </button>
                            <button
                              onClick={async () => {
                                if (inv.id) {
                                  await api.deleteInvoice(inv.id);
                                  await reload();
                                }
                              }}
                              className="text-red-500 hover:text-red-700 align-middle"
                              title="حذف"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= GOLD MODULE ================= */}
          {tab === 'gold' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-extrabold">مدیریت تخصصی طلا، عیار و کاردکس وزنی</h2>
                <p className="text-xs text-slate-500">
                  تبدیل دقیق گرم ↔ مثقال ↔ مظنه ↔ عیار ۷۵۰، محاسبه قیمت آنلاین طلا و ثبت کاردکس ورود و خروج
                </p>
              </div>

              {/* Calculator */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-3">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <Calculator className="w-4 h-4 text-amber-500" />
                    ماشین‌حساب استاندارد طلا
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">وزن (گرم)</label>
                      <input
                        value={calcWeight}
                        onChange={(e) => setCalcWeight(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">عیار (مثلاً 750، 900، 995)</label>
                      <input
                        value={calcPurity}
                        onChange={(e) => setCalcPurity(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">اجرت (%)</label>
                      <input
                        value={calcMakingPct}
                        onChange={(e) => setCalcMakingPct(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">سود فروشنده (%)</label>
                      <input
                        value={calcProfitPct}
                        onChange={(e) => setCalcProfitPct(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">مالیات (%)</label>
                      <input
                        value={calcVatPct}
                        onChange={(e) => setCalcVatPct(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">تبدیل مظنه به گرم ۷۵۰</label>
                      <input
                        value={calcMazeneh}
                        onChange={(e) => setCalcMazeneh(e.target.value)}
                        placeholder="مثلاً 27940000"
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  {toNum(calcMazeneh) > 0 && (
                    <div className="text-xs bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-amber-900">
                      مظنه {fmtMoney(calcMazeneh)} ≈ هر گرم ۱۸ عیار (۷۵۰):{' '}
                      <span className="font-bold tabular-nums">
                        {fmtMoney(mazenehToGram750(toNum(calcMazeneh)))} {unit}
                      </span>
                    </div>
                  )}
                </div>

                <div className="bg-slate-950 text-white rounded-2xl p-5 shadow-sm flex flex-col justify-between">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-400">وزن معادل ۷۵۰:</span>
                      <span className="font-bold text-amber-400 tabular-nums">
                        {fmtWeight(goldCalcPreview.weight750)} گرم ({fmtWeight(gramToMesghal(goldCalcPreview.weight750))} مثقال)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">ارزش طلای خام:</span>
                      <span className="tabular-nums">{fmtMoney(goldCalcPreview.base)} {unit}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">اجرت ساخت:</span>
                      <span className="tabular-nums">{fmtMoney(goldCalcPreview.makingFee)} {unit}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">سود فروشنده:</span>
                      <span className="tabular-nums">{fmtMoney(goldCalcPreview.profit)} {unit}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">مالیات (فقط روی اجرت + سود):</span>
                      <span className="tabular-nums">{fmtMoney(goldCalcPreview.tax)} {unit}</span>
                    </div>
                  </div>
                  <div className="pt-4 mt-4 border-t border-slate-800 flex justify-between items-center">
                    <span className="text-sm text-slate-300">قیمت نهایی مشتری:</span>
                    <span className="text-2xl font-extrabold text-amber-400 tabular-nums">
                      {fmtMoney(goldCalcPreview.total)} <span className="text-xs">{unit}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Add Gold Movement */}
              <form
                onSubmit={handleAddGoldMovement}
                className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-3"
              >
                <div className="font-bold text-sm">ثبت گردش کاردکس وزنی طلا</div>
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">تاریخ</label>
                    <input
                      value={goldForm.date_jalali}
                      onChange={(e) => setGoldForm({ ...goldForm, date_jalali: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">ورود / خروج</label>
                    <select
                      value={goldForm.movement_type}
                      onChange={(e) => setGoldForm({ ...goldForm, movement_type: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                    >
                      <option value="in">ورود به خزانه</option>
                      <option value="out">خروج از خزانه</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">نوع طلا</label>
                    <select
                      value={goldForm.item_type}
                      onChange={(e) => setGoldForm({ ...goldForm, item_type: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                    >
                      <option value="melted">آب‌شده</option>
                      <option value="crafted">ساخته</option>
                      <option value="coin">سکه</option>
                      <option value="scrap">متفرقه</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] text-slate-500 mb-1">شرح</label>
                    <input
                      value={goldForm.title}
                      onChange={(e) => setGoldForm({ ...goldForm, title: e.target.value })}
                      placeholder="مثلاً خرید شمش آب‌شده کد ۱۲۳"
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">وزن ناخالص (گرم)</label>
                    <input
                      value={goldForm.gross_weight}
                      onChange={(e) => setGoldForm({ ...goldForm, gross_weight: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">عیار (انگ)</label>
                    <input
                      value={goldForm.purity}
                      onChange={(e) => setGoldForm({ ...goldForm, purity: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">وزن معادل ۷۵۰</label>
                    <input
                      readOnly
                      value={convertTo750(toNum(goldForm.gross_weight), toNum(goldForm.purity))}
                      className="w-full border border-slate-200 bg-slate-50 rounded-lg px-2.5 py-1.5 text-sm tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">نرخ گرم ۷۵۰</label>
                    <input
                      value={goldForm.rate_per_gram_750}
                      onChange={(e) => setGoldForm({ ...goldForm, rate_per_gram_750: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] text-slate-500 mb-1">طرف حساب</label>
                    <input
                      value={goldForm.contact_name}
                      onChange={(e) => setGoldForm({ ...goldForm, contact_name: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold py-2 rounded-lg text-sm"
                    >
                      ثبت گردش
                    </button>
                  </div>
                </div>
              </form>

              {/* Gold Ledger */}
              <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-bold">کاردکس وزنی طلا (موجودی فعلی: {fmtWeight(kpis.goldStock750)} گرم ۷۵۰)</h3>
                  <button
                    onClick={() =>
                      exportToCsv(
                        'gold-kardex',
                        ['تاریخ', 'نوع', 'دسته', 'شرح', 'وزن ناخالص', 'عیار', 'وزن ۷۵۰', 'ارزش'],
                        state.gold_movements.map((m) => [
                          m.date_jalali,
                          m.movement_type === 'in' ? 'ورود' : 'خروج',
                          GOLD_TYPE_LABELS[m.item_type] || m.item_type,
                          m.title,
                          m.gross_weight,
                          m.purity,
                          m.weight_750,
                          m.total_irr,
                        ])
                      )
                    }
                    className="flex items-center gap-1 text-xs bg-emerald-600 text-white px-3 py-1.5 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Excel
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs text-slate-500 border-b border-slate-200">
                        <th className="py-2 text-right">تاریخ</th>
                        <th className="py-2 text-right">عملیات</th>
                        <th className="py-2 text-right">دسته</th>
                        <th className="py-2 text-right">شرح</th>
                        <th className="py-2 text-center">ناخالص / عیار</th>
                        <th className="py-2 text-center">وزن ۷۵۰</th>
                        <th className="py-2 text-center">ارزش ({unit})</th>
                        <th className="py-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.gold_movements.map((m) => (
                        <tr key={m.id} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="py-2 tabular-nums">{m.date_jalali}</td>
                          <td className="py-2">
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                                m.movement_type === 'in'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-red-100 text-red-700'
                              }`}
                            >
                              {m.movement_type === 'in' ? 'ورود' : 'خروج'}
                            </span>
                          </td>
                          <td className="py-2 text-xs">{GOLD_TYPE_LABELS[m.item_type] || m.item_type}</td>
                          <td className="py-2">{m.title}</td>
                          <td className="py-2 text-center tabular-nums">
                            {fmtWeight(m.gross_weight)} / {m.purity}
                          </td>
                          <td className="py-2 text-center tabular-nums font-bold">
                            {fmtWeight(m.weight_750)}
                          </td>
                          <td className="py-2 text-center tabular-nums">{fmtMoney(m.total_irr)}</td>
                          <td className="py-2 text-center">
                            <button
                              onClick={async () => {
                                if (m.id) {
                                  await api.deleteGoldMovement(m.id);
                                  await reload();
                                }
                              }}
                              className="text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= FX / USD MODULE ================= */}
          {tab === 'fx' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-extrabold">مدیریت ارز، دلار و سود و زیان تسعیر</h2>
                <p className="text-xs text-slate-500">
                  ثبت خرید و فروش دلار، یورو و درهم و محاسبه خودکار میانگین نرخ خرید و سود/زیان تسعیر ارز
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                  <div className="text-xs text-slate-500">موجودی خالص دلار</div>
                  <div className="text-2xl font-extrabold tabular-nums mt-1">
                    {fmtMoney(kpis.usdStock, 2)} USD
                  </div>
                </div>
                <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                  <div className="text-xs text-slate-500">میانگین نرخ خرید دلار</div>
                  <div className="text-2xl font-extrabold tabular-nums mt-1">
                    {fmtMoney(kpis.usdAvgBuyRate)} <span className="text-xs text-slate-500">{unit}</span>
                  </div>
                </div>
                <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                  <div className="text-xs text-slate-500">سود / زیان تسعیر فعلی</div>
                  <div
                    className={`text-2xl font-extrabold tabular-nums mt-1 ${
                      kpis.usdRevaluationPL >= 0 ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    {fmtMoney(kpis.usdRevaluationPL)} <span className="text-xs">{unit}</span>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleAddFxTrade}
                className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm grid grid-cols-2 md:grid-cols-6 gap-3 items-end"
              >
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">تاریخ</label>
                  <input
                    value={fxForm.date_jalali}
                    onChange={(e) => setFxForm({ ...fxForm, date_jalali: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">نوع معامله</label>
                  <select
                    value={fxForm.trade_type}
                    onChange={(e) => setFxForm({ ...fxForm, trade_type: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                  >
                    <option value="buy">خرید ارز</option>
                    <option value="sell">فروش ارز</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">ارز</label>
                  <select
                    value={fxForm.currency}
                    onChange={(e) => setFxForm({ ...fxForm, currency: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                  >
                    <option value="USD">دلار (USD)</option>
                    <option value="EUR">یورو (EUR)</option>
                    <option value="AED">درهم (AED)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">مبلغ ارزی</label>
                  <input
                    value={fxForm.amount_fx}
                    onChange={(e) => setFxForm({ ...fxForm, amount_fx: e.target.value })}
                    placeholder="1000"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">نرخ ({unit})</label>
                  <input
                    value={fxForm.rate_irr}
                    onChange={(e) => setFxForm({ ...fxForm, rate_irr: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-lg text-sm"
                >
                  ثبت معامله
                </button>
              </form>

              <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                <h3 className="font-bold mb-3">دفتر معاملات ارزی</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs text-slate-500 border-b border-slate-200">
                        <th className="py-2 text-right">تاریخ</th>
                        <th className="py-2 text-right">نوع</th>
                        <th className="py-2 text-right">ارز</th>
                        <th className="py-2 text-center">مبلغ ارزی</th>
                        <th className="py-2 text-center">نرخ</th>
                        <th className="py-2 text-center">معادل {unit}</th>
                        <th className="py-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.fx_trades.map((t) => (
                        <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="py-2 tabular-nums">{t.date_jalali}</td>
                          <td className="py-2">
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                                t.trade_type === 'buy'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-blue-100 text-blue-700'
                              }`}
                            >
                              {t.trade_type === 'buy' ? 'خرید' : 'فروش'}
                            </span>
                          </td>
                          <td className="py-2 font-bold">{t.currency}</td>
                          <td className="py-2 text-center tabular-nums font-bold">
                            {fmtMoney(t.amount_fx, 2)}
                          </td>
                          <td className="py-2 text-center tabular-nums">{fmtMoney(t.rate_irr)}</td>
                          <td className="py-2 text-center tabular-nums font-semibold">
                            {fmtMoney(t.total_irr)}
                          </td>
                          <td className="py-2 text-center">
                            <button
                              onClick={async () => {
                                if (t.id) {
                                  await api.deleteFxTrade(t.id);
                                  await reload();
                                }
                              }}
                              className="text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= JOURNAL & TRIAL BALANCE ================= */}
          {tab === 'journal' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold">حسابداری دوبل — اسناد و تراز آزمایشی</h2>
                  <p className="text-xs text-slate-500">
                    کنترل خودکار توازن بدهکار و بستانکار در هسته Rust با دقت اعشاری بالا
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setJournalSubTab('entries')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                      journalSubTab === 'entries'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    دفتر روزنامه / ثبت سند
                  </button>
                  <button
                    onClick={() => setJournalSubTab('trial')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                      journalSubTab === 'trial'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    تراز آزمایشی ۴ ستونی
                  </button>
                </div>
              </div>

              {journalSubTab === 'entries' ? (
                <>
                  <form
                    onSubmit={handleAddJournalEntry}
                    className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">شماره سند</label>
                        <input
                          value={journalForm.entry_no}
                          onChange={(e) => setJournalForm({ ...journalForm, entry_no: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">تاریخ</label>
                        <input
                          value={journalForm.date_jalali}
                          onChange={(e) => setJournalForm({ ...journalForm, date_jalali: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[11px] text-slate-500 mb-1">شرح سند</label>
                        <input
                          value={journalForm.description}
                          onChange={(e) => setJournalForm({ ...journalForm, description: e.target.value })}
                          placeholder="شرح کلی سند حسابداری..."
                          className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      {journalForm.lines.map((line, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                          <select
                            value={line.account_code}
                            onChange={(e) => {
                              const acc = state.accounts.find((a) => a.code === e.target.value);
                              const next = [...journalForm.lines];
                              next[idx] = {
                                ...line,
                                account_code: e.target.value,
                                account_name: acc?.name ?? '',
                                currency: acc?.currency ?? 'IRR',
                              };
                              setJournalForm({ ...journalForm, lines: next });
                            }}
                            className="col-span-4 border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                          >
                            {state.accounts.map((a) => (
                              <option key={a.code} value={a.code}>
                                {a.code} - {a.name}
                              </option>
                            ))}
                          </select>
                          <input
                            value={line.description}
                            onChange={(e) => {
                              const next = [...journalForm.lines];
                              next[idx] = { ...line, description: e.target.value };
                              setJournalForm({ ...journalForm, lines: next });
                            }}
                            placeholder="شرح آرتیکل"
                            className="col-span-3 border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                          />
                          <input
                            value={line.debit}
                            onChange={(e) => {
                              const next = [...journalForm.lines];
                              next[idx] = { ...line, debit: e.target.value };
                              setJournalForm({ ...journalForm, lines: next });
                            }}
                            placeholder="بدهکار"
                            className="col-span-2 border border-slate-300 rounded-lg px-2 py-1.5 text-xs tabular-nums"
                          />
                          <input
                            value={line.credit}
                            onChange={(e) => {
                              const next = [...journalForm.lines];
                              next[idx] = { ...line, credit: e.target.value };
                              setJournalForm({ ...journalForm, lines: next });
                            }}
                            placeholder="بستانکار"
                            className="col-span-2 border border-slate-300 rounded-lg px-2 py-1.5 text-xs tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setJournalForm({
                                ...journalForm,
                                lines: journalForm.lines.filter((_, i) => i !== idx),
                              })
                            }
                            className="col-span-1 text-red-500 hover:text-red-700 flex justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() =>
                          setJournalForm({
                            ...journalForm,
                            lines: [
                              ...journalForm.lines,
                              {
                                account_code: state.accounts[0]?.code || '1101',
                                account_name: state.accounts[0]?.name || '',
                                description: '',
                                debit: '',
                                credit: '',
                                currency: 'IRR',
                                fx_amount: '0',
                                gold_weight_750: '0',
                              },
                            ],
                          })
                        }
                        className="text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg"
                      >
                        + افزودن آرتیکل
                      </button>

                      <div className="flex items-center gap-4 text-xs tabular-nums">
                        <span>
                          جمع بدهکار:{' '}
                          <strong className="text-emerald-700">
                            {fmtMoney(journalForm.lines.reduce((s, l) => s + toNum(l.debit), 0))}
                          </strong>
                        </span>
                        <span>
                          جمع بستانکار:{' '}
                          <strong className="text-blue-700">
                            {fmtMoney(journalForm.lines.reduce((s, l) => s + toNum(l.credit), 0))}
                          </strong>
                        </span>
                        <button
                          type="submit"
                          className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-4 py-2 rounded-xl text-sm"
                        >
                          ثبت سند متوازن
                        </button>
                      </div>
                    </div>
                  </form>

                  <div className="space-y-3">
                    {state.journal_entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="text-sm font-bold">
                            سند {entry.entry_no} — {entry.description}{' '}
                            <span className="text-xs font-normal text-slate-500 mr-2 tabular-nums">
                              ({entry.date_jalali})
                            </span>
                          </div>
                          <button
                            onClick={async () => {
                              if (entry.id) {
                                await api.deleteJournalEntry(entry.id);
                                await reload();
                              }
                            }}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <table className="w-full text-xs border-t border-slate-100">
                          <tbody>
                            {entry.lines.map((l, i) => (
                              <tr key={i} className="border-b border-slate-50">
                                <td className="py-1.5 font-mono w-20 text-slate-500">{l.account_code}</td>
                                <td className="py-1.5 font-semibold">{l.account_name}</td>
                                <td className="py-1.5 text-slate-500">{l.description}</td>
                                <td className="py-1.5 text-left tabular-nums text-emerald-700 w-32">
                                  {toNum(l.debit) > 0 ? fmtMoney(l.debit) : '—'}
                                </td>
                                <td className="py-1.5 text-left tabular-nums text-blue-700 w-32">
                                  {toNum(l.credit) > 0 ? fmtMoney(l.credit) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="font-bold flex items-center gap-2">
                      <ArrowUpDown className="w-4 h-4 text-amber-500" />
                      تراز آزمایشی ۴ ستونی
                    </h3>
                    <button
                      onClick={() =>
                        exportToCsv(
                          'trial-balance',
                          ['کد حساب', 'نام حساب', 'گردش بدهکار', 'گردش بستانکار', 'مانده بدهکار', 'مانده بستانکار'],
                          trialBalance.map((r) => [
                            r.account_code,
                            r.account_name,
                            r.total_debit,
                            r.total_credit,
                            r.balance_debit,
                            r.balance_credit,
                          ])
                        )
                      }
                      className="flex items-center gap-1 text-xs bg-emerald-600 text-white px-3 py-1.5 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5" />
                      خروجی Excel
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-xs text-slate-500 border-b border-slate-200">
                          <th className="py-2 text-right">کد</th>
                          <th className="py-2 text-right">نام حساب</th>
                          <th className="py-2 text-center">گردش بدهکار</th>
                          <th className="py-2 text-center">گردش بستانکار</th>
                          <th className="py-2 text-center">مانده بدهکار</th>
                          <th className="py-2 text-center">مانده بستانکار</th>
                        </tr>
                      </thead>
                      <tbody>
                        {trialBalance.map((row) => (
                          <tr key={row.account_code} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="py-2 font-mono text-xs">{row.account_code}</td>
                            <td className="py-2 font-semibold">{row.account_name}</td>
                            <td className="py-2 text-center tabular-nums">{fmtMoney(row.total_debit)}</td>
                            <td className="py-2 text-center tabular-nums">{fmtMoney(row.total_credit)}</td>
                            <td className="py-2 text-center tabular-nums text-emerald-700 font-semibold">
                              {fmtMoney(row.balance_debit)}
                            </td>
                            <td className="py-2 text-center tabular-nums text-blue-700 font-semibold">
                              {fmtMoney(row.balance_credit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= CONTACTS ================= */}
          {tab === 'contacts' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold">اشخاص و طرف‌های حساب</h2>
                  <p className="text-xs text-slate-500">
                    نگهداری هم‌زمان مانده ریالی، مانده دلاری (USD) و مانده وزنی طلا (گرم ۷۵۰) برای هر شخص به‌همراه صورتحساب ریزگردش
                  </p>
                </div>
                <button
                  onClick={() =>
                    exportToCsv(
                      `contacts-${todayJalali().replace(/\//g, '-')}`,
                      ['نام', 'دسته', 'تلفن', `مانده ${unit}`, 'مانده دلاری', 'مانده طلا ۷۵۰'],
                      state.contacts.map((c) => [
                        c.name,
                        CONTACT_KIND_LABELS[c.kind] || c.kind,
                        c.phone,
                        c.balance_irr,
                        c.balance_usd,
                        c.balance_gold_750,
                      ])
                    )
                  }
                  className="flex items-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl font-semibold"
                >
                  <Download className="w-4 h-4" />
                  خروجی Excel (CSV)
                </button>
              </div>

              <form
                onSubmit={handleSaveContact}
                className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm grid grid-cols-2 md:grid-cols-6 gap-3 items-end"
              >
                <div className="col-span-2">
                  <label className="block text-[11px] text-slate-500 mb-1">نام کامل</label>
                  <input
                    value={contactForm.name}
                    onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">نوع</label>
                  <select
                    value={contactForm.kind}
                    onChange={(e) => setContactForm({ ...contactForm, kind: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                  >
                    <option value="customer">مشتری</option>
                    <option value="vendor">تأمین‌کننده</option>
                    <option value="goldsmith">طلاساز / بنکدار</option>
                    <option value="exchanger">صراف</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">تلفن</label>
                  <input
                    value={contactForm.phone}
                    onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">مانده طلا (گرم ۷۵۰)</label>
                  <input
                    value={contactForm.balance_gold_750}
                    onChange={(e) => setContactForm({ ...contactForm, balance_gold_750: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold py-2 rounded-lg text-sm"
                >
                  افزودن شخص
                </button>
              </form>

              <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-slate-500 border-b border-slate-200">
                      <th className="py-2 text-right">نام</th>
                      <th className="py-2 text-right">دسته</th>
                      <th className="py-2 text-right">تلفن</th>
                      <th className="py-2 text-center">مانده {unit}</th>
                      <th className="py-2 text-center">مانده دلاری</th>
                      <th className="py-2 text-center">مانده طلا (۷۵۰)</th>
                      <th className="py-2 text-center">صورتحساب</th>
                      <th className="py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.contacts.map((c) => (
                      <tr key={c.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2.5 font-bold">{c.name}</td>
                        <td className="py-2.5 text-xs">{CONTACT_KIND_LABELS[c.kind] || c.kind}</td>
                        <td className="py-2.5 tabular-nums">{c.phone || '—'}</td>
                        <td className="py-2.5 text-center tabular-nums font-semibold">
                          {fmtMoney(c.balance_irr)}
                        </td>
                        <td className="py-2.5 text-center tabular-nums">
                          {fmtMoney(c.balance_usd, 2)} $
                        </td>
                        <td className="py-2.5 text-center tabular-nums text-amber-700 font-bold">
                          {fmtWeight(c.balance_gold_750)} g
                        </td>
                        <td className="py-2.5 text-center">
                          <button
                            onClick={() => setLedgerContact(c)}
                            className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-900 hover:bg-amber-200 px-2.5 py-1 rounded-lg font-medium"
                          >
                            ریزگردش
                          </button>
                        </td>
                        <td className="py-2.5 text-center">
                          <button
                            onClick={async () => {
                              if (c.id) {
                                await api.deleteContact(c.id);
                                await reload();
                              }
                            }}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= CHART OF ACCOUNTS ================= */}
          {tab === 'accounts' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-extrabold">کدینگ و سرفصل حساب‌ها</h2>
                <p className="text-xs text-slate-500">ساختار حساب‌های دارایی، بدهی، سرمایه، درآمد و هزینه</p>
              </div>

              <form
                onSubmit={handleSaveAccount}
                className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm grid grid-cols-2 md:grid-cols-5 gap-3 items-end"
              >
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">کد حساب</label>
                  <input
                    value={accountForm.code}
                    onChange={(e) => setAccountForm({ ...accountForm, code: e.target.value })}
                    placeholder="1105"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">نام حساب</label>
                  <input
                    value={accountForm.name}
                    onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                    placeholder="بانک ملت"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">گروه حساب</label>
                  <select
                    value={accountForm.category}
                    onChange={(e) => setAccountForm({ ...accountForm, category: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                  >
                    <option value="asset">دارایی</option>
                    <option value="liability">بدهی</option>
                    <option value="equity">سرمایه</option>
                    <option value="revenue">درآمد</option>
                    <option value="expense">هزینه</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">واحد پول / کالا</label>
                  <select
                    value={accountForm.currency}
                    onChange={(e) => setAccountForm({ ...accountForm, currency: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                  >
                    <option value="IRR">تومان / ریال</option>
                    <option value="USD">دلار (USD)</option>
                    <option value="EUR">یورو (EUR)</option>
                    <option value="GOLD_750">طلا (گرم ۷۵۰)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold py-2 rounded-lg text-sm"
                >
                  افزودن حساب
                </button>
              </form>

              <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-slate-200/80 shadow-sm overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-slate-500 border-b border-slate-200">
                      <th className="py-2 text-right">کد</th>
                      <th className="py-2 text-right">نام حساب</th>
                      <th className="py-2 text-right">گروه</th>
                      <th className="py-2 text-right">واحد</th>
                      <th className="py-2 text-right">توضیحات</th>
                      <th className="py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.accounts.map((a) => (
                      <tr key={a.code} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2 font-mono font-bold text-slate-700">{a.code}</td>
                        <td className="py-2 font-semibold">{a.name}</td>
                        <td className="py-2 text-xs">{CATEGORY_LABELS[a.category] || a.category}</td>
                        <td className="py-2 text-xs font-mono">{a.currency}</td>
                        <td className="py-2 text-xs text-slate-500">{a.description}</td>
                        <td className="py-2 text-center">
                          {!a.is_system && a.id && (
                            <button
                              onClick={async () => {
                                await api.deleteAccount(a.id!);
                                await reload();
                              }}
                              className="text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= SETTINGS ================= */}
          {tab === 'settings' && settingsDraft && (
            <div className="space-y-6 max-w-3xl">
              <div>
                <h2 className="text-xl font-extrabold">تنظیمات واحد تجاری و فاکتور</h2>
                <p className="text-xs text-slate-500">
                  این اطلاعات در سربرگ فاکتورهای رسمی چاپی و خروجی PDF نمایش داده می‌شوند.
                </p>
              </div>

              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">نام فروشگاه / مجموعه</label>
                    <input
                      value={settingsDraft.business_name}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, business_name: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">نام مدیریت</label>
                    <input
                      value={settingsDraft.owner_name}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, owner_name: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">تلفن</label>
                    <input
                      value={settingsDraft.phone}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, phone: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">واحد پول نمایشی</label>
                    <select
                      value={settingsDraft.currency_label}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, currency_label: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="تومان">تومان</option>
                      <option value="ریال">ریال</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">کد ملی / شناسه</label>
                    <input
                      value={settingsDraft.national_id}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, national_id: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">کد اقتصادی</label>
                    <input
                      value={settingsDraft.economic_code}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, economic_code: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">درصد پیش‌فرض سود طلا</label>
                    <input
                      value={settingsDraft.default_gold_profit_percent}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          default_gold_profit_percent: e.target.value,
                        })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">درصد پیش‌فرض مالیات طلا</label>
                    <input
                      value={settingsDraft.default_gold_vat_percent}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          default_gold_vat_percent: e.target.value,
                        })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs text-slate-500 mb-1">نشانی</label>
                    <input
                      value={settingsDraft.address}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, address: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs text-slate-500 mb-1">پانویس فاکتور</label>
                    <textarea
                      value={settingsDraft.invoice_footer_note}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          invoice_footer_note: e.target.value,
                        })
                      }
                      rows={2}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-200">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(state, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `zarrin-backup-${todayJalali().replace(/\//g, '-')}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="flex items-center gap-1.5 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3.5 py-2 rounded-xl"
                    >
                      <Download className="w-4 h-4" />
                      دانلود پشتیبان JSON
                    </button>
                    <label className="flex items-center gap-1.5 text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold px-3.5 py-2 rounded-xl cursor-pointer">
                      <RefreshCw className="w-4 h-4" />
                      بازیابی پشتیبان JSON
                      <input
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          if (!window.confirm('با بازیابی فایل پشتیبان، اطلاعات فعلی جایگزین می‌شوند. ادامه می‌دهید؟')) {
                            return;
                          }
                          try {
                            const text = await file.text();
                            const parsed = JSON.parse(text) as AppStateData;
                            if (!parsed.settings || !Array.isArray(parsed.accounts)) {
                              throw new Error('ساختار فایل پشتیبان نامعتبر است.');
                            }
                            await api.restoreState(parsed);
                            showToast('ok', 'فایل پشتیبان با موفقیت بازیابی شد.');
                            await reload();
                          } catch (err) {
                            showToast('err', `خطا در بازیابی پشتیبان: ${String(err)}`);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <button
                    onClick={async () => {
                      await api.saveSettings(settingsDraft);
                      showToast('ok', 'تنظیمات با موفقیت ذخیره شد.');
                      await reload();
                    }}
                    className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-6 py-2 rounded-xl text-sm"
                  >
                    ذخیره تنظیمات
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5">
                <h3 className="font-bold text-slate-900 text-sm border-b border-slate-200 pb-2">
                  تم رنگی، فونت و اندازه نوشته‌ها
                </h3>

                {/* Visual Theme Picker */}
                <div className="space-y-2">
                  <label className="block text-xs text-slate-500">انتخاب تم ظاهری برنامه</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {THEME_OPTIONS.map((t) => {
                      const active = (settingsDraft.theme_id || 'gold-classic') === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSettingsDraft({ ...settingsDraft, theme_id: t.id })}
                          className={`text-right rounded-xl border-2 p-2.5 transition ${
                            active
                              ? 'border-amber-500 ring-2 ring-amber-400/40 shadow-sm'
                              : 'border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <div
                            className="h-10 rounded-lg mb-2 flex overflow-hidden border border-slate-300/60"
                            style={{ backgroundColor: t.bg }}
                          >
                            <div className="w-7 h-full" style={{ backgroundColor: t.sidebar }} />
                            <div className="flex-1 flex items-center justify-center">
                              <span
                                className="w-8 h-2.5 rounded-full"
                                style={{ backgroundColor: t.accent }}
                              />
                            </div>
                          </div>
                          <div className="text-xs font-bold text-slate-900">{t.name}</div>
                          <div className="text-[10px] text-slate-500 mt-0.5">{t.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">فونت کل نرم‌افزار (و فاکتورها)</label>
                    <select
                      value={settingsDraft.font_family || 'Estedad'}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, font_family: e.target.value })
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      اندازه فونت برنامه: <span className="font-bold text-slate-900 tabular-nums">{settingsDraft.font_size_px || '16'}px</span>
                    </label>
                    <input
                      type="range"
                      min={13}
                      max={21}
                      step={0.5}
                      value={toNum(settingsDraft.font_size_px || '16') || 16}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, font_size_px: e.target.value })
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {[
                        { label: 'کوچک (14)', val: '14' },
                        { label: 'معمولی (16)', val: '16' },
                        { label: 'بزرگ (18)', val: '18' },
                        { label: 'خیلی بزرگ (20)', val: '20' },
                      ].map((p) => (
                        <button
                          key={p.val}
                          type="button"
                          onClick={() => setSettingsDraft({ ...settingsDraft, font_size_px: p.val })}
                          className={`text-[11px] px-2.5 py-1 rounded-lg border transition ${
                            (settingsDraft.font_size_px || '16') === p.val
                              ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800">
                  پیش‌نمایش زنده: فاکتور فروش طلای ۱۸ عیار — مبلغ ۱۲٬۵۰۰٬۰۰۰ {settingsDraft.currency_label} (دلار: ۲۹۳٬۵۰۰)
                </div>
              </div>

              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5">
                <h3 className="font-bold text-slate-900 text-sm border-b border-slate-200 pb-2">
                  تنظیم جداگانه منابع دریافت قیمت زنده (برای جلوگیری از تداخل قیمت‌ها)
                </h3>

                {/* 1. Crypto Source */}
                <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-3">
                  <div className="font-bold text-xs text-emerald-900">
                    ۱. مرجع قیمت ارز دیجیتال (تتر USDT، پکس‌گلد PAXG، تترگلد XAUT)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">انتخاب کارگزاری / منبع ذخیره‌شده</label>
                      <select
                        value={settingsDraft.price_source || 'auto'}
                        onChange={(e) => {
                          const v = e.target.value;
                          setSettingsDraft({ ...settingsDraft, price_source: v });
                          setLiveSourcePref(v);
                        }}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                      >
                        <option value="auto">{SOURCE_LABELS.auto}</option>
                        <option value="nobitex">{SOURCE_LABELS.nobitex}</option>
                        <option value="wallex">{SOURCE_LABELS.wallex}</option>
                        {savedCryptoProviders.map((p) => (
                          <option key={p.id} value={`custom:${p.id}`}>
                            سفارشی: {p.name}
                          </option>
                        ))}
                        <option value="custom">+ افزودن / استفاده از API سفارشی جدید...</option>
                      </select>
                    </div>
                    {savedCryptoProviders.length > 0 && (
                      <div className="flex flex-wrap items-end gap-1.5">
                        {savedCryptoProviders.map((p) => (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1.5 text-[11px] bg-white border border-emerald-300 text-emerald-900 px-2.5 py-1 rounded-full"
                          >
                            <span>{p.name}</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomProvider(p.id)}
                              className="text-red-500 hover:text-red-700 font-bold"
                              title="حذف"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {(settingsDraft.price_source === 'custom' || !savedCryptoProviders.length) && (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end pt-2 border-t border-emerald-200/80">
                      <div className="md:col-span-4">
                        <label className="block text-[11px] text-slate-600 mb-1">نام ارائه‌دهنده</label>
                        <input
                          value={newCryptoName}
                          onChange={(e) => setNewCryptoName(e.target.value)}
                          placeholder="مثلاً: صرافی من"
                          className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white"
                        />
                      </div>
                      <div className="md:col-span-6">
                        <label className="block text-[11px] text-slate-600 mb-1">آدرس API (JSON)</label>
                        <input
                          dir="ltr"
                          value={newCryptoUrl}
                          onChange={(e) => setNewCryptoUrl(e.target.value)}
                          placeholder="https://example.com/api/crypto.json"
                          className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono bg-white"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <button
                          type="button"
                          onClick={() => handleAddCustomProvider('crypto')}
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 rounded-lg transition"
                        >
                          ذخیره و انتخاب
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Iran Free Market Source */}
                <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-3">
                  <div className="font-bold text-xs text-amber-950">
                    ۲. مرجع قیمت بازار آزاد ایران (دلار آزاد، یورو، درهم، طلای ۱۸ عیار، سکه امامی)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">انتخاب مرجع بازار آزاد ذخیره‌شده</label>
                      <select
                        value={settingsDraft.market_price_source || 'tgju'}
                        onChange={(e) => {
                          const v = e.target.value;
                          setSettingsDraft({
                            ...settingsDraft,
                            market_price_source: v,
                            market_price_enabled: v !== 'none',
                          });
                        }}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                      >
                        <option value="tgju">{MARKET_SOURCE_LABELS.tgju}</option>
                        {savedMarketProviders.map((p) => (
                          <option key={p.id} value={`custom:${p.id}`}>
                            سفارشی: {p.name}
                          </option>
                        ))}
                        <option value="custom">+ افزودن / استفاده از API سفارشی جدید...</option>
                        <option value="none">{MARKET_SOURCE_LABELS.none}</option>
                      </select>
                    </div>
                    {savedMarketProviders.length > 0 && (
                      <div className="flex flex-wrap items-end gap-1.5">
                        {savedMarketProviders.map((p) => (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1.5 text-[11px] bg-white border border-amber-300 text-amber-950 px-2.5 py-1 rounded-full"
                          >
                            <span>{p.name}</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomProvider(p.id)}
                              className="text-red-500 hover:text-red-700 font-bold"
                              title="حذف"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {(settingsDraft.market_price_source === 'custom' || !savedMarketProviders.length) && (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end pt-2 border-t border-amber-200/80">
                      <div className="md:col-span-4">
                        <label className="block text-[11px] text-slate-600 mb-1">نام ارائه‌دهنده</label>
                        <input
                          value={newMarketName}
                          onChange={(e) => setNewMarketName(e.target.value)}
                          placeholder="مثلاً: سایت طلای تهران"
                          className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white"
                        />
                      </div>
                      <div className="md:col-span-6">
                        <label className="block text-[11px] text-slate-600 mb-1">آدرس API (JSON)</label>
                        <input
                          dir="ltr"
                          value={newMarketUrl}
                          onChange={(e) => setNewMarketUrl(e.target.value)}
                          placeholder="https://example.com/api/market.json"
                          className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono bg-white"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <button
                          type="button"
                          onClick={() => handleAddCustomProvider('market')}
                          className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold py-1.5 rounded-lg transition"
                        >
                          ذخیره و انتخاب
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500">
                  کلیدهای قابل شناسایی خودکار در خروجی JSON سفارشی:{' '}
                  <span dir="ltr" className="font-mono text-slate-700">
                    usd / eur / aed / gold_750 / coin_emami / ounce_usd / usdt / paxg / xaut
                  </span>{' '}
                  (یا ساختار TGJU:{' '}
                  <span dir="ltr" className="font-mono text-slate-700">
                    price_dollar_rl / geram18 / sekee / ons
                  </span>
                  ). نام دقیق هر دو مرجع در داشبورد با دو برچسب مجزا نشان داده می‌شود.
                </p>
              </div>

              <div className="bg-amber-50/70 rounded-2xl p-4 border border-amber-200 text-xs text-slate-700 space-y-1">
                <div className="font-bold text-amber-900 text-sm">درباره نرم‌افزار حسابداری زرین</div>
                <div>
                  توسعه‌دهنده: <span className="font-bold text-slate-900">سید احمد حسینی‌پور</span>
                </div>
                <div>
                  مجوز استفاده: این نرم‌افزار به‌صورت <span className="font-bold text-emerald-700">کاملاً رایگان</span> ارائه شده است.
                </div>
              </div>

              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-xs text-slate-600 space-y-1">
                <div className="font-bold text-slate-800">مسیر فایل دیتابیس SQLite روی سیستم:</div>
                <div className="font-mono break-all text-slate-700" dir="ltr">
                  {dbPath}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Print Modal */}
      {printInvoice && (
        <InvoicePrintModal
          invoice={printInvoice}
          settings={state.settings}
          onClose={() => setPrintInvoice(null)}
        />
      )}

      {/* Contact Ledger / Statement Modal */}
      {ledgerContact && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4">
          <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6">
            <div className="flex items-center justify-between px-5 py-3.5 bg-slate-900 text-white">
              <div>
                <div className="font-bold text-base">صورتحساب و ریزگردش: {ledgerContact.name}</div>
                <div className="text-[11px] text-amber-300">
                  مانده {unit}: {fmtMoney(ledgerContact.balance_irr)} • دلار: {fmtMoney(ledgerContact.balance_usd, 2)} $ • طلا ۷۵۰: {fmtWeight(ledgerContact.balance_gold_750)} گرم
                </div>
              </div>
              <button
                onClick={() => setLedgerContact(null)}
                className="text-xs bg-slate-800 hover:bg-red-600 px-3 py-1.5 rounded-lg transition"
              >
                بستن
              </button>
            </div>
            <div className="p-5 space-y-5 text-sm">
              <div>
                <h4 className="font-bold text-slate-800 mb-2">فاکتورها</h4>
                {(() => {
                  const invs = state.invoices.filter(
                    (i) => i.contact_id === ledgerContact.id || i.contact_name === ledgerContact.name
                  );
                  if (invs.length === 0) return <p className="text-xs text-slate-400">فاکتوری برای این شخص ثبت نشده است.</p>;
                  return (
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5 text-right">شماره</th>
                          <th className="py-1.5 text-right">نوع</th>
                          <th className="py-1.5 text-right">تاریخ</th>
                          <th className="py-1.5 text-center">جمع کل ({unit})</th>
                          <th className="py-1.5 text-center">پرداختی ({unit})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invs.map((inv) => (
                          <tr key={inv.id} className="border-b border-slate-100">
                            <td className="py-1.5 font-semibold tabular-nums">{inv.invoice_no}</td>
                            <td className="py-1.5">{inv.invoice_type === 'sale' ? 'فروش' : 'خرید'}</td>
                            <td className="py-1.5 tabular-nums">{inv.date_jalali}</td>
                            <td className="py-1.5 text-center tabular-nums font-bold">{fmtMoney(inv.grand_total)}</td>
                            <td className="py-1.5 text-center tabular-nums">{fmtMoney(inv.paid_irr)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>

              <div>
                <h4 className="font-bold text-slate-800 mb-2">گردش‌های وزنی طلا</h4>
                {(() => {
                  const movs = state.gold_movements.filter((m) => m.contact_name === ledgerContact.name);
                  if (movs.length === 0) return <p className="text-xs text-slate-400">گردش طلایی برای این شخص ثبت نشده است.</p>;
                  return (
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5 text-right">تاریخ</th>
                          <th className="py-1.5 text-right">شرح</th>
                          <th className="py-1.5 text-center">نوع</th>
                          <th className="py-1.5 text-center">وزن ۷۵۰ (گرم)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {movs.map((m) => (
                          <tr key={m.id} className="border-b border-slate-100">
                            <td className="py-1.5 tabular-nums">{m.date_jalali}</td>
                            <td className="py-1.5">{m.title}</td>
                            <td className="py-1.5 text-center">{m.movement_type === 'in' ? 'ورود' : 'خروج'}</td>
                            <td className="py-1.5 text-center tabular-nums font-bold text-amber-700">{fmtWeight(m.weight_750)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>

              <div>
                <h4 className="font-bold text-slate-800 mb-2">معاملات ارزی</h4>
                {(() => {
                  const trades = state.fx_trades.filter((t) => t.contact_name === ledgerContact.name);
                  if (trades.length === 0) return <p className="text-xs text-slate-400">معامله ارزی برای این شخص ثبت نشده است.</p>;
                  return (
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5 text-right">تاریخ</th>
                          <th className="py-1.5 text-center">نوع</th>
                          <th className="py-1.5 text-center">ارز</th>
                          <th className="py-1.5 text-center">مقدار</th>
                          <th className="py-1.5 text-center">مبلغ ({unit})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {trades.map((t) => (
                          <tr key={t.id} className="border-b border-slate-100">
                            <td className="py-1.5 tabular-nums">{t.date_jalali}</td>
                            <td className="py-1.5 text-center">{t.trade_type === 'buy' ? 'خرید' : 'فروش'}</td>
                            <td className="py-1.5 text-center font-mono">{t.currency}</td>
                            <td className="py-1.5 text-center tabular-nums">{fmtMoney(t.amount_fx, 2)}</td>
                            <td className="py-1.5 text-center tabular-nums font-bold">{fmtMoney(t.total_irr)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
