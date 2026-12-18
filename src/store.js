// Store global : état, persistance locale (localStorage), annuler/rétablir
import { useSyncExternalStore } from 'react';
import { ymd, todayYmd, addDays, parseYmd, toDT, diffDays } from './dates.js';

const KEY = 'daylo.v1';
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const now = () => new Date().toISOString();

export const TAG_COLORS = ['#e5484d', '#f76b15', '#ffc53d', '#46a758', '#12a594', '#0090ff', '#6e56cf', '#d6409f', '#8d8d8d'];
export const EVENT_COLORS = ['#e5484d', '#f76b15', '#ffb224', '#46a758', '#0090ff', '#6e56cf', '#d6409f', '#6f6e77'];
export const COVERS = [
  'linear-gradient(120deg,#ff5f6d,#ffc371)', 'linear-gradient(120deg,#e5484d,#ff9a8b 60%,#ffd1c1)',
  'linear-gradient(120deg,#4facfe,#00f2fe)', 'linear-gradient(120deg,#43e97b,#38f9d7)',
  'linear-gradient(120deg,#a18cd1,#fbc2eb)', 'linear-gradient(120deg,#f6d365,#fda085)',
  'linear-gradient(120deg,#30cfd0,#330867)', 'linear-gradient(120deg,#232526,#414345)',
];

const defaultSettings = {
  theme: 'system', // system | light | dark
  accent: '#e5484d',
  firstDay: 1,
  timeFormat: '24',
  workStart: 8,
  workEnd: 19,
  calendarView: 'week',
  defaultEventMin: 60,
  sound: true,
  notifications: true,
  showDueTasksInCalendar: true,
  eveningReview: true,
  aiModel: 'claude-opus-5-5',
  name: '',
  onboarded: false,
  tourDone: false,
  wallpaper: 'aurora',
  voiceModel: 'small',
  aiProvider: 'auto',
  ccModel: 'sonnet',
  ccPath: '',
  voiceReplies: true,
  voiceContinuous: true,
  voiceName: '',
  glass: true,
  sidebarCollapsed: false,
  rightRail: true,
};

function emptyState() {
  return {
    items: {},
    folders: [],
    tags: [],
    views: [],
    chats: [],
    settings: { ...defaultSettings },
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return { ...emptyState(), ...s, settings: { ...defaultSettings, ...(s.settings || {}) } };
  } catch { return null; }
}

let state = load() || emptyState();
const listeners = new Set();
let undoStack = [];
let redoStack = [];
let saveTimer = null;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.error(e); } }, 150);
}
function emit() { listeners.forEach((l) => l()); }

export function getState() { return state; }
export function subscribe(l) { listeners.add(l); return () => listeners.delete(l); }
export function useStore(sel = (s) => s) { return sel(useSyncExternalStore(subscribe, getState)); }

/** Applique une modification immuable. `undoable` enregistre un instantané. */
export function setState(fn, undoable = true) {
  if (undoable) { undoStack.push(state); if (undoStack.length > 80) undoStack.shift(); redoStack = []; }
  state = fn(state);
  persist();
  emit();
}
export function undo() { if (!undoStack.length) return false; redoStack.push(state); state = undoStack.pop(); persist(); emit(); return true; }
export function redo() { if (!redoStack.length) return false; undoStack.push(state); state = redoStack.pop(); persist(); emit(); return true; }

// ---------- Items ----------
export function blankItem(kind, data = {}) {
  const base = {
    id: uid(), kind, title: '', createdAt: now(), updatedAt: now(), deletedAt: null,
    favorite: false, folderId: null, tags: [], blocks: [], icon: null, cover: null, inbox: false,
  };
  if (kind === 'task') Object.assign(base, { done: false, doneAt: null, due: null, time: null, plan: null, priority: 0, status: 'todo', waitUntil: null, reminder: null, duration: null, location: '', parentId: null, order: Date.now(), notified: false });
  if (kind === 'event') {
    const s = new Date(); s.setMinutes(0, 0, 0); s.setHours(s.getHours() + 1);
    Object.assign(base, { start: toDT(s), end: toDT(new Date(s.getTime() + 3600000)), allDay: false, location: '', color: null, reminderMin: 10, url: '', notified: false });
  }
  if (kind === 'habit') Object.assign(base, { repeat: { freq: 'daily', days: [0, 1, 2, 3, 4, 5, 6] }, time: null, reminder: false, completions: {}, startDate: todayYmd(), target: 1, priority: 0 });
  if (kind === 'note') Object.assign(base, { date: null, pinned: false });
  return { ...base, ...data };
}

export function addItem(kind, data = {}) {
  const item = blankItem(kind, data);
  if (kind === 'task' && !item.due && !item.plan && !item.folderId && !item.parentId && data.inbox !== false) item.inbox = true;
  setState((s) => ({ ...s, items: { ...s.items, [item.id]: item } }));
  return item;
}
export function updateItem(id, patch, undoable = true) {
  setState((s) => {
    const it = s.items[id]; if (!it) return s;
    const p = typeof patch === 'function' ? patch(it) : patch;
    const next = { ...it, ...p, updatedAt: now() };
    if (next.kind === 'task' && (next.due || next.plan || next.folderId)) next.inbox = false;
    return { ...s, items: { ...s.items, [id]: next } };
  }, undoable);
}
export function trashItem(id) {
  setState((s) => {
    const items = { ...s.items };
    const t = now();
    const rm = (x) => { items[x] = { ...items[x], deletedAt: t }; Object.values(items).filter((c) => c.parentId === x && !c.deletedAt).forEach((c) => rm(c.id)); };
    if (items[id]) rm(id);
    return { ...s, items };
  });
}
export function restoreItem(id) {
  setState((s) => {
    const items = { ...s.items };
    const t = items[id]?.deletedAt;
    Object.values(items).forEach((c) => { if (c.id === id || (c.deletedAt === t && c.parentId === id)) items[c.id] = { ...c, deletedAt: null }; });
    return { ...s, items };
  });
}
export function purgeItem(id) { setState((s) => { const items = { ...s.items }; delete items[id]; return { ...s, items }; }); }
export function emptyTrash() { setState((s) => { const items = {}; Object.values(s.items).forEach((i) => { if (!i.deletedAt) items[i.id] = i; }); return { ...s, items }; }); }

export function duplicateItem(id) {
  const s = getState(); const src = s.items[id]; if (!src) return null;
  const copy = { ...structuredClone(src), id: uid(), title: src.title + ' (copie)', createdAt: now(), updatedAt: now(), done: false, doneAt: null };
  const subs = Object.values(s.items).filter((c) => c.parentId === id && !c.deletedAt).map((c) => ({ ...structuredClone(c), id: uid(), parentId: copy.id }));
  setState((st) => { const items = { ...st.items, [copy.id]: copy }; subs.forEach((c) => (items[c.id] = c)); return { ...st, items }; });
  return copy;
}

export function convertItem(id, kind) {
  const it = getState().items[id]; if (!it || it.kind === kind) return;
  const fresh = blankItem(kind, {});
  const keep = { id: it.id, title: it.title, createdAt: it.createdAt, favorite: it.favorite, folderId: it.folderId, tags: it.tags, blocks: it.blocks, icon: it.icon, cover: it.cover };
  if (kind === 'event') {
    const d = it.due || todayYmd(); const t = it.time || '09:00';
    keep.start = `${d}T${t}`; const e = new Date(parseYmd(d)); const [h, m] = t.split(':').map(Number); e.setHours(h, m + (it.duration || 60)); keep.end = toDT(e);
  }
  if (kind === 'task' && it.kind === 'event') { keep.due = it.start.slice(0, 10); keep.time = it.allDay ? null : it.start.slice(11, 16); }
  if (kind === 'note' && it.kind !== 'note') keep.blocks = it.blocks;
  setState((s) => ({ ...s, items: { ...s.items, [id]: { ...fresh, ...keep, kind, updatedAt: now() } } }));
}

// Tâches & habitudes
let audioCtx = null;
export function playDone() {
  if (!getState().settings.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime;
    [880, 1320].forEach((f, i) => {
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.0001, t + i * 0.07); g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.07 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.25);
      o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.3);
    });
  } catch {}
}
export function toggleTask(id) {
  const it = getState().items[id]; if (!it) return;
  const done = !it.done;
  if (done) playDone();
  updateItem(id, { done, doneAt: done ? now() : null, status: done ? 'todo' : it.status });
}
export function habitDueOn(h, day) {
  if (!h || h.deletedAt) return false;
  if (h.startDate && day < h.startDate) return false;
  const wd = parseYmd(day).getDay();
  return (h.repeat?.days || [0, 1, 2, 3, 4, 5, 6]).includes(wd);
}
export function toggleHabit(id, day = todayYmd()) {
  const h = getState().items[id]; if (!h) return;
  const c = { ...(h.completions || {}) };
  if (c[day]) delete c[day]; else { c[day] = true; playDone(); }
  updateItem(id, { completions: c });
}
export function habitStreak(h, upTo = todayYmd()) {
  let streak = 0; let d = parseYmd(upTo);
  if (!h.completions?.[upTo]) d = addDays(d, -1);
  for (let i = 0; i < 1000; i++) {
    const k = ymd(d);
    if (h.startDate && k < h.startDate) break;
    if (habitDueOn(h, k)) { if (h.completions?.[k]) streak++; else break; }
    d = addDays(d, -1);
  }
  return streak;
}
export function habitBest(h) {
  const keys = Object.keys(h.completions || {}).sort(); if (!keys.length) return 0;
  let best = 0, cur = 0; let d = parseYmd(h.startDate || keys[0]); const end = parseYmd(todayYmd());
  while (d <= end) { const k = ymd(d); if (habitDueOn(h, k)) { if (h.completions[k]) { cur++; best = Math.max(best, cur); } else if (k !== todayYmd()) cur = 0; } d = addDays(d, 1); }
  return best;
}
export function habitRate(h, days = 30) {
  let due = 0, done = 0;
  for (let i = 0; i < days; i++) { const k = ymd(addDays(new Date(), -i)); if (habitDueOn(h, k)) { due++; if (h.completions?.[k]) done++; } }
  return due ? Math.round((done / due) * 100) : 0;
}

// Dossiers / tags / vues
export function addFolder(name, color = null) { const f = { id: uid(), name, color, icon: null, favorite: false }; setState((s) => ({ ...s, folders: [...s.folders, f] })); return f; }
export function updateFolder(id, patch) { setState((s) => ({ ...s, folders: s.folders.map((f) => (f.id === id ? { ...f, ...patch } : f)) })); }
export function deleteFolder(id) { setState((s) => ({ ...s, folders: s.folders.filter((f) => f.id !== id), items: Object.fromEntries(Object.entries(s.items).map(([k, v]) => [k, v.folderId === id ? { ...v, folderId: null } : v])) })); }
export function addTag(name, color) { const exists = getState().tags.find((t) => t.name.toLowerCase() === name.toLowerCase()); if (exists) return exists; const t = { id: uid(), name, color: color || TAG_COLORS[getState().tags.length % TAG_COLORS.length], favorite: false }; setState((s) => ({ ...s, tags: [...s.tags, t] })); return t; }
export function updateTag(id, patch) { setState((s) => ({ ...s, tags: s.tags.map((t) => (t.id === id ? { ...t, ...patch } : t)) })); }
export function deleteTag(id) { setState((s) => ({ ...s, tags: s.tags.filter((t) => t.id !== id), items: Object.fromEntries(Object.entries(s.items).map(([k, v]) => [k, v.tags?.includes(id) ? { ...v, tags: v.tags.filter((x) => x !== id) } : v])) })); }
export function addView(v) { const view = { id: uid(), name: 'Nouvelle vue', icon: '◎', kinds: ['task'], filter: {}, layout: 'list', group: 'none', sort: 'due', ...v }; setState((s) => ({ ...s, views: [...s.views, view] })); return view; }
export function updateView(id, patch) { setState((s) => ({ ...s, views: s.views.map((v) => (v.id === id ? { ...v, ...patch } : v)) })); }
export function deleteView(id) { setState((s) => ({ ...s, views: s.views.filter((v) => v.id !== id) })); }
export function setSettings(patch) { setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }), false); }

// Sélecteurs
export const alive = (s) => Object.values(s.items).filter((i) => !i.deletedAt);
export const tasksOf = (s) => alive(s).filter((i) => i.kind === 'task');
export const eventsOf = (s) => alive(s).filter((i) => i.kind === 'event');
export const notesOf = (s) => alive(s).filter((i) => i.kind === 'note');
export const habitsOf = (s) => alive(s).filter((i) => i.kind === 'habit');
export const subtasksOf = (s, id) => alive(s).filter((i) => i.parentId === id).sort((a, b) => a.order - b.order);

export function isOverdue(t) { return t.kind === 'task' && !t.done && t.due && t.due < todayYmd(); }
export function eventsOnDay(s, day) {
  return eventsOf(s).filter((e) => { const a = e.start.slice(0, 10); const b = (e.end || e.start).slice(0, 10); return a <= day && day <= b; })
    .sort((a, b) => a.start.localeCompare(b.start));
}
export function tasksOnDay(s, day) { return tasksOf(s).filter((t) => !t.parentId && t.due === day).sort(sortTasks); }
export function sortTasks(a, b) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const ta = a.time || '99', tb = b.time || '99';
  if (ta !== tb) return ta.localeCompare(tb);
  if (a.priority !== b.priority) return b.priority - a.priority;
  return (a.order || 0) - (b.order || 0);
}
export function countdown(t) {
  if (!t.due || t.done) return null;
  const n = diffDays(t.due, todayYmd());
  if (n < 0) return `${-n} j de retard`;
  if (n === 0) return null;
  return `${n} j restants`;
}

// Import / export
export function exportJSON() { return JSON.stringify({ app: 'Daylo', version: 1, exportedAt: now(), ...state }, null, 2); }
export function importJSON(text) {
  const d = JSON.parse(text);
  if (!d || typeof d !== 'object' || !d.items) throw new Error('Fichier non reconnu');
  setState(() => ({ ...emptyState(), items: d.items, folders: d.folders || [], tags: d.tags || [], views: d.views || [], chats: d.chats || [], settings: { ...defaultSettings, ...(d.settings || {}) } }));
}
export function exportCSV() {
  const s = getState();
  const rows = [['type', 'titre', 'date', 'heure', 'fin', 'terminé', 'priorité', 'dossier', 'tags', 'note']];
  const fname = (id) => s.folders.find((f) => f.id === id)?.name || '';
  const tnames = (ids) => (ids || []).map((id) => s.tags.find((t) => t.id === id)?.name).filter(Boolean).join(' ');
  alive(s).forEach((i) => {
    const note = (i.blocks || []).map((b) => (b.html || '').replace(/<[^>]+>/g, '')).join(' / ');
    rows.push([i.kind, i.title, i.due || i.start?.slice(0, 10) || i.date || '', i.time || i.start?.slice(11, 16) || '', i.end || '', i.done ? 'oui' : '', i.priority || '', fname(i.folderId), tnames(i.tags), note]);
  });
  return rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
}
export function resetAll() { setState(() => ({ ...emptyState(), settings: { ...getState().settings } })); }

// Contenu d'exemple
export function loadSample() {
  const T = todayYmd(); const d = (n) => ymd(addDays(new Date(), n));
  const work = { id: uid(), name: 'Travail', color: '#0090ff', sample: true }; const perso = { id: uid(), name: 'Personnel', color: '#46a758', sample: true };
  const tWork = { id: uid(), name: 'Travail', color: '#0090ff', sample: true }; const tHealth = { id: uid(), name: 'Santé', color: '#46a758', sample: true }; const tIdeas = { id: uid(), name: 'Idées', color: '#6e56cf', sample: true };
  const items = {};
  const put = (kind, data) => { const it = blankItem(kind, { sample: true, ...data }); items[it.id] = it; return it; };
  const b = (type, html, extra = {}) => ({ id: uid(), type, html, ...extra });
  put('note', { title: 'Bienvenue dans Daylo', icon: '👋', favorite: true, cover: COVERS[1], blocks: [
    b('h1', 'Votre journée, joliment connectée.'),
    b('p', 'Daylo réunit vos <b>tâches</b>, votre <b>calendrier</b>, vos <b>notes</b> et vos <b>habitudes</b> au même endroit.'),
    b('h2', 'Pour bien démarrer'),
    b('todo', 'Appuyez sur <b>Ctrl+K</b> pour tout rechercher', { checked: false }),
    b('todo', 'Tapez « demain 10h réunion avec Anna #travail » dans la barre du haut', { checked: false }),
    b('todo', 'Tapez <b>/</b> dans une note pour insérer un bloc', { checked: false }),
    b('quote', 'Astuce : Alt+Espace ouvre l’ajout rapide depuis n’importe quelle application Windows.'),
  ] });
  put('note', { title: 'Week-end à Lisbonne', icon: '📍', cover: COVERS[0], tags: [tIdeas.id], folderId: perso.id, blocks: [
    b('h2', 'Avant de partir'), b('todo', 'Enregistrement en ligne', { checked: false }), b('todo', 'Imprimer la réservation d’hôtel', { checked: false }), b('todo', 'Assurance voyage', { checked: true }),
    b('h2', 'Itinéraire'), b('ul', 'Belém et ses pastéis'), b('ul', 'Alfama au coucher du soleil'), b('ul', 'LX Factory'),
  ] });
  put('note', { title: 'Idées d’applications', icon: '💡', tags: [tIdeas.id], blocks: [b('p', 'Une appli qui planifie ma journée toute seule…')] });
  put('note', { title: 'Lancement produit', icon: '🚀', folderId: work.id, tags: [tWork.id], blocks: [b('h2', 'Objectifs'), b('ol', 'Finaliser la page d’accueil'), b('ol', 'Préparer le communiqué')] });
  put('task', { title: 'Répondre à Anna à propos du kickoff', due: T, time: '16:00', tags: [tWork.id], folderId: work.id, priority: 2 });
  put('task', { title: 'Relire la pull request de Marc', due: T, time: '17:00', tags: [tWork.id], status: 'progress', priority: 1 });
  put('task', { title: 'Faire les courses pour le dîner', due: T, done: true, doneAt: now() });
  put('task', { title: 'Renouveler l’assurance auto', due: d(1), time: '15:00', priority: 3 });
  put('task', { title: 'Envoyer le rapport T3 aux finances', due: d(-1), tags: [tWork.id], folderId: work.id });
  put('task', { title: 'Récupérer le pressing', due: d(2) });
  put('task', { title: 'Lire le bilan de l’année dernière', inbox: true });
  put('task', { title: 'Planifier les vacances d’été', plan: 'month', due: T });
  put('task', { title: 'Apprendre le portugais', plan: 'someday' });
  const parent = put('task', { title: 'Préparer la présentation', due: d(3), folderId: work.id, tags: [tWork.id] });
  put('task', { title: 'Plan des slides', parentId: parent.id, done: true });
  put('task', { title: 'Graphiques des ventes', parentId: parent.id });
  const ev = (title, day, s, e, color, extra = {}) => put('event', { title, start: `${day}T${s}`, end: `${day}T${e}`, color, ...extra });
  ev('Revue design · Anna', T, '10:00', '11:00', '#e5484d', { tags: [tWork.id], url: 'https://meet.google.com/' });
  ev('Dîner avec Pierre', T, '19:30', '21:30', '#d6409f');
  ev('Course matinale', d(1), '07:30', '08:15', '#46a758', { tags: [tHealth.id] });
  ev('Déjeuner d’équipe', d(2), '12:30', '13:30', '#0090ff');
  ev('Point hebdo', d(3), '09:30', '10:00', '#6e56cf');
  const h1 = put('habit', { title: 'Pompes ×100', time: '07:30', tags: [tHealth.id], startDate: d(-20) });
  const h2 = put('habit', { title: 'Lire 20 minutes', startDate: d(-20) });
  const h3 = put('habit', { title: 'Méditer', repeat: { freq: 'weekly', days: [1, 2, 3, 4, 5] }, startDate: d(-20) });
  for (let i = 1; i <= 20; i++) { if (i % 6) h1.completions[d(-i)] = true; if (i % 3) h2.completions[d(-i)] = true; if (i % 2) h3.completions[d(-i)] = true; }
  setState((s) => ({ ...s, items: { ...s.items, ...items }, folders: [...s.folders, work, perso], tags: [...s.tags, tWork, tHealth, tIdeas] }), false);
}

export function hasSample(s = state) { return Object.values(s.items).some((v) => v.sample) || s.folders.some((f) => f.sample) || s.tags.some((t) => t.sample); }

/** Retire le contenu d'exemple (éléments, dossiers et tags d'exemple non utilisés par vos propres éléments). */
function withoutSample(s, legacyNames = false) {
  const items = Object.fromEntries(Object.entries(s.items).filter(([, v]) => !v.sample));
  const used = new Set(); const usedF = new Set();
  Object.values(items).forEach((i) => { (i.tags || []).forEach((t) => used.add(t)); if (i.folderId) usedF.add(i.folderId); });
  const LEGACY_F = ['Travail', 'Personnel']; const LEGACY_T = ['Travail', 'Santé', 'Idées'];
  const isSampleF = (f) => f.sample || (legacyNames && LEGACY_F.includes(f.name));
  const isSampleT = (t) => t.sample || (legacyNames && LEGACY_T.includes(t.name));
  const folders = s.folders.filter((f) => !isSampleF(f) || usedF.has(f.id));
  const tags = s.tags.filter((t) => !isSampleT(t) || used.has(t.id));
  const fIds = new Set(folders.map((f) => f.id)); const tIds = new Set(tags.map((t) => t.id));
  for (const [id, it] of Object.entries(items)) {
    const nt = (it.tags || []).filter((t) => tIds.has(t)); const nf = it.folderId && !fIds.has(it.folderId) ? null : it.folderId;
    if (nt.length !== (it.tags || []).length || nf !== it.folderId) items[id] = { ...it, tags: nt, folderId: nf };
  }
  return { ...s, items, folders, tags };
}
export function removeSample() { setState((s) => withoutSample(s), false); }

// Migration : les versions précédentes chargeaient l'exemple sans visite guidée → on nettoie une fois.
if (state.settings.onboarded && !state.settings.tourDone && !state.settings._cleaned) {
  const hadSample = Object.values(state.items).some((v) => v.sample);
  state = { ...(hadSample ? withoutSample(state, true) : state), settings: { ...state.settings, _cleaned: true } };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}
