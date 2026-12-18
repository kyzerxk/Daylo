// Utilitaires de dates (heure locale)
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { if (!s) return null; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const parseDT = (s) => { if (!s) return null; const [a, b = '00:00'] = s.split('T'); const d = parseYmd(a); const [h, mi] = b.split(':').map(Number); d.setHours(h || 0, mi || 0, 0, 0); return d; };
export const toDT = (d) => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const addMinutes = (d, n) => new Date(d.getTime() + n * 60000);
export const addMonths = (d, n) => { const x = new Date(d); x.setDate(1); x.setMonth(x.getMonth() + n); return x; };
export const todayYmd = () => ymd(new Date());
export const sameDay = (a, b) => ymd(a) === ymd(b);
export const diffDays = (a, b) => Math.round((parseYmd(typeof a === 'string' ? a : ymd(a)) - parseYmd(typeof b === 'string' ? b : ymd(b))) / 86400000);
export const startOfWeek = (d, firstDay = 1) => { const x = new Date(d); x.setHours(0, 0, 0, 0); const diff = (x.getDay() - firstDay + 7) % 7; return addDays(x, -diff); };
export const endOfWeek = (d, firstDay = 1) => addDays(startOfWeek(d, firstDay), 6);
export const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
export const endOfMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
export const minutesOf = (hhmm) => { if (!hhmm) return null; const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const hhmm = (mins) => `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;

const L = 'fr-FR';
export const fmt = {
  weekdayShort: (d) => new Intl.DateTimeFormat(L, { weekday: 'short' }).format(d).replace('.', ''),
  weekdayLong: (d) => new Intl.DateTimeFormat(L, { weekday: 'long' }).format(d),
  dayMonth: (d) => new Intl.DateTimeFormat(L, { day: 'numeric', month: 'short' }).format(d).replace('.', ''),
  long: (d) => new Intl.DateTimeFormat(L, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d),
  monthYear: (d) => new Intl.DateTimeFormat(L, { month: 'long', year: 'numeric' }).format(d),
  month: (d) => new Intl.DateTimeFormat(L, { month: 'long' }).format(d),
  short: (d) => new Intl.DateTimeFormat(L, { weekday: 'short', day: 'numeric', month: 'short' }).format(d).replace(/\./g, ''),
};
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function relDay(s) {
  if (!s) return '';
  const n = diffDays(s, todayYmd());
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  if (n === -1) return 'Hier';
  if (n > 1 && n < 7) return cap(fmt.weekdayLong(parseYmd(s)));
  return cap(fmt.short(parseYmd(s)));
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Bonne nuit';
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bon après-midi';
  return 'Bonsoir';
}
