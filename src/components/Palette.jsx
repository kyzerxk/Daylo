// Palette de commandes (Ctrl+K) + ajout rapide (Ctrl+N / Alt+Espace)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore, alive, setSettings, getState, loadSample } from '../store.js';
import { parseQuick, KIND_LABEL } from '../quickadd.js';
import { createParsed, openItem } from '../actions.js';
import { nav, useUI } from '../nav.js';
import { Icon, toast } from '../ui.jsx';
import { relDay } from '../dates.js';

const KINDS = [null, 'task', 'event', 'note', 'habit'];
const PAGES = [
  ['today', "Aujourd'hui", 'today'], ['upcoming', 'À venir', 'upcoming'], ['calendar', 'Calendrier', 'calendar'], ['notes', 'Notes', 'notes'],
  ['tasks', 'Tâches', 'tasks'], ['events', 'Événements', 'events'], ['habits', 'Habitudes', 'habits'], ['analytics', 'Statistiques', 'analytics'],
  ['favorites', 'Favoris', 'star'], ['views', 'Vues', 'views'], ['trash', 'Corbeille', 'trash'], ['settings', 'Réglages', 'settings'],
];

function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

export default function Palette() {
  const ui = useUI();
  const createMode = !!ui.quick;
  const [q, setQ] = useState(ui.quick?.text || '');
  const [kind, setKind] = useState(ui.quick?.kind ?? null);
  const [idx, setIdx] = useState(0);
  const inp = useRef(null);
  const items = useStore(alive);
  const folders = useStore((s) => s.folders);
  const tags = useStore((s) => s.tags);
  useEffect(() => { inp.current?.focus(); }, []);

  const close = () => { nav.palette(false); nav.quick(null); };
  const parsed = useMemo(() => (q.trim() ? parseQuick(q) : null), [q]);
  const effKind = kind || parsed?.kind || 'task';

  const rows = useMemo(() => {
    const out = [];
    const nq = norm(q.trim());
    if (q.trim()) out.push({ type: 'create', label: `Créer ${KIND_LABEL[effKind].toLowerCase()} « ${parsed?.title || q} »`, icon: 'plus' });
    if (createMode && !q.trim()) return out;
    if (q.trim() && !createMode) out.push({ type: 'ask', label: `Demander à l'assistant : « ${q.trim()} »`, icon: 'sparkle' });
    if (!createMode) {
      const hits = nq ? items.filter((i) => norm(i.title).includes(nq) || norm((i.blocks || []).map((b) => b.html).join(' ')).includes(nq)) : items.filter((i) => i.kind === 'note').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
      hits.sort((a, b) => (norm(a.title).startsWith(nq) ? -1 : 0) - (norm(b.title).startsWith(nq) ? -1 : 0) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12)
        .forEach((i) => out.push({ type: 'item', item: i }));
      PAGES.filter(([, label]) => !nq || norm(label).includes(nq)).forEach(([page, label, icon]) => out.push({ type: 'go', page, label: `Aller à ${label}`, icon }));
      folders.filter((f) => !nq || norm(f.name).includes(nq)).forEach((f) => out.push({ type: 'route', route: { page: 'folder', id: f.id }, label: `Dossier ${f.name}`, icon: 'folder' }));
      tags.filter((t) => !nq || norm(t.name).includes(nq)).forEach((t) => out.push({ type: 'route', route: { page: 'tag', id: t.id }, label: `#${t.name}`, icon: 'tag' }));
      const cmds = [
        { label: 'Thème clair', run: () => setSettings({ theme: 'light' }), icon: 'today' },
        { label: 'Thème sombre', run: () => setSettings({ theme: 'dark' }), icon: 'moon' },
        { label: 'Thème du système', run: () => setSettings({ theme: 'system' }), icon: 'settings' },
        { label: 'Nouvelle note', run: () => nav.quick({ kind: 'note', text: '' }), icon: 'note' },
        { label: 'Nouvel événement', run: () => nav.quick({ kind: 'event', text: '' }), icon: 'events' },
        { label: 'Charger le contenu d’exemple', run: () => { loadSample(); toast('Contenu d’exemple ajouté'); }, icon: 'sparkle' },
      ];
      cmds.filter((c) => !nq || norm(c.label).includes(nq)).forEach((c) => out.push({ type: 'cmd', ...c }));
    }
    return out;
  }, [q, items, folders, tags, createMode, effKind, parsed]);

  useEffect(() => setIdx(0), [q]);

  const run = (row, keepOpen = false) => {
    if (!row) return;
    if (row.type === 'create') {
      const p = { ...parseQuick(q) }; p.kind = effKind;
      const it = createParsed(p, {});
      toast(`${KIND_LABEL[it.kind]} créé${it.kind === 'note' ? 'e' : it.kind === 'habit' ? 'e' : ''} : ${it.title}`, { label: 'Ouvrir', onClick: () => openItem(it) });
      if (it.kind === 'note') openItem(it);
      if (keepOpen) { setQ(''); return; }
    }
    if (row.type === 'ask') { setSettings({ rightRail: true }); nav.rail('assistant'); setTimeout(() => window.dispatchEvent(new CustomEvent('daylo-ask', { detail: q.trim() })), 50); }
    if (row.type === 'item') openItem(row.item);
    if (row.type === 'go') nav.go({ page: row.page });
    if (row.type === 'route') nav.go(row.route);
    if (row.type === 'cmd') { close(); row.run(); return; }
    close();
  };

  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(rows.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Tab') { e.preventDefault(); const k = KINDS.indexOf(kind); setKind(KINDS[(k + (e.shiftKey ? KINDS.length - 1 : 1)) % KINDS.length]); }
    else if (e.key === 'Enter') { e.preventDefault(); run(rows[idx], e.shiftKey); }
  };

  const hl = (text, marks) => {
    if (!marks?.length) return text;
    let parts = [text];
    marks.forEach((m) => { parts = parts.flatMap((p) => (typeof p === 'string' && p.includes(m) ? p.split(m).flatMap((x, i, a) => (i < a.length - 1 ? [x, <mark key={m + i}>{m}</mark>] : [x])) : [p])); });
    return parts;
  };

  return createPortal(
    <div className="modal-back palette-back" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="palette">
        <div className="pal-input">
          <Icon name={createMode ? 'plus' : 'search'} size={16} />
          <div className="pal-field">
            <div className="pal-hl" aria-hidden>{parsed ? hl(q, parsed.marks) : q}</div>
            <input ref={inp} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
              placeholder={createMode ? 'Ex. « demain 10h réunion avec Anna #travail », « chaque jour lire 20 min »' : 'Rechercher, aller à, ou créer…'} />
          </div>
          {(q.trim() || createMode) && <button className={`kind-badge k-${effKind}`} onClick={() => setKind(KINDS[(KINDS.indexOf(kind) + 1) % KINDS.length])} title="Tab pour changer de type">{kind ? '' : 'Auto · '}{KIND_LABEL[effKind]}</button>}
        </div>
        {parsed && (
          <div className="pal-preview">
            {parsed.due && <span className="chip"><Icon name="calendar" size={11} /> {relDay(parsed.due)}</span>}
            {parsed.plan && <span className="chip">{{ week: 'Semaine', month: 'Mois', someday: 'Un jour' }[parsed.plan]}</span>}
            {parsed.time && <span className="chip"><Icon name="clock" size={11} /> {parsed.time}{parsed.endTime ? `–${parsed.endTime}` : ''}</span>}
            {parsed.durationMin && <span className="chip">{parsed.durationMin} min</span>}
            {parsed.repeat && <span className="chip"><Icon name="repeat" size={11} /> Répétition</span>}
            {parsed.priority > 0 && <span className="chip" style={{ '--c': ['', '#0090ff', '#f5a524', '#e5484d'][parsed.priority] }}>Priorité {'!'.repeat(parsed.priority)}</span>}
            {parsed.tags.map((t) => <span key={t} className="chip">#{t}</span>)}
            {parsed.folder && <span className="chip"><Icon name="folder" size={11} /> {parsed.folder}</span>}
          </div>
        )}
        <div className="pal-list">
          {rows.map((r, i) => (
            <button key={i} className={`pal-row ${i === idx ? 'on' : ''}`} onMouseEnter={() => setIdx(i)} onClick={() => run(r)}>
              {r.type === 'item' ? (
                <>
                  <span className="pal-ic">{r.item.icon || (r.item.kind === 'task' ? (r.item.done ? '☑' : '☐') : r.item.kind === 'event' ? '📅' : r.item.kind === 'habit' ? '🔁' : '📄')}</span>
                  <span className="grow ellipsis">{r.item.title || 'Sans titre'}</span>
                  <span className="pal-meta">{r.item.kind === 'event' ? relDay(r.item.start.slice(0, 10)) : r.item.due ? relDay(r.item.due) : KIND_LABEL[r.item.kind]}</span>
                </>
              ) : (
                <><span className="pal-ic"><Icon name={r.icon} size={15} /></span><span className="grow ellipsis">{r.label}</span>{i === idx && <kbd>↵</kbd>}</>
              )}
            </button>
          ))}
          {createMode && !q.trim() && (
            <div className="pal-help">
              <div><b>Dates</b> aujourd'hui, demain, vendredi, le 25 déc., dans 3 jours, cette semaine, un jour</div>
              <div><b>Heures</b> 10h, 14h30, de 9h à 10h, pendant 45 min</div>
              <div><b>Organiser</b> #tag, $dossier, !1 à !3 (priorité)</div>
              <div><b>Habitudes</b> chaque jour, en semaine, tous les lundis</div>
              <div><b>Type</b> Tab pour forcer tâche / événement / note / habitude · Maj+Entrée pour enchaîner</div>
            </div>
          )}
        </div>
      </div>
    </div>, document.body);
}
