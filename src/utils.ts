export function toNum(val: string | number | undefined | null): number {
  if (val === undefined || val === null) return 0;
  const s = String(val).replace(/,/g, '').trim();
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function fmtMoney(val: string | number | undefined | null, decimals = 0): string {
  const n = toNum(val);
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtWeight(val: string | number | undefined | null): string {
  const n = toNum(val);
  return n.toLocaleString('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

export function todayJalali(): string {
  try {
    const parts = new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value ?? '1405';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}/${m}/${d}`;
  } catch {
    return '1405/10/09';
  }
}

export function convertTo750(weight: number, purity: number): number {
  if (weight <= 0 || purity <= 0) return 0;
  return Number(((weight * purity) / 750).toFixed(4));
}

export function gramToMesghal(gram750: number): number {
  return gram750 / 4.6083;
}

export function gram750ToMazeneh(gram750Rate: number): number {
  return Math.round(gram750Rate * 4.3318);
}

export function mazenehToGram750(mazenehRate: number): number {
  return Math.round(mazenehRate / 4.3318);
}

/**
 * Standard Iranian gold pricing formula:
 * - base = weight_750 * rate_per_gram_750
 * - making_fee = making_fee_percent > 0 ? base * (making_fee_percent / 100) : making_fee_amount
 * - profit = (base + making_fee) * (profit_percent / 100)
 * - tax (VAT) = (making_fee + profit) * (tax_percent / 100)   [Only on making fee + seller profit]
 * - total = base + making_fee + profit + tax - discount
 */
export function calculateGoldLine(params: {
  weightGram: number;
  purity: number;
  ratePerGram750: number;
  makingFeePercent: number;
  makingFeeFixed: number;
  profitPercent: number;
  taxPercent: number;
  discount: number;
}) {
  const weight750 = convertTo750(params.weightGram, params.purity);
  const base = weight750 * params.ratePerGram750;
  const makingFee =
    params.makingFeePercent > 0
      ? (base * params.makingFeePercent) / 100
      : params.makingFeeFixed;
  const profit = ((base + makingFee) * params.profitPercent) / 100;
  const tax = ((makingFee + profit) * params.taxPercent) / 100;
  const total = Math.max(0, base + makingFee + profit + tax - params.discount);
  return {
    weight750: Number(weight750.toFixed(4)),
    base: Math.round(base),
    makingFee: Math.round(makingFee),
    profit: Math.round(profit),
    tax: Math.round(tax),
    total: Math.round(total),
  };
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const csvLines = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ];
  // UTF-8 BOM so Microsoft Excel renders Persian correctly
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const ONES = [
  '',
  'یک',
  'دو',
  'سه',
  'چهار',
  'پنج',
  'شش',
  'هفت',
  'هشت',
  'نه',
];
const TEENS = [
  'ده',
  'یازده',
  'دوازده',
  'سیزده',
  'چهارده',
  'پانزده',
  'شانزده',
  'هفده',
  'هجده',
  'نوزده',
];
const TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const HUNDREDS = [
  '',
  'یکصد',
  'دویست',
  'سیصد',
  'چهارصد',
  'پانصد',
  'ششصد',
  'هفتصد',
  'هشتصد',
  'نهصد',
];
const SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون'];

function threeDigitToPersian(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h > 0) parts.push(HUNDREDS[h]);
  if (rest >= 10 && rest < 20) {
    parts.push(TEENS[rest - 10]);
  } else {
    const t = Math.floor(rest / 10);
    const o = rest % 10;
    if (t > 0) parts.push(TENS[t]);
    if (o > 0) parts.push(ONES[o]);
  }
  return parts.join(' و ');
}

export function numberToPersianWords(input: number): string {
  const n = Math.floor(Math.abs(input));
  if (n === 0) return 'صفر';
  const chunks: string[] = [];
  let rem = n;
  let scaleIdx = 0;
  while (rem > 0 && scaleIdx < SCALES.length) {
    const chunk = rem % 1000;
    if (chunk > 0) {
      const words = threeDigitToPersian(chunk);
      chunks.unshift(SCALES[scaleIdx] ? `${words} ${SCALES[scaleIdx]}` : words);
    }
    rem = Math.floor(rem / 1000);
    scaleIdx += 1;
  }
  return (input < 0 ? 'منفی ' : '') + chunks.join(' و ');
}
