/* © 2026 David Sichynava Все права защищены. */
/* ==========================================================================
   ЕДИНИЦЫ ОТОБРАЖЕНИЯ (правило 6): внутри всегда миллиметры. Переключается только показ —
   отдельно для интерфейса, листов и выгрузки. Как в приложении Leica DISTO: мм, см, м, дюймы,
   футы, футы с дюймами и дробями, дюймы с дробями, ярды.
   ========================================================================== */
const UNITS = {
  mm: { k: 1, dec: 0 },
  cm: { k: 10, dec: 1 },
  m: { k: 1000, dec: 3 },
  in: { k: 25.4, dec: 2 },
  ft: { k: 304.8, dec: 3 },
  yd: { k: 914.4, dec: 3 },
  ftin: { k: 25.4, frac: 16 },     /* 5′ 3 1/2″ */
  infrac: { k: 25.4, frac: 16 }    /* 63 1/2″ */
};
const UNIT_LABELS = {
  ru: { mm: 'мм', cm: 'см', m: 'м', in: '″', ft: '′', yd: 'ярд', ftin: '', infrac: '' },
  en: { mm: 'mm', cm: 'cm', m: 'm', in: '″', ft: '′', yd: 'yd', ftin: '', infrac: '' },
  ka: { mm: 'მმ', cm: 'სმ', m: 'მ', in: '″', ft: '′', yd: 'იარდი', ftin: '', infrac: '' }
};

/* мм → число в единице (для футов с дюймами и дюймов с дробями — дюймы) */
function convertLen(mm, unit) {
  const u = UNITS[unit]; if (!u) throw new Error('неизвестная единица: ' + unit);
  return mm / u.k;
}

function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }
/* дюймы → «63 1/2» с точностью 1/den */
function inchFrac(inches, den) {
  const n = Math.round(inches * den), whole = Math.floor(n / den), num = n - whole * den;
  if (!num) return { whole, text: String(whole) };
  const g = gcd(num, den);
  return { whole, text: (whole ? whole + ' ' : '') + (num / g) + '/' + (den / g) };
}

/* мм → строка. opts: sep (',' по умолчанию), dec (знаков), trim (убирать хвостовые нули, да),
   frac (знаменатель дробей дюйма, 16), suffix (подпись единицы), lang (ru | en | ka) */
function fmtLen(mm, unit = 'mm', opts = {}) {
  if (!Number.isFinite(mm)) return '—';
  const u = UNITS[unit]; if (!u) throw new Error('неизвестная единица: ' + unit);
  const sep = opts.sep ?? ',', sign = mm < 0 ? '−' : '', a = Math.abs(mm);
  const sfx = opts.suffix ? (UNIT_LABELS[opts.lang || 'ru'] || UNIT_LABELS.ru)[unit] : '';
  if (unit === 'ftin' || unit === 'infrac') {
    const den = opts.frac || u.frac, inches = Math.round(a / 25.4 * den) / den;
    if (unit === 'infrac') return sign + inchFrac(inches, den).text + '″';
    const ft = Math.floor(inches / 12 + 1e-9), rest = inches - ft * 12;
    return sign + ft + '′ ' + inchFrac(rest, den).text + '″';
  }
  const dec = opts.dec ?? u.dec, tail = sfx ? (sfx === '″' || sfx === '′' ? sfx : ' ' + sfx) : '';
  let s = (a / u.k).toFixed(dec);
  if (opts.trim !== false && dec > 0) s = s.replace(/\.?0+$/, '');
  if (/^0(\.0*)?$/.test(s)) return '0' + tail;   /* без «−0» */
  return sign + s.replace('.', sep) + tail;
}

/* строка → мм; unit — единица по умолчанию для числа без подписи. NaN, если не разобрать.
   Понимает: «1250», «1,25 м», «125 см», «5' 3 1/2"», «5′3″», «63 1/2″», «2 ft», «1/2"». */
function parseLen(str, unit = 'mm') {
  if (typeof str !== 'string') return NaN;
  let s = str.trim().replace(/[−–]/g, '-').replace(/,/g, '.').replace(/\s+/g, ' ');
  if (!s) return NaN;
  const num = x => {
    const m = x.trim().match(/^(-?\d+(?:\.\d+)?)?(?:\s*(\d+)\/(\d+))?$/);
    if (!m || (m[1] === undefined && m[2] === undefined)) return NaN;
    const whole = m[1] !== undefined ? parseFloat(m[1]) : 0, f = m[2] !== undefined ? +m[2] / +m[3] : 0;
    return whole < 0 || Object.is(whole, -0) ? whole - f : whole + f;
  };
  const fi = s.match(/^(-?\d+(?:\.\d+)?)\s*(?:'|′|ft)\s*(.*?)\s*(?:"|″|in)?$/);
  if (fi) {
    const ft = parseFloat(fi[1]), rest = fi[2] ? num(fi[2]) : 0;
    if (!Number.isFinite(rest)) return NaN;
    return (ft * 12 + (ft < 0 ? -rest : rest)) * 25.4;
  }
  const sfx = s.match(/^(.*?)\s*(мм|mm|см|cm|м|m|"|″|in|yd|ярд)$/i);
  if (sfx) {
    const v = num(sfx[1]); if (!Number.isFinite(v)) return NaN;
    const k = { 'мм': 1, mm: 1, 'см': 10, cm: 10, 'м': 1000, m: 1000, '"': 25.4, '″': 25.4, in: 25.4, yd: 914.4, 'ярд': 914.4 }[sfx[2].toLowerCase()];
    return v * k;
  }
  const v = num(s); if (!Number.isFinite(v)) return NaN;
  const u = UNITS[unit]; if (!u) throw new Error('неизвестная единица: ' + unit);
  return v * u.k;
}
