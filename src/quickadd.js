// Ajout rapide en langage naturel (français + anglais)
// Ex. : « demain 10h réunion avec Anna #travail !2 », « chaque lundi sport 7h », « note idées $Perso »
import { ymd, addDays, addMinutes, toDT, parseYmd, pad, startOfWeek, endOfMonth } from './dates.js';
import { getState } from './store.js';

const WD = {
  dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  dim: 0, lun: 1, mar: 2, mer: 3, jeu: 4, ven: 5, sam: 6, sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};
const MONTHS = {
  janvier: 0, février: 1, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5, juillet: 6, août: 7, aout: 7, septembre: 8, octobre: 9, novembre: 10, décembre: 11, decembre: 11,
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
  janv: 0, févr: 1, fev: 1, avr: 3, juil: 6, sept: 8, oct: 9, nov: 10, déc: 11, dec: 11, jan: 0, feb: 1, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8,
};
const WDK = Object.keys(WD).sort((a, b) => b.length - a.length).join('|');
const MK = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');

const EVENT_WORDS = /\b(réunion|reunion|rdv|rendez-vous|meeting|call|appel|déjeuner|dejeuner|dîner|diner|lunch|dinner|visio|entretien|cours|séance|seance|anniversaire|fête|fete|concert|vol|flight)\b/i;

function nextWeekday(wd, from = new Date(), forceNext = false) {
  const d = new Date(from); d.setHours(0, 0, 0, 0);
  let diff = (wd - d.getDay() + 7) % 7;
  if (diff === 0 || forceNext) diff = diff === 0 ? 7 : diff;
  return addDays(d, diff);
}

export function parseQuick(input) {
  let text = ` ${input} `;
  const marks = [];
  const take = (re, fn) => {
    const m = text.match(re);
    if (!m) return null;
    marks.push(m[0].trim());
    const r = fn(m);
    text = text.replace(m[0], ' ');
    return r ?? true;
  };
  const r = { kind: null, title: '', due: null, time: null, endTime: null, plan: null, priority: 0, tags: [], folder: null, repeat: null, durationMin: null, reminder: null, marks };

  // Préfixes de type
  take(/^\s*(tâche|tache|task|todo|t:)\s+/i, () => (r.kind = 'task'));
  if (!r.kind) take(/^\s*(événement|evenement|évènement|event|évé|e:)\s+/i, () => (r.kind = 'event'));
  if (!r.kind) take(/^\s*(note|n:)\s+/i, () => (r.kind = 'note'));
  if (!r.kind) take(/^\s*(habitude|habit|h:)\s+/i, () => (r.kind = 'habit'));

  // Tags, dossier, priorité
  for (let i = 0; i < 8; i++) { if (!take(/\s#([\p{L}\p{N}_-]+)/u, (m) => r.tags.push(m[1]))) break; }
  take(/\s\$([\p{L}\p{N}_-]+)/u, (m) => (r.folder = m[1]));
  take(/\s(!{1,3})(?=\s)/, (m) => (r.priority = m[1].length));
  take(/\s!([1-3])\b/, (m) => (r.priority = Number(m[1])));
  take(/\s(urgent|important)\b/i, (m) => (r.priority = m[1].toLowerCase() === 'urgent' ? 3 : 2));

  // Répétition → habitude
  take(new RegExp(`\\s(?:chaque|tous les|every)\\s+(${WDK})s?\\b`, 'i'), (m) => (r.repeat = { freq: 'weekly', days: [WD[m[1].toLowerCase()]] }));
  if (!r.repeat) take(/\s(?:chaque jour|tous les jours|quotidien(?:nement)?|every ?day|daily)\b/i, () => (r.repeat = { freq: 'daily', days: [0, 1, 2, 3, 4, 5, 6] }));
  if (!r.repeat) take(/\s(?:en semaine|les jours ouvrés|every weekday|weekdays)\b/i, () => (r.repeat = { freq: 'weekly', days: [1, 2, 3, 4, 5] }));
  if (!r.repeat) take(/\s(?:le week-end|chaque week-end|every weekend|weekends)\b/i, () => (r.repeat = { freq: 'weekly', days: [0, 6] }));

  // Durée « pendant 2h », « for 30min »
  take(/\s(?:pendant|durant|for)\s+(\d+(?:[.,]\d+)?)\s*(h|heures?|hours?|min|minutes?|m)\b/i, (m) => { const n = parseFloat(m[1].replace(',', '.')); r.durationMin = /^h/i.test(m[2]) ? Math.round(n * 60) : Math.round(n); });

  // Rappel « rappel 15 min avant »
  take(/\s(?:rappel|remind(?:er)?)\s+(\d+)\s*(min|h)\s*(?:avant|before)?\b/i, (m) => (r.reminder = Number(m[1]) * (m[2].toLowerCase() === 'h' ? 60 : 1)));

  // Plages horaires « de 10h à 11h30 » / « 10:00-11:00 »
  const T = '(\\d{1,2})(?:[h:](\\d{2})?|\\s?(am|pm))';
  const toTime = (h, m, ap) => { let H = Number(h); if (ap) { if (ap.toLowerCase() === 'pm' && H < 12) H += 12; if (ap.toLowerCase() === 'am' && H === 12) H = 0; } if (H > 23) return null; return `${pad(H)}:${pad(Number(m || 0))}`; };
  take(new RegExp(`\\s(?:de\\s+|from\\s+)?${T}\\s*(?:-|à|a|to|–)\\s*${T}(?=\\s)`, 'i'), (m) => { r.time = toTime(m[1], m[2], m[3]); r.endTime = toTime(m[4], m[5], m[6]); });
  if (!r.time) take(new RegExp(`\\s(?:à|a|at|vers|@)?\\s*${T}(?=\\s)`, 'i'), (m) => { r.time = toTime(m[1], m[2], m[3]); });
  if (!r.time) take(/\s(midi|noon)\b/i, () => (r.time = '12:00'));
  if (!r.time) take(/\s(ce soir|tonight)\b/i, () => { r.time = '19:00'; r.due = ymd(); });
  if (!r.time) take(/\s(ce matin|this morning)\b/i, () => { r.time = '09:00'; r.due = ymd(); });

  // Dates
  const today = new Date(); today.setHours(0, 0, 0, 0);
  take(/\s(aujourd'hui|aujourd’hui|auj|today|tdy)\b/i, () => (r.due = ymd(today)));
  if (!r.due) take(/\s(après-demain|apres-demain|après demain|day after tomorrow)\b/i, () => (r.due = ymd(addDays(today, 2))));
  if (!r.due) take(/\s(demain|tomorrow|tmr|dem)\b/i, () => (r.due = ymd(addDays(today, 1))));
  if (!r.due) take(/\s(hier|yesterday)\b/i, () => (r.due = ymd(addDays(today, -1))));
  if (!r.due) take(/\s(?:dans|in)\s+(\d+)\s*(jours?|days?|semaines?|weeks?|mois|months?)\b/i, (m) => { const n = Number(m[1]); const u = m[2].toLowerCase(); let d = today; if (/^j|^d/.test(u)) d = addDays(today, n); else if (/^s|^w/.test(u)) d = addDays(today, 7 * n); else { d = new Date(today); d.setMonth(d.getMonth() + n); } r.due = ymd(d); });
  if (!r.due) take(new RegExp(`\\s(?:(?:ce|cette|le|this|on)\\s+)?(prochain(?:e)?\\s+|next\\s+)?(${WDK})(\\s+prochain(?:e)?)?(?=\\s)`, 'i'), (m) => { r.due = ymd(nextWeekday(WD[m[2].toLowerCase()], today, !!(m[1] || m[3]))); });
  if (!r.due) take(new RegExp(`\\s(?:le\\s+|on\\s+)?(\\d{1,2})(?:er)?\\s+(${MK})\\.?(?:\\s+(\\d{4}))?(?=\\s)`, 'i'), (m) => { let d = new Date(m[3] ? Number(m[3]) : today.getFullYear(), MONTHS[m[2].toLowerCase()], Number(m[1])); if (!m[3] && d < today) d.setFullYear(d.getFullYear() + 1); r.due = ymd(d); });
  if (!r.due) take(new RegExp(`\\s(${MK})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?=\\s)`, 'i'), (m) => { let d = new Date(today.getFullYear(), MONTHS[m[1].toLowerCase()], Number(m[2])); if (d < today) d.setFullYear(d.getFullYear() + 1); r.due = ymd(d); });
  if (!r.due) take(/\s(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?(?=\s)/, (m) => { let y = m[3] ? Number(m[3]) : today.getFullYear(); if (y < 100) y += 2000; let d = new Date(y, Number(m[2]) - 1, Number(m[1])); if (!m[3] && d < today) d.setFullYear(d.getFullYear() + 1); if (!isNaN(d)) r.due = ymd(d); });
  if (!r.due) take(/\s(\d{4})-(\d{2})-(\d{2})(?=\s)/, (m) => (r.due = `${m[1]}-${m[2]}-${m[3]}`));
  if (!r.due) take(/\s(?:le\s+)(\d{1,2})(?:er)?(?=\s)/i, (m) => { let d = new Date(today.getFullYear(), today.getMonth(), Number(m[1])); if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, Number(m[1])); r.due = ymd(d); });
  // Périodes
  if (!r.due) take(/\s(cette semaine|this week)\b/i, () => { r.plan = 'week'; r.due = ymd(startOfWeek(today, getState().settings.firstDay)); });
  if (!r.due && !r.plan) take(/\s(la semaine prochaine|semaine prochaine|next week)\b/i, () => { r.plan = 'week'; r.due = ymd(addDays(startOfWeek(today, getState().settings.firstDay), 7)); });
  if (!r.due && !r.plan) take(/\s(ce mois-ci|ce mois|this month)\b/i, () => { r.plan = 'month'; r.due = ymd(new Date(today.getFullYear(), today.getMonth(), 1)); });
  if (!r.due && !r.plan) take(/\s(le mois prochain|mois prochain|next month)\b/i, () => { r.plan = 'month'; r.due = ymd(new Date(today.getFullYear(), today.getMonth() + 1, 1)); });
  if (!r.due && !r.plan) take(/\s(un jour|un de ces jours|plus tard|someday|some day|later)\b/i, () => (r.plan = 'someday'));
  if (!r.due && !r.plan) take(/\s(ce week-end|ce weekend|this weekend)\b/i, () => (r.due = ymd(nextWeekday(6, addDays(today, -1)))));

  r.dateSet = !!(r.due || r.plan);
  // Type
  if (!r.kind) {
    if (r.repeat) r.kind = 'habit';
    else if (r.endTime || r.durationMin || (r.time && EVENT_WORDS.test(input))) r.kind = 'event';
    else r.kind = 'task';
  }
  if (r.kind === 'event' && !r.due) r.due = ymd(today);
  if (r.time && !r.due && r.kind === 'task') {
    // heure seule : aujourd'hui si pas encore passée, sinon demain
    const [h, m] = r.time.split(':').map(Number); const n = new Date(); const t = new Date(); t.setHours(h, m, 0, 0);
    r.due = ymd(t > n ? today : addDays(today, 1));
  }
  r.title = text.replace(/\s+/g, ' ').trim().replace(/^(?:à|le|de)\s+/i, '');
  if (r.title) r.title = r.title[0].toUpperCase() + r.title.slice(1);
  return r;
}

/** Transforme le résultat d'analyse en données d'item prêtes à créer. */
export function toItemData(p, extra = {}) {
  const st = getState();
  const tagIds = p.tags.map((name) => {
    const t = st.tags.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return t ? t.id : { create: name };
  });
  const folder = p.folder ? st.folders.find((f) => f.name.toLowerCase() === p.folder.toLowerCase()) : null;
  const data = { title: p.title || 'Sans titre', folderId: folder?.id || extra.folderId || null, _tagSpecs: tagIds, _folderCreate: !folder && p.folder ? p.folder : null };
  if (p.kind === 'task') Object.assign(data, { due: p.due, time: p.time, plan: p.plan, priority: p.priority, duration: p.durationMin });
  if (p.kind === 'event') {
    const day = p.due || ymd(); const t = p.time || '09:00';
    const start = parseYmd(day); const [h, m] = t.split(':').map(Number); start.setHours(h, m, 0, 0);
    let end;
    if (p.endTime) { end = parseYmd(day); const [eh, em] = p.endTime.split(':').map(Number); end.setHours(eh, em, 0, 0); if (end <= start) end = addDays(end, 1); }
    else end = addMinutes(start, p.durationMin || st.settings.defaultEventMin || 60);
    Object.assign(data, { start: toDT(start), end: toDT(end), allDay: !p.time, reminderMin: p.reminder ?? 10 });
  }
  if (p.kind === 'habit') Object.assign(data, { repeat: p.repeat || { freq: 'daily', days: [0, 1, 2, 3, 4, 5, 6] }, time: p.time, startDate: p.due || ymd(), priority: p.priority });
  if (p.kind === 'note') Object.assign(data, { date: p.due || null, blocks: [] });
  return data;
}

export const KIND_LABEL = { task: 'Tâche', event: 'Événement', note: 'Note', habit: 'Habitude' };
export const endOfMonthYmd = (d) => ymd(endOfMonth(d));
