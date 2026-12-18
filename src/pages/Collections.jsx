import React, { useMemo, useState } from 'react';
import { useStore, alive, updateFolder, updateTag, updateView, addView, deleteView, deleteFolder, deleteTag, addFolder, addTag, isOverdue, sortTasks, TAG_COLORS, getState } from '../store.js';
import { Icon, ItemRow, Empty, Segmented, useMenu, PRIORITY } from '../ui.jsx';
import { useUI, nav } from '../nav.js';
import { todayYmd, ymd, addDays, startOfWeek } from '../dates.js';
import { createFromText } from '../actions.js';
import { NoteCard, newNote } from './Notes.jsx';
import { groupTasks, TaskBoard, TaskTable } from './Tasks.jsx';

const KTABS = [{ value: 'all', label: 'Tout' }, { value: 'task', label: 'Tâches' }, { value: 'event', label: 'Événements' }, { value: 'note', label: 'Notes' }, { value: 'habit', label: 'Habitudes' }];

function ItemsPage({ title, sub, icon, items, defaults = {}, right, editableTitle }) {
  const ui = useUI();
  const [tab, setTab] = useState('all');
  const [showDone, setShowDone] = useState(false);
  const [text, setText] = useState('');
  const list = items.filter((i) => (tab === 'all' || i.kind === tab) && (showDone || !i.done));
  const by = (k) => list.filter((i) => i.kind === k);
  const tasks = by('task').filter((t) => !t.parentId).sort(sortTasks);
  return (
    <div className="page">
      <div className="page-head">
        {icon && <span className="page-icon">{icon}</span>}
        <div className="grow">
          {editableTitle ? <input className="h1-input" value={title} onChange={(e) => editableTitle(e.target.value)} /> : <h1>{title}</h1>}
          {sub && <div className="page-sub">{sub}</div>}
        </div>
        {right}
        <button className={`btn ghost sm ${showDone ? 'on' : ''}`} onClick={() => setShowDone(!showDone)}>✓ Terminées</button>
      </div>
      <div className="pill-tabs">{KTABS.map((t) => <button key={t.value} className={tab === t.value ? 'on' : ''} onClick={() => setTab(t.value)}>{t.label} <span>{t.value === 'all' ? items.filter((i) => showDone || !i.done).length : items.filter((i) => i.kind === t.value && (showDone || !i.done)).length}</span></button>)}</div>
      <div className="add-line"><Icon name="plus" size={15} /><input placeholder="Ajouter ici… (tâche, « 10h réunion », « note … »)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { createFromText(text, defaults, tab !== 'all' ? tab : null); setText(''); } }} /></div>
      {!list.length && <Empty icon="sparkle" title="Rien ici pour l'instant" text="Ajoutez un élément ci-dessus ou glissez-en un depuis une autre liste." />}
      {tasks.length > 0 && <><div className="sub-head">Tâches</div>{tasks.map((t) => <ItemRow key={t.id} item={t} selected={ui.openId === t.id} />)}</>}
      {by('event').length > 0 && <><div className="sub-head">Événements</div>{by('event').sort((a, b) => a.start.localeCompare(b.start)).map((e) => <ItemRow key={e.id} item={e} selected={ui.openId === e.id} />)}</>}
      {by('habit').length > 0 && <><div className="sub-head">Habitudes</div>{by('habit').map((h) => <ItemRow key={h.id} item={h} selected={ui.openId === h.id} />)}</>}
      {by('note').length > 0 && <><div className="sub-head">Notes <button className="link-btn" onClick={() => newNote(defaults)}>+ Nouvelle</button></div><div className="note-grid">{by('note').map((n) => <NoteCard key={n.id} n={n} />)}</div></>}
    </div>
  );
}

export function FolderPage({ id }) {
  const f = useStore((s) => s.folders.find((x) => x.id === id));
  const items = useStore((s) => alive(s).filter((i) => i.folderId === id));
  const [openMenu, menuNode] = useMenu();
  if (!f) return <div className="page"><Empty title="Dossier introuvable" /></div>;
  return (
    <>
      <ItemsPage title={f.name} sub="Dossier" icon={<Icon name="folder" size={26} style={{ color: f.color || undefined }} />} items={items} defaults={{ folderId: id }} editableTitle={(v) => updateFolder(id, { name: v })}
        right={<button className="icon-btn" onClick={(e) => openMenu(e, [
          { icon: 'star', label: f.favorite ? 'Retirer des favoris' : 'Favori', onClick: () => updateFolder(id, { favorite: !f.favorite }) },
          { header: 'Couleur' }, ...TAG_COLORS.map((c) => ({ icon: <span className="tag-dot" style={{ background: c }} />, label: c === f.color ? 'Actuelle' : 'Choisir', onClick: () => updateFolder(id, { color: c }) })),
          '-', { icon: 'trash', label: 'Supprimer le dossier', danger: true, onClick: () => { if (confirm('Supprimer ce dossier ? Ses éléments sont conservés.')) { deleteFolder(id); nav.go({ page: 'today' }); } } },
        ], { align: 'right' })}><Icon name="more" /></button>} />
      {menuNode}
    </>
  );
}

export function TagPage({ id }) {
  const t = useStore((s) => s.tags.find((x) => x.id === id));
  const items = useStore((s) => alive(s).filter((i) => i.tags?.includes(id)));
  if (!t) return <div className="page"><Empty title="Tag introuvable" /></div>;
  return <ItemsPage title={t.name} sub="Tag · tous dossiers" icon={<span className="big-tag" style={{ background: t.color }}>#</span>} items={items} defaults={{ tags: [id] }} editableTitle={(v) => updateTag(id, { name: v })}
    right={<button className="btn ghost sm danger" onClick={() => { if (confirm('Supprimer ce tag ?')) { deleteTag(id); nav.go({ page: 'today' }); } }}><Icon name="trash" size={13} /></button>} />;
}

export function FavoritesPage() {
  const items = useStore((s) => alive(s).filter((i) => i.favorite));
  return <ItemsPage title="Favoris" icon={<span className="page-icon-emoji">⭐</span>} items={items} defaults={{ favorite: true }} />;
}

export function FoldersPage() {
  const folders = useStore((s) => s.folders);
  return (
    <div className="page"><div className="page-head"><h1>Dossiers</h1><span className="grow" /><button className="btn accent sm" onClick={() => { const n = prompt('Nom du dossier'); if (n) nav.go({ page: 'folder', id: addFolder(n).id }); }}>+ Dossier</button></div>
      {folders.map((f) => <button key={f.id} className="list-link" onClick={() => nav.go({ page: 'folder', id: f.id })}><Icon name="folder" /> {f.name}</button>)}</div>
  );
}
export function TagsPage() {
  const tags = useStore((s) => s.tags);
  return (
    <div className="page"><div className="page-head"><h1>Tags</h1><span className="grow" /><button className="btn accent sm" onClick={() => { const n = prompt('Nom du tag'); if (n) addTag(n); }}>+ Tag</button></div>
      {tags.map((t) => <button key={t.id} className="list-link" onClick={() => nav.go({ page: 'tag', id: t.id })}><span className="tag-dot" style={{ background: t.color }} /> {t.name}</button>)}</div>
  );
}

// ---------- Vues enregistrées ----------
export function applyView(v, s) {
  const T = todayYmd(); const f = v.filter || {};
  const weekEnd = ymd(addDays(startOfWeek(new Date(), s.settings.firstDay), 6));
  return alive(s).filter((i) => {
    if (v.kinds?.length && !v.kinds.includes(i.kind)) return false;
    if (i.parentId) return false;
    if (!f.showDone && i.done) return false;
    if (f.folderId && i.folderId !== f.folderId) return false;
    if (f.tags?.length && !f.tags.some((t) => i.tags?.includes(t))) return false;
    if (f.minPriority && (i.priority || 0) < f.minPriority) return false;
    if (f.status && i.kind === 'task' && i.status !== f.status) return false;
    if (f.favorite && !i.favorite) return false;
    const d = i.kind === 'event' ? i.start.slice(0, 10) : i.due;
    if (f.when === 'today' && d !== T) return false;
    if (f.when === 'week' && !(d && d >= T && d <= weekEnd)) return false;
    if (f.when === 'overdue' && !isOverdue(i)) return false;
    if (f.when === 'nodate' && (d || i.plan)) return false;
    if (f.when === 'upcoming' && !(d && d >= T)) return false;
    if (f.query && !(i.title || '').toLowerCase().includes(f.query.toLowerCase())) return false;
    return true;
  });
}

export function ViewPage({ id }) {
  const v = useStore((s) => s.views.find((x) => x.id === id));
  const s = useStore((x) => x);
  const ui = useUI();
  const [edit, setEdit] = useState(false);
  const items = useMemo(() => (v ? applyView(v, s) : []), [v, s]);
  if (!v) return <div className="page"><Empty title="Vue introuvable" /></div>;
  const f = v.filter || {};
  const setF = (p) => updateView(id, { filter: { ...f, ...p } });
  const toggleKind = (k) => updateView(id, { kinds: v.kinds.includes(k) ? v.kinds.filter((x) => x !== k) : [...v.kinds, k] });
  const tasks = items.filter((i) => i.kind === 'task');
  return (
    <div className={`page ${v.layout !== 'list' ? 'wide' : ''}`}>
      <div className="page-head">
        <span className="page-icon-emoji">{v.icon || '◎'}</span>
        <div className="grow"><input className="h1-input" value={v.name} onChange={(e) => updateView(id, { name: e.target.value })} /><div className="page-sub">{items.length} élément(s) · vue enregistrée</div></div>
        <button className={`btn ghost sm ${edit ? 'on' : ''}`} onClick={() => setEdit(!edit)}><Icon name="filter" size={13} /> Filtres</button>
        <Segmented value={v.layout} onChange={(l) => updateView(id, { layout: l })} options={[{ value: 'list', icon: 'list' }, { value: 'board', icon: 'board' }, { value: 'table', icon: 'table' }]} />
      </div>
      {edit && (
        <div className="view-editor">
          <div className="ve-row"><span>Types</span>{['task', 'event', 'note', 'habit'].map((k) => <button key={k} className={`chip-btn ${v.kinds.includes(k) ? 'on' : ''}`} onClick={() => toggleKind(k)}>{{ task: 'Tâches', event: 'Événements', note: 'Notes', habit: 'Habitudes' }[k]}</button>)}</div>
          <div className="ve-row"><span>Quand</span>{[['', 'Toujours'], ['today', "Aujourd'hui"], ['week', 'Cette semaine'], ['upcoming', 'À venir'], ['overdue', 'En retard'], ['nodate', 'Sans date']].map(([k, l]) => <button key={k} className={`chip-btn ${(f.when || '') === k ? 'on' : ''}`} onClick={() => setF({ when: k })}>{l}</button>)}</div>
          <div className="ve-row"><span>Priorité min.</span>{PRIORITY.map((p) => <button key={p.v} className={`chip-btn ${(f.minPriority || 0) === p.v ? 'on' : ''}`} onClick={() => setF({ minPriority: p.v })}>{p.label}</button>)}</div>
          <div className="ve-row"><span>Dossier</span><select className="select sm" value={f.folderId || ''} onChange={(e) => setF({ folderId: e.target.value || null })}><option value="">Tous</option>{s.folders.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <span>Tags</span>{s.tags.map((t) => <button key={t.id} className={`chip-btn ${(f.tags || []).includes(t.id) ? 'on' : ''}`} onClick={() => setF({ tags: (f.tags || []).includes(t.id) ? f.tags.filter((x) => x !== t.id) : [...(f.tags || []), t.id] })}>#{t.name}</button>)}</div>
          <div className="ve-row"><span>Texte</span><input className="input sm" value={f.query || ''} onChange={(e) => setF({ query: e.target.value })} placeholder="contient…" /><label className="chk"><input type="checkbox" checked={!!f.showDone} onChange={(e) => setF({ showDone: e.target.checked })} /> Inclure terminées</label><label className="chk"><input type="checkbox" checked={!!f.favorite} onChange={(e) => setF({ favorite: e.target.checked })} /> Favoris seulement</label>
            <span className="grow" /><button className="btn ghost sm danger" onClick={() => { deleteView(id); nav.go({ page: 'views' }); }}>Supprimer la vue</button></div>
        </div>
      )}
      {v.layout === 'table' && <TaskTable tasks={tasks} />}
      {v.layout === 'board' && <TaskBoard groups={groupTasks(tasks, 'status', s)} />}
      {v.layout === 'list' && (items.length ? items.sort((a, b) => (a.kind === 'task' && b.kind === 'task' ? sortTasks(a, b) : 0)).map((i) => <ItemRow key={i.id} item={i} selected={ui.openId === i.id} />) : <Empty icon="views" title="Aucun résultat" text="Ajustez les filtres de cette vue." />)}
    </div>
  );
}

const TEMPLATES = [
  { name: 'Priorité haute', icon: '🔥', kinds: ['task'], filter: { minPriority: 3 } },
  { name: 'Cette semaine', icon: '📆', kinds: ['task', 'event'], filter: { when: 'week' } },
  { name: 'En retard', icon: '⏰', kinds: ['task'], filter: { when: 'overdue' } },
  { name: 'En attente', icon: '⏳', kinds: ['task'], filter: { status: 'waiting' } },
  { name: 'À trier (sans date)', icon: '📥', kinds: ['task'], filter: { when: 'nodate' } },
  { name: 'Mes favoris', icon: '⭐', kinds: ['task', 'event', 'note', 'habit'], filter: { favorite: true } },
];

export function ViewsPage() {
  const views = useStore((s) => s.views);
  const s = useStore((x) => x);
  return (
    <div className="page">
      <div className="page-head"><div><h1>Vues</h1><div className="page-sub">Filtres enregistrés, à épingler dans la barre latérale</div></div><span className="grow" /><button className="btn accent sm" onClick={() => nav.go({ page: 'view', id: addView({ name: 'Nouvelle vue' }).id })}>+ Nouvelle vue</button></div>
      {views.length > 0 && <div className="view-grid">{views.map((v) => <button key={v.id} className="view-card" onClick={() => nav.go({ page: 'view', id: v.id })}><span className="vc-ic">{v.icon}</span><span className="vc-name">{v.name}</span><span className="muted small">{applyView(v, s).length} éléments</span></button>)}</div>}
      <div className="sub-head">Modèles</div>
      <div className="view-grid">{TEMPLATES.map((t) => <button key={t.name} className="view-card tpl" onClick={() => nav.go({ page: 'view', id: addView(structuredClone(t)).id })}><span className="vc-ic">{t.icon}</span><span className="vc-name">{t.name}</span><span className="muted small">Utiliser ce modèle</span></button>)}</div>
    </div>
  );
}
