// Assistant « Lumi » : appelle Claude via le processus principal (clé chiffrée), avec outils sur les données locales.
import { getState, alive, addItem, updateItem, trashItem, toggleTask, toggleHabit, eventsOnDay, tasksOf, habitsOf, habitDueOn, isOverdue, addTag } from './store.js';
import { todayYmd, ymd, addDays, fmt, cap, parseYmd } from './dates.js';
import { createFromText } from './actions.js';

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
    description: 'Crée une tâche.',
    input_schema: { type: 'object', properties: { title: { type: 'string' }, due: { type: 'string', description: 'AAAA-MM-JJ' }, time: { type: 'string', description: 'HH:MM' }, priority: { type: 'integer', minimum: 0, maximum: 3 }, tags: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } }, required: ['title'] },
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
      return { created: brief(it) };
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
Réponds en français, de façon brève, chaleureuse et concrète. Utilise les outils pour lire et modifier les données de l'utilisateur plutôt que de deviner. Après une modification, résume en une phrase ce que tu as fait. Formatage léger : listes courtes, pas de longs paragraphes.`;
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

/** Réponses locales sans IA (hors ligne / sans clé). */
export function localAnswer(q) {
  const s = getState();
  const t = q.toLowerCase();
  const T = todayYmd();
  const dayPlan = (day, label) => {
    const ev = eventsOnDay(s, day);
    const tk = tasksOf(s).filter((x) => x.due === day && !x.done && !x.parentId);
    const hb = habitsOf(s).filter((h) => habitDueOn(h, day));
    const lines = [`**${label}** — ${ev.length} événement(s), ${tk.length} tâche(s), ${hb.length} habitude(s).`];
    ev.forEach((e) => lines.push(`• ${e.allDay ? 'Journée' : e.start.slice(11, 16)} — ${e.title}`));
    tk.forEach((x) => lines.push(`• ☐ ${x.time ? x.time + ' — ' : ''}${x.title}`));
    hb.forEach((h) => lines.push(`• 🔁 ${h.title}${h.completions?.[day] ? ' ✓' : ''}`));
    return lines.join('\n');
  };
  if (/demain|tomorrow/.test(t)) return dayPlan(ymd(addDays(new Date(), 1)), 'Demain');
  if (/retard|overdue/.test(t)) {
    const o = tasksOf(s).filter(isOverdue);
    return o.length ? `Vous avez ${o.length} tâche(s) en retard :\n` + o.map((x) => `• ${x.title} (prévue ${fmt.dayMonth(parseYmd(x.due))})`).join('\n') + '\n\nAstuce : sur la page Aujourd’hui, « Tout déplacer à aujourd’hui » les replanifie d’un clic.' : 'Aucune tâche en retard. Bravo ! 🎉';
  }
  if (/semaine|week/.test(t)) {
    const out = [];
    for (let i = 0; i < 7; i++) { const d = addDays(new Date(), i); const k = ymd(d); const n = eventsOnDay(s, k).length + tasksOf(s).filter((x) => x.due === k && !x.done).length; out.push(`• ${cap(fmt.weekdayLong(d))} ${d.getDate()} : ${n} élément(s)`); }
    return '**Votre semaine**\n' + out.join('\n');
  }
  if (/^(crée|cree|ajoute|ajouter|créer|rappelle|planifie|add|create)\b/.test(t)) {
    const it = createFromText(q.replace(/^(crée|cree|ajoute|ajouter|créer|rappelle-moi de|rappelle-moi|planifie|add|create)\s+(une?\s+)?(tâche|tache|événement|evenement|note|habitude)?\s*/i, ''));
    return `C'est fait : ${it.kind === 'event' ? 'événement' : it.kind === 'note' ? 'note' : it.kind === 'habit' ? 'habitude' : 'tâche'} « ${it.title} » créé${it.kind === 'task' || it.kind === 'event' ? '' : 'e'}.`;
  }
  return dayPlan(T, "Aujourd'hui") + "\n\n_Mode hors ligne : ajoutez une clé API Anthropic dans Réglages ▸ Assistant pour des réponses intelligentes (planification, résumés, création en langage libre)._";
}
