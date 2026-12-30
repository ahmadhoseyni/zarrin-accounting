import React, { useState } from 'react';
import { Printer, X, FileText, Receipt } from 'lucide-react';
import type { BusinessSettings, Invoice } from '../types';
import { fmtMoney, fmtWeight, numberToPersianWords, toNum } from '../utils';

interface Props {
  invoice: Invoice;
  settings: BusinessSettings;
  onClose: () => void;
}

export const InvoicePrintModal: React.FC<Props> = ({ invoice, settings, onClose }) => {
  const [mode, setMode] = useState<'a4' | 'receipt'>('a4');
  const unit = settings.currency_label || 'تومان';
  const isGold = invoice.category === 'gold';
  const totalGold750 = invoice.items.reduce((s, it) => s + toNum(it.weight_750), 0);
  const grandTotal = toNum(invoice.grand_total);
  const paidIrr = toNum(invoice.paid_irr);
  const paidUsd = toNum(invoice.paid_usd);
  const paidGold = toNum(invoice.paid_gold_750);
  const paidEquivalent =
    paidIrr +
    paidUsd * toNum(invoice.usd_rate_at_issue) +
    paidGold * toNum(invoice.gold_rate_at_issue);
  const remaining = Math.max(0, grandTotal - paidEquivalent);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 print-invoice-root">
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-4 print-invoice-root">
        {/* Controls (hidden on print) */}
        <div className="no-print flex items-center justify-between px-5 py-3 bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMode('a4')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                mode === 'a4' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700'
              }`}
            >
              <FileText className="w-4 h-4" />
              فاکتور رسمی A4 / A5
            </button>
            <button
              onClick={() => setMode('receipt')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                mode === 'receipt' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700'
              }`}
            >
              <Receipt className="w-4 h-4" />
              فیش پرینتر (80mm)
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold transition"
            >
              <Printer className="w-4 h-4" />
              چاپ / ذخیره PDF
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-600 transition"
              title="بستن"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable body */}
        {mode === 'a4' ? (
          <div className="p-8 text-slate-900 bg-white">
            {/* Header */}
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4 mb-5">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">{settings.business_name}</h1>
                <p className="text-sm text-slate-600 mt-1">
                  {invoice.invoice_type === 'sale' ? 'صورتحساب فروش' : 'صورتحساب خرید'}{' '}
                  {invoice.category === 'gold'
                    ? 'طلا، جواهر و مسکوکات'
                    : invoice.category === 'fx'
                      ? 'ارز و حواله'
                      : 'کالا و خدمات'}
                </p>
                {settings.owner_name && (
                  <p className="text-xs text-slate-500 mt-1">مدیریت: {settings.owner_name}</p>
                )}
              </div>
              <div className="text-sm space-y-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 min-w-[210px]">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">شماره فاکتور:</span>
                  <span className="font-bold tabular-nums">{invoice.invoice_no}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">تاریخ صدور:</span>
                  <span className="font-semibold tabular-nums">{invoice.date_jalali}</span>
                </div>
                {toNum(invoice.gold_rate_at_issue) > 0 && (
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">نرخ گرم ۷۵۰:</span>
                    <span className="font-semibold tabular-nums">
                      {fmtMoney(invoice.gold_rate_at_issue)}
                    </span>
                  </div>
                )}
                {toNum(invoice.usd_rate_at_issue) > 0 && (
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">نرخ دلار:</span>
                    <span className="font-semibold tabular-nums">
                      {fmtMoney(invoice.usd_rate_at_issue)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Seller & Buyer boxes */}
            <div className="grid grid-cols-2 gap-4 mb-5 text-xs">
              <div className="border border-slate-300 rounded-xl p-3 bg-slate-50/70">
                <div className="font-bold text-slate-900 mb-1.5 border-b border-slate-200 pb-1">
                  مشخصات فروشنده
                </div>
                <div className="space-y-1 text-slate-700">
                  <div>نام واحد: <span className="font-semibold">{settings.business_name}</span></div>
                  <div>تلفن: <span className="tabular-nums">{settings.phone || '—'}</span></div>
                  <div>کد ملی / اقتصادی: <span className="tabular-nums">{settings.national_id || settings.economic_code || '—'}</span></div>
                  <div>نشانی: {settings.address || '—'}</div>
                </div>
              </div>
              <div className="border border-slate-300 rounded-xl p-3 bg-slate-50/70">
                <div className="font-bold text-slate-900 mb-1.5 border-b border-slate-200 pb-1">
                  مشخصات خریدار / طرف حساب
                </div>
                <div className="space-y-1 text-slate-700">
                  <div>نام و نام خانوادگی: <span className="font-semibold">{invoice.contact_name || 'مشتری حضوری'}</span></div>
                  <div>تلفن: <span className="tabular-nums">{invoice.contact_phone || '—'}</span></div>
                  <div>کد ملی: <span className="tabular-nums">{invoice.contact_national_id || '—'}</span></div>
                  <div>نشانی: {invoice.contact_address || '—'}</div>
                </div>
              </div>
            </div>

            {/* Items Table */}
            <table className="w-full text-xs border-collapse border border-slate-400 mb-5">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="border border-slate-400 px-2 py-2 text-center w-8">#</th>
                  <th className="border border-slate-400 px-2 py-2 text-right">شرح کالا / خدمات</th>
                  {isGold ? (
                    <>
                      <th className="border border-slate-400 px-2 py-2 text-center">وزن (گرم)</th>
                      <th className="border border-slate-400 px-2 py-2 text-center">عیار</th>
                      <th className="border border-slate-400 px-2 py-2 text-center">وزن ۷۵۰</th>
                      <th className="border border-slate-400 px-2 py-2 text-center">اجرت</th>
                      <th className="border border-slate-400 px-2 py-2 text-center">سود</th>
                      <th className="border border-slate-400 px-2 py-2 text-center">مالیات</th>
                    </>
                  ) : (
                    <>
                      <th className="border border-slate-400 px-2 py-2 text-center">تعداد / مقدار</th>
                      <th className="border border-slate-400 px-2 py-2 text-center">فی واحد</th>
                      <th className="border border-slate-400 px-2 py-2 text-center">تخفیف</th>
                      <th className="border border-slate-400 px-2 py-2 text-center">مالیات</th>
                    </>
                  )}
                  <th className="border border-slate-400 px-2 py-2 text-center">مبلغ کل ({unit})</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2 py-2 font-medium">{item.title}</td>
                    {isGold ? (
                      <>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                          {fmtWeight(item.weight_gram)}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                          {item.purity}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums font-semibold">
                          {fmtWeight(item.weight_750)}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                          {fmtMoney(item.making_fee_amount)}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                          {fmtMoney(item.profit_amount)}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                          {fmtMoney(item.tax_amount)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                          {fmtMoney(item.quantity, toNum(item.quantity) % 1 === 0 ? 0 : 2)}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                          {fmtMoney(item.unit_price)}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                          {fmtMoney(item.discount)}
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                          {fmtMoney(item.tax_amount)}
                        </td>
                      </>
                    )}
                    <td className="border border-slate-300 px-2 py-2 text-center tabular-nums font-bold">
                      {fmtMoney(item.total_price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals & Settlement */}
            <div className="grid grid-cols-2 gap-4 items-start mb-6">
              <div className="space-y-2 text-xs">
                <div className="border border-slate-300 rounded-xl p-3 bg-slate-50">
                  <div className="font-bold mb-1">مبلغ به حروف:</div>
                  <div className="text-slate-800 font-medium">
                    {numberToPersianWords(grandTotal)} {unit}
                  </div>
                </div>
                <div className="border border-slate-300 rounded-xl p-3">
                  <div className="font-bold mb-1">جزئیات تسویه:</div>
                  <div className="space-y-1 tabular-nums text-slate-700">
                    <div>پرداختی {unit}: {fmtMoney(paidIrr)}</div>
                    {paidUsd > 0 && <div>پرداختی دلاری: {fmtMoney(paidUsd, 2)} USD</div>}
                    {paidGold > 0 && <div>تسویه وزنی طلا: {fmtWeight(paidGold)} گرم ۷۵۰</div>}
                    <div className="font-bold text-slate-900 pt-1 border-t border-slate-200">
                      مانده قابل پرداخت: {fmtMoney(remaining)} {unit}
                    </div>
                  </div>
                </div>
                {invoice.notes && (
                  <div className="text-slate-600 px-1">توضیحات: {invoice.notes}</div>
                )}
              </div>

              <div className="border border-slate-400 rounded-xl overflow-hidden text-xs">
                {isGold && (
                  <div className="flex justify-between px-3 py-2 border-b border-slate-200 bg-amber-50">
                    <span>جمع وزن معادل ۷۵۰:</span>
                    <span className="font-bold tabular-nums">{fmtWeight(totalGold750)} گرم</span>
                  </div>
                )}
                <div className="flex justify-between px-3 py-2 border-b border-slate-200">
                  <span>جمع کل قبل از مالیات:</span>
                  <span className="tabular-nums">{fmtMoney(invoice.subtotal)} {unit}</span>
                </div>
                <div className="flex justify-between px-3 py-2 border-b border-slate-200">
                  <span>تخفیف:</span>
                  <span className="tabular-nums">{fmtMoney(invoice.discount_total)} {unit}</span>
                </div>
                <div className="flex justify-between px-3 py-2 border-b border-slate-200">
                  <span>مالیات بر ارزش افزوده:</span>
                  <span className="tabular-nums">{fmtMoney(invoice.tax_total)} {unit}</span>
                </div>
                <div className="flex justify-between px-3 py-3 bg-slate-900 text-white text-sm font-extrabold">
                  <span>مبلغ قابل پرداخت:</span>
                  <span className="tabular-nums">{fmtMoney(grandTotal)} {unit}</span>
                </div>
              </div>
            </div>

            {/* Footer signatures */}
            <div className="grid grid-cols-2 gap-8 pt-6 mt-4 border-t border-slate-300 text-xs text-center">
              <div>
                <div className="font-bold mb-10">مهر و امضای فروشنده</div>
                <div className="border-t border-dashed border-slate-400 mx-8 pt-1 text-slate-500">
                  {settings.business_name}
                </div>
              </div>
              <div>
                <div className="font-bold mb-10">امضای خریدار / تحویل‌گیرنده</div>
                <div className="border-t border-dashed border-slate-400 mx-8 pt-1 text-slate-500">
                  {invoice.contact_name || 'مشتری حضوری'}
                </div>
              </div>
            </div>

            {settings.invoice_footer_note && (
              <p className="text-[11px] text-slate-500 text-center mt-6">
                {settings.invoice_footer_note}
              </p>
            )}
          </div>
        ) : (
          /* 80mm thermal receipt */
          <div className="p-6 flex justify-center bg-slate-100 print:bg-white print:p-0">
            <div className="print-receipt-80 w-[300px] bg-white border border-dashed border-slate-400 p-4 text-xs text-slate-900 space-y-2">
              <div className="text-center border-b border-dashed border-slate-400 pb-2">
                <div className="font-extrabold text-sm">{settings.business_name}</div>
                <div className="text-[11px] text-slate-600">{settings.phone}</div>
                <div className="text-[11px] mt-1 font-semibold">
                  فاکتور {invoice.invoice_no} | {invoice.date_jalali}
                </div>
              </div>
              <div className="text-[11px]">
                مشتری: <span className="font-bold">{invoice.contact_name || 'حضوری'}</span>
              </div>
              <div className="border-t border-b border-dashed border-slate-400 py-2 space-y-1.5">
                {invoice.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <div>
                      <div className="font-semibold">{it.title}</div>
                      {isGold && (
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {fmtWeight(it.weight_gram)}g ({it.purity})
                        </div>
                      )}
                    </div>
                    <div className="tabular-nums font-bold">{fmtMoney(it.total_price)}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-1 text-[11px] tabular-nums">
                <div className="flex justify-between">
                  <span>مالیات:</span>
                  <span>{fmtMoney(invoice.tax_total)}</span>
                </div>
                <div className="flex justify-between font-extrabold text-sm pt-1">
                  <span>جمع کل:</span>
                  <span>
                    {fmtMoney(grandTotal)} {unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>مانده:</span>
                  <span>
                    {fmtMoney(remaining)} {unit}
                  </span>
                </div>
              </div>
              <div className="text-center text-[10px] text-slate-500 pt-2 border-t border-dashed border-slate-400">
                از خرید شما سپاسگزاریم
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
