// Assistant « Lumi » : appelle Claude via le processus principal (clé chiffrée), avec outils sur les données locales.
import { getState, alive, addItem, updateItem, trashItem, toggleTask, toggleHabit, eventsOnDay, tasksOf, habitsOf, habitDueOn, isOverdue, addTag } from './store.js';
import { todayYmd, ymd, addDays, fmt, cap, parseYmd } from './dates.js';
import { createFromText, createParsed } from './actions.js';
import { parseQuick } from './quickadd.js';

const desk = typeof window !== 'undefined' ? window.daylo : null;

export const TOOLS = [
  {
    name: 'list_items',
    description: "Liste les éléments de l'utilisateur (tâches, événements, notes, habitudes). Filtre par type, plage de dates (AAAA-MM-JJ), texte, statut. Utilise-le avant de répondre sur le planning.",
    input_schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['task', 'event', 'note', 'habit', 'any'] },
        from: { type: 'string', description: 'Date de début incluse AAAA-MM-JJ' },
        to: { type: 'string', description: 'Date de fin incluse AAAA-MM-JJ' },
        query: { type: 'string' },
        include_done: { type: 'boolean' },
        overdue_only: { type: 'boolean' },
      },
      required: ['kind'],
    },
  },
  {
    name: 'create_task',
    description: "Crée une tâche. Pour une liste (courses, bagages, étapes…), crée UNE tâche titrée (ex. « Liste de courses ») avec chaque élément dans subtasks.",
    input_schema: { type: 'object', properties: { title: { type: 'string' }, due: { type: 'string', description: 'AAAA-MM-JJ' }, time: { type: 'string', description: 'HH:MM' }, priority: { type: 'integer', minimum: 0, maximum: 3 }, tags: { type: 'array', items: { type: 'string' } }, note: { type: 'string' }, subtasks: { type: 'array', items: { type: 'string' }, description: 'Éléments à cocher (sous-tâches)' } }, required: ['title'] },
  },
  {
    name: 'create_event',
    description: 'Crée un événement dans le calendrier.',
    input_schema: { type: 'object', properties: { title: { type: 'string' }, start: { type: 'string', description: 'AAAA-MM-JJTHH:MM' }, end: { type: 'string', description: 'AAAA-MM-JJTHH:MM' }, location: { type: 'string' }, all_day: { type: 'boolean' } }, required: ['title', 'start', 'end'] },
  },
  {
    name: 'create_note',
    description: 'Crée une note. Le contenu est en Markdown simple (titres #, listes -, cases - [ ]).',
    input_schema: { type: 'object', properties: { title: { type: 'string' }, markdown: { type: 'string' }, icon: { type: 'string', description: 'Un emoji' } }, required: ['title'] },
  },
  {
    name: 'create_habit',
    description: 'Crée une habitude récurrente. days = jours de la semaine 0 (dimanche) à 6 (samedi).',
    input_schema: { type: 'object', properties: { title: { type: 'string' }, days: { type: 'array', items: { type: 'integer' } }, time: { type: 'string' } }, required: ['title'] },
  },
  {
    name: 'update_item',
    description: "Modifie un élément existant par son id (titre, date, heure, priorité, début/fin d'événement, statut).",
    input_schema: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, due: { type: ['string', 'null'] }, time: { type: ['string', 'null'] }, priority: { type: 'integer' }, start: { type: 'string' }, end: { type: 'string' }, status: { type: 'string', enum: ['todo', 'progress', 'waiting'] } }, required: ['id'] },
  },
  { name: 'complete_item', description: 'Coche une tâche (ou une habitude pour aujourd’hui).', input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'delete_item', description: 'Met un élément à la corbeille.', input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
];

const plain = (h) => (h || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');
function brief(i) {
  const s = getState();
  const tags = (i.tags || []).map((t) => s.tags.find((x) => x.id === t)?.name).filter(Boolean);
  const o = { id: i.id, kind: i.kind, title: i.title };
  if (i.kind === 'task') Object.assign(o, { due: i.due, time: i.time, plan: i.plan, done: i.done, priority: i.priority, status: i.status, subtask_of: i.parentId || undefined });
  if (i.kind === 'event') Object.assign(o, { start: i.start, end: i.end, all_day: i.allDay, location: i.location || undefined });
  if (i.kind === 'habit') Object.assign(o, { days: i.repeat?.days, time: i.time, done_today: !!i.completions?.[todayYmd()] });
  if (i.kind === 'note') o.excerpt = (i.blocks || []).map((b) => plain(b.html)).join(' ').slice(0, 300);
  if (tags.length) o.tags = tags;
  return o;
}

function mdToBlocks(md) {
  const id = () => Math.random().toString(36).slice(2, 10);
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  return (md || '').split(/\r?\n/).filter((l) => l.trim()).map((l) => {
    if (/^###\s/.test(l)) return { id: id(), type: 'h3', html: esc(l.slice(4)) };
    if (/^##\s/.test(l)) return { id: id(), type: 'h2', html: esc(l.slice(3)) };
    if (/^#\s/.test(l)) return { id: id(), type: 'h1', html: esc(l.slice(2)) };
    if (/^[-*]\s\[[ xX]\]\s/.test(l)) return { id: id(), type: 'todo', html: esc(l.replace(/^[-*]\s\[[ xX]\]\s/, '')), checked: /\[[xX]\]/.test(l) };
    if (/^[-*•]\s/.test(l)) return { id: id(), type: 'ul', html: esc(l.slice(2)) };
    if (/^\d+[.)]\s/.test(l)) return { id: id(), type: 'ol', html: esc(l.replace(/^\d+[.)]\s/, '')) };
    if (/^>\s/.test(l)) return { id: id(), type: 'quote', html: esc(l.slice(2)) };
    return { id: id(), type: 'p', html: esc(l) };
  });
}

export function runTool(name, input) {
  const s = getState();
  switch (name) {
    case 'list_items': {
      let list = alive(s);
      if (input.kind && input.kind !== 'any') list = list.filter((i) => i.kind === input.kind);
      const dateOf = (i) => (i.kind === 'event' ? i.start.slice(0, 10) : i.kind === 'task' ? i.due : i.kind === 'note' ? i.date || i.updatedAt.slice(0, 10) : null);
      if (input.from) list = list.filter((i) => i.kind === 'habit' || (dateOf(i) && dateOf(i) >= input.from));
      if (input.to) list = list.filter((i) => i.kind === 'habit' || (dateOf(i) && dateOf(i) <= input.to));
      if (!input.include_done) list = list.filter((i) => !i.done);
      if (input.overdue_only) list = list.filter(isOverdue);
      if (input.query) { const q = input.query.toLowerCase(); list = list.filter((i) => (i.title || '').toLowerCase().includes(q)); }
      return { count: list.length, items: list.slice(0, 80).map(brief) };
    }
    case 'create_task': {
      const tags = (input.tags || []).map((t) => addTag(t.replace(/^#/, '')).id);
      const it = addItem('task', { title: input.title, due: input.due || null, time: input.time || null, priority: input.priority || 0, tags, blocks: input.note ? mdToBlocks(input.note) : [] });
      const subs = (input.subtasks || []).filter(Boolean).map((t) => addItem('task', { title: String(t), parentId: it.id }).title);
      return { created: { ...brief(it), subtasks: subs.length ? subs : undefined } };
    }
    case 'create_event': {
      const it = addItem('event', { title: input.title, start: input.start, end: input.end, location: input.location || '', allDay: !!input.all_day });
      return { created: brief(it) };
    }
    case 'create_note': {
      const it = addItem('note', { title: input.title, icon: input.icon || null, blocks: mdToBlocks(input.markdown) });
      return { created: brief(it) };
    }
    case 'create_habit': {
      const it = addItem('habit', { title: input.title, repeat: { freq: 'weekly', days: input.days?.length ? input.days : [0, 1, 2, 3, 4, 5, 6] }, time: input.time || null });
      return { created: brief(it) };
    }
    case 'update_item': {
      const it = s.items[input.id]; if (!it) return { error: 'Introuvable' };
      const patch = {}; ['title', 'due', 'time', 'priority', 'start', 'end', 'status'].forEach((k) => { if (k in input) patch[k] = input[k]; });
      if ('due' in patch) patch.plan = null;
      updateItem(input.id, patch);
      return { updated: brief(getState().items[input.id]) };
    }
    case 'complete_item': {
      const it = s.items[input.id]; if (!it) return { error: 'Introuvable' };
      if (it.kind === 'habit') { if (!it.completions?.[todayYmd()]) toggleHabit(it.id); } else if (!it.done) toggleTask(it.id);
      return { ok: true };
    }
    case 'delete_item': { if (!s.items[input.id]) return { error: 'Introuvable' }; trashItem(input.id); return { ok: true }; }
    default: return { error: 'Outil inconnu' };
  }
}

function systemPrompt() {
  const s = getState();
  const d = new Date();
  return `Tu es Lumi, l'assistant de planification intégré à l'application Daylo (tâches, calendrier, notes, habitudes).
Date et heure actuelles : ${cap(fmt.long(d))}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} (aujourd'hui = ${todayYmd()}).
${s.settings.name ? `L'utilisateur s'appelle ${s.settings.name}.` : ''}
Réponds en français, de façon brève, chaleureuse et concrète. Utilise les outils pour lire et modifier les données de l'utilisateur plutôt que de deviner. Après une modification, résume en une phrase ce que tu as fait. Formatage léger : listes courtes, pas de longs paragraphes.
Quand l'utilisateur demande d'ajouter quelque chose :
- un rendez-vous ou une activité à une date/heure → create_event (durée 1 h par défaut) ; une chose à faire avec une date mais sans heure précise → create_task avec due ;
- une liste (courses, bagages, idées à acheter…) → create_task avec un titre clair et chaque élément dans subtasks ;
- une routine (« tous les jours », « chaque lundi ») → create_habit.
Résous les dates relatives (« dimanche », « demain », « dans 3 jours ») à partir de la date actuelle. Les demandes peuvent venir d'une dictée vocale : tolère les fautes de transcription et devine l'intention la plus plausible sans poser de question inutile. Tes réponses peuvent être lues à voix haute : fais court (une à trois phrases), sans tableaux.`;
}

/** Boucle d'outils manuelle. `history` = messages API (contenu complet conservé). */
export async function askClaude(history, onStep) {
  const s = getState();
  const messages = [...history];
  for (let turn = 0; turn < 8; turn++) {
    const res = await desk.ai.send({ model: s.settings.aiModel, system: systemPrompt(), tools: TOOLS, messages });
    if (res.error) throw new Error(res.error);
    const r = res.response;
    messages.push({ role: 'assistant', content: r.content });
    if (r.stop_reason === 'refusal') { onStep?.({ type: 'text', text: "Je ne peux pas aider avec cette demande." }); return messages; }
    const text = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    if (text) onStep?.({ type: 'text', text });
    const uses = r.content.filter((b) => b.type === 'tool_use');
    if (r.stop_reason !== 'tool_use' || !uses.length) return messages;
    const results = uses.map((u) => {
      let out; let isErr = false;
      try { out = runTool(u.name, u.input || {}); if (out?.error) isErr = true; } catch (e) { out = { error: String(e.message || e) }; isErr = true; }
      onStep?.({ type: 'tool', name: u.name, input: u.input, output: out });
      return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out), is_error: isErr || undefined };
    });
    messages.push({ role: 'user', content: results });
  }
  return messages;
}

// ---------- Assistant hors ligne (sans clé API) ----------
const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const capFirst = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const ARTICLES = /^(?:(?:de l|l|d)['’]\s*|(?:du|de la|des|de|les|le|la|un|une|quelques)\s+)/i;

function dayPlan(day, label) {
  const s = getState();
  const ev = eventsOnDay(s, day);
  const tk = tasksOf(s).filter((x) => x.due === day && !x.done && !x.parentId);
  const hb = habitsOf(s).filter((h) => habitDueOn(h, day));
  if (!ev.length && !tk.length && !hb.length) return `**${label}** — rien de prévu. Journée libre ✨`;
  const lines = [`**${label}** — ${ev.length} événement(s), ${tk.length} tâche(s), ${hb.length} habitude(s).`];
  ev.forEach((e) => lines.push(`• ${e.allDay ? 'Journée' : e.start.slice(11, 16)} — ${e.title}`));
  tk.forEach((x) => lines.push(`• ☐ ${x.time ? x.time + ' — ' : ''}${x.title}`));
  hb.forEach((h) => lines.push(`• 🔁 ${h.title}${h.completions?.[day] ? ' ✓' : ''}`));
  return lines.join('\n');
}
function dayLabel(day) {
  const T = todayYmd();
  if (day === T) return "Aujourd'hui";
  if (day === ymd(addDays(new Date(), 1))) return 'Demain';
  return cap(fmt.long(parseYmd(day)));
}
function whenText(it) {
  const h = (x) => x.replace(':00', 'h').replace(':', 'h');
  if (it.kind === 'event') return ` le ${fmt.long(parseYmd(it.start.slice(0, 10)))}${it.allDay ? '' : ' à ' + h(it.start.slice(11, 16))}`;
  if (it.kind === 'task' && it.due) return ` pour le ${fmt.long(parseYmd(it.due))}${it.time ? ' à ' + h(it.time) : ''}`;
  return '';
}

const CREATE = /^(?:est-ce que tu peux |tu peux |peux-tu |pourrais-tu |je voudrais que tu |j'aimerais que tu |stp |s'il te plait )?(?:rajoute|ajoute|ajouter|rajouter|cree|creer|mets|met|mettre|note|noter|planifie|planifier|programme|programmer|prevois|enregistre|inscris|fais|fait|faire|fais-moi|rappelle|rappelle-moi)\b/;

/** Réponses locales sans IA (hors ligne / sans clé) : comprend les demandes courantes. */
export function localAnswer(q) {
  const s = getState();
  const raw = q.trim().replace(/[.!?]+$/, '');
  const t = norm(raw);

  // 1) Listes : « fais-moi une liste de courses avec du lait, des œufs et du pain »
  const lm = raw.match(/liste\s+(de|des|d'|pour)?\s*([^,:]*?)\s*(?:avec|:|contenant|comprenant|qui contient|il faut|il me faut)\s+(.+)$/i)
    || raw.match(/liste\s+(de|des|d'|pour)?\s*([^,:]*?)\s*,\s*(.+)$/i);
  if (/\bliste\b/.test(t) && (CREATE.test(t) || /^(une |ma )?liste/.test(t))) {
    const what = (lm?.[2] || raw.match(/liste\s+(?:de|des|d'|pour)?\s*(.+)$/i)?.[1] || 'courses').trim();
    const pq = parseQuick(what);
    const title = 'Liste ' + (lm?.[1] ? (lm[1] === "d'" ? "d'" : lm[1] + ' ') : 'de ') + (pq.title || what).replace(/^./, (c) => c.toLowerCase());
    const items = lm ? lm[3].split(/\s*(?:,|;|\bet\b|\bpuis\b|\bainsi que\b|\baussi\b)\s*/i).map((x) => capFirst(x.replace(ARTICLES, '').trim())).filter((x) => x && x.length < 80) : [];
    const parent = addItem('task', { title: capFirst(title.trim()), due: pq.due || null, plan: pq.plan || null });
    items.forEach((x) => addItem('task', { title: x, parentId: parent.id }));
    return items.length
      ? `C'est fait ✓ J'ai créé « ${parent.title} » dans vos tâches avec ${items.length} élément(s) : ${items.join(', ')}.`
      : `C'est fait ✓ J'ai créé « ${parent.title} » dans vos tâches. Dites-moi quoi y ajouter, par exemple « liste de courses avec du lait et du pain ».`;
  }

  // 2) Création : habitude, événement, tâche, note
  if (CREATE.test(t) || /^(?:une |nouvelle |nouvel )?(habitude|rendez-vous|rdv|evenement|tache|note)\b/.test(t)) {
    let rest = raw
      .replace(/^(?:est-ce que tu peux|tu peux|peux-tu|pourrais-tu|je voudrais que tu|j['’]aimerais que tu|stp|s['’]il te pla[iî]t)\s+/i, '')
      .replace(/^(?:rajoute|ajoute|ajouter|rajouter|crée|créer|cree|creer|mets|met|mettre|note|noter|planifie|planifier|programme|programmer|prévois|prevois|enregistre|inscris|fais|fait|faire)(?:[- ]?(?:moi|nous))?\s+/i, '')
      .replace(/^rappelle[- ]?moi\s+(?:de\s+|d['’])?/i, '')
      .replace(/^(?:dans (?:mon|le) (?:calendrier|agenda|planning)|à mon agenda|au calendrier)\s*,?\s*/i, '');
    let kind = null;
    const inCal = /\b(calendrier|agenda)\b/i.test(rest);
    const km = rest.match(/^(?:une?\s+|un\s+|nouvelle\s+|nouvel\s+|nouveau\s+)?(habitude|rendez-vous|rdv|événement|evenement|évènement|tâche|tache|note|rappel)s?\s*(?::|,|qui (?:est|serait|consiste à)|de|d['’]|pour)?\s*/i);
    if (km) {
      const w = norm(km[1]);
      kind = w === 'habitude' ? 'habit' : /rendez|rdv|evenement|evenement/.test(w) ? 'event' : w === 'note' ? 'note' : 'task';
      rest = rest.slice(km[0].length);
    }
    rest = rest.replace(/\s+(?:dans (?:mon |le )?(?:calendrier|agenda|planning|mes tâches|mes taches))\b/i, '');
    const p = parseQuick(rest);
    if (kind) p.kind = kind;
    else if (p.kind === 'task' && (p.time || (inCal && p.due))) p.kind = 'event';
    if (p.kind === 'habit' && !p.repeat) p.repeat = { freq: 'daily', days: [0, 1, 2, 3, 4, 5, 6] };
    if (p.kind === 'event' && !p.due) p.due = todayYmd();
    p.title = capFirst((p.title || '').replace(/^(?:pour|le|la|les|de|d'|à|a|un|une)\s+/i, '').replace(/^(?:pour|le|la|les|de|d'|à|a|un|une)\s+/i, '').trim()) || 'Sans titre';
    const it = createParsed(p);
    const label = { event: 'l’événement', task: 'la tâche', habit: 'l’habitude', note: 'la note' }[it.kind];
    const where = it.kind === 'event' ? ' dans votre calendrier' : it.kind === 'habit' ? ` (${repeatText(it.repeat)})` : it.kind === 'task' ? ' dans vos tâches' : '';
    return `C'est fait ✓ J'ai ajouté ${label} « ${it.title} »${whenText(it)}${where}.`;
  }

  // 3) Terminer : « j'ai fini … », « coche … »
  const dm = t.match(/^(?:j'ai (?:fini|termine|fait)|coche|marque comme (?:fait|termine)e?)\s+(?:la tache\s+|l'habitude\s+)?(.+)$/);
  if (dm) {
    const k = dm[1];
    const it = alive(s).find((i) => (i.kind === 'task' && !i.done) || i.kind === 'habit' ? norm(i.title).includes(k) || k.includes(norm(i.title)) : false);
    if (it) { if (it.kind === 'habit') { if (!it.completions?.[todayYmd()]) toggleHabit(it.id); } else toggleTask(it.id); return `Bravo ! « ${it.title} » est coché ✓`; }
    return "Je n'ai pas trouvé cet élément dans vos tâches ou habitudes.";
  }

  // 4) Questions sur le planning
  if (/retard|overdue/.test(t)) {
    const o = tasksOf(s).filter(isOverdue);
    return o.length ? `Vous avez ${o.length} tâche(s) en retard :\n` + o.map((x) => `• ${x.title} (prévue ${fmt.dayMonth(parseYmd(x.due))})`).join('\n') : 'Aucune tâche en retard. Bravo ! 🎉';
  }
  if (/semaine prochaine/.test(t) || (/semaine|week/.test(t) && !/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/.test(t))) {
    const off = /prochaine/.test(t) ? 7 : 0; const out = [];
    for (let i = off; i < off + 7; i++) { const d = addDays(new Date(), i); const k = ymd(d); const n = eventsOnDay(s, k).length + tasksOf(s).filter((x) => x.due === k && !x.done && !x.parentId).length; out.push(`• ${cap(fmt.weekdayLong(d))} ${d.getDate()} : ${n ? n + ' élément(s)' : 'libre'}`); }
    return `**${off ? 'La semaine prochaine' : 'Votre semaine'}**\n` + out.join('\n');
  }
  if (/habitude/.test(t)) {
    const hb = habitsOf(s);
    return hb.length ? `Vous suivez ${hb.length} habitude(s) :\n` + hb.map((h) => `• ${h.title}${h.completions?.[todayYmd()] ? ' ✓' : ''}`).join('\n') : "Vous n'avez pas encore d'habitude. Dites par exemple « ajoute une habitude faire 100 pompes tous les jours ».";
  }
  const pq = parseQuick(raw);
  if (pq.due && !pq.plan) return dayPlan(pq.due, dayLabel(pq.due));
  const hint = "\n\n_Mode hors ligne : je comprends les demandes simples (« ajoute… », « liste de courses avec… », « qu'est-ce que je dois faire dimanche ? »). Ajoutez une clé API Anthropic dans Réglages ▸ Assistant pour une IA complète._";
  if (/aujourd|programme|planning|agenda|prevu|faire|quoi|journee/.test(t)) return dayPlan(todayYmd(), "Aujourd'hui");
  return dayPlan(todayYmd(), "Aujourd'hui") + hint;
}

function repeatText(r) {
  const d = r?.days || [];
  if (d.length === 7) return 'tous les jours';
  if (d.length === 5 && !d.includes(0) && !d.includes(6)) return 'en semaine';
  const N = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  return 'chaque ' + d.map((x) => N[x]).join(', ');
}

// ---------- Lumi via un agent installé sur le PC (abonnement de l'utilisateur) ----------
function snapshot() {
  const s = getState();
  const T = todayYmd();
  const from = ymd(addDays(new Date(), -1)); const to = ymd(addDays(new Date(), 45));
  const items = alive(s);
  const L = [];
  const ev = items.filter((i) => i.kind === 'event' && i.start.slice(0, 10) >= from && i.start.slice(0, 10) <= to).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 80);
  L.push('ÉVÉNEMENTS (hier → +45 j) :'); ev.forEach((e) => L.push(`- [${e.id}] ${e.start.replace('T', ' ')} → ${e.end.slice(11)}${e.allDay ? ' (journée)' : ''} · ${e.title}`)); if (!ev.length) L.push('- aucun');
  const tk = items.filter((i) => i.kind === 'task' && !i.done && !i.parentId).slice(0, 80);
  L.push('TÂCHES OUVERTES :');
  tk.forEach((t) => { const subs = items.filter((x) => x.parentId === t.id); L.push(`- [${t.id}] ${t.title}${t.due ? ' · ' + (t.plan ? t.plan + ' ' : '') + t.due : t.plan ? ' · ' + t.plan : ''}${t.time ? ' ' + t.time : ''}${isOverdue(t) ? ' (EN RETARD)' : ''}${subs.length ? ` · sous-tâches : ${subs.map((x) => (x.done ? '✓' : '☐') + x.title).join(', ')}` : ''}`); });
  if (!tk.length) L.push('- aucune');
  const hb = items.filter((i) => i.kind === 'habit').slice(0, 40);
  L.push('HABITUDES :'); hb.forEach((h) => L.push(`- [${h.id}] ${h.title} · jours ${(h.repeat?.days || []).join(',')}${h.time ? ' ' + h.time : ''}${h.completions?.[T] ? ' · faite aujourd’hui' : ''}`)); if (!hb.length) L.push('- aucune');
  const nt = items.filter((i) => i.kind === 'note').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 25);
  L.push('NOTES :'); nt.forEach((n) => L.push(`- [${n.id}] ${n.title || 'Sans titre'}`)); if (!nt.length) L.push('- aucune');
  return L.join('\n');
}

function ccSystem() {
  return systemPrompt() + `
Tu ne peux pas appeler d'outils directement : tu réponds avec un objet JSON contenant « reply » (ta réponse) et « actions » (les modifications à appliquer, dans l'ordre). Daylo exécute les actions puis affiche ta réponse.
- create_event : title, start, end (AAAA-MM-JJTHH:MM ; 1 h par défaut), all_day, location.
- create_task : title, due, time, priority, subtasks (pour une liste : une seule tâche avec ses éléments en subtasks).
- create_habit : title, days (0=dimanche … 6=samedi ; tous les jours = [0,1,2,3,4,5,6]), time.
- create_note : title, markdown, icon.
- update_item : id + champs à changer (title, due, time, start, end, priority). complete_item / delete_item : id.
Utilise uniquement les id fournis dans les données. Pour une simple question, « actions » est vide. Dans « reply », annonce ce que tu as fait au passé (« C'est ajouté… »).`;
}

const ACTION_TOOL = { create_task: 'create_task', create_event: 'create_event', create_habit: 'create_habit', create_note: 'create_note', update_item: 'update_item', complete_item: 'complete_item', delete_item: 'delete_item' };

/** Exécute une demande via un agent installé (Claude Code, Codex…) ; history = derniers échanges { role, text }. */
export async function askAgent(agent, cfg, q, history, onStep) {
  const s = getState();
  const convo = history.slice(-12).map((m) => `${m.role === 'user' ? 'Utilisateur' : 'Lumi'} : ${m.text}`).join('\n');
  const prompt = `DONNÉES ACTUELLES DE DAYLO\n${snapshot()}\n\n${convo ? 'CONVERSATION RÉCENTE\n' + convo + '\n\n' : ''}DEMANDE DE L'UTILISATEUR\n${q}`;
  const r = await desk.agents.ask({ agent, system: ccSystem(), prompt, model: cfg.model || '', custom: cfg.path || '' });
  if (r.error) { const e = new Error(r.error); e.needsLogin = r.needsLogin; throw e; }
  for (const a of r.actions || []) {
    const name = ACTION_TOOL[a.type]; if (!name) continue;
    const input = { ...a }; delete input.type;
    if (name === 'create_event') {
      if (!input.start) continue;
      if (!input.end) { const d = new Date(input.start); d.setMinutes(d.getMinutes() + (s.settings.defaultEventMin || 60)); input.end = `${ymd(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
    }
    if (!input.title && name.startsWith('create_')) continue;
    let out;
    try { out = runTool(name, input); } catch (e) { out = { error: String(e.message || e) }; }
    onStep?.({ type: 'tool', name, input, output: out });
  }
  return r.reply || 'C’est fait.';
}
