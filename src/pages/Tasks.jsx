import React, { useMemo, useState } from 'react';
import { useStore, tasksOf, updateItem, sortTasks, isOverdue, getState, subtasksOf } from '../store.js';
import { Icon, ItemRow, Section, Segmented, Empty, useMenu, dropProps, PRIORITY, Check, TagChips, FolderChip } from '../ui.jsx';
import { useUI, nav } from '../nav.js';
import { todayYmd, ymd, addDays, relDay, startOfWeek, diffDays } from '../dates.js';
import { createFromText } from '../actions.js';

export function groupTasks(tasks, by, s) {
  const T = todayYmd(); const tm = ymd(addDays(new Date(), 1));
  const weekEnd = ymd(addDays(startOfWeek(new Date(), s.settings.firstDay), 6));
  if (by === 'smart') {
    const g = [
      { key: 'inbox', title: 'Boîte de réception', items: [], drop: { due: null, plan: null, inbox: true } },
      { key: 'overdue', title: 'En retard', items: [] },
      { key: 'today', title: "Aujourd'hui", items: [], drop: { due: T, plan: null } },
      { key: 'tomorrow', title: 'Demain', items: [], drop: { due: tm, plan: null } },
      { key: 'week', title: 'Cette semaine', items: [], drop: { due: ymd(startOfWeek(new Date(), s.settings.firstDay)), plan: 'week' } },
      { key: 'later', title: 'Plus tard', items: [] },
      { key: 'someday', title: 'Un jour', items: [], drop: { due: null, plan: 'someday' } },
      { key: 'nodate', title: 'Sans date', items: [], drop: { due: null, plan: null, inbox: false } },
      { key: 'done', title: 'Terminées', items: [] },
    ];
    const at = (k) => g.find((x) => x.key === k).items;
    tasks.forEach((t) => {
      if (t.done) at('done').push(t);
      else if (t.plan === 'someday') at('someday').push(t);
      else if (isOverdue(t) && !t.plan) at('overdue').push(t);
      else if (!t.due) (t.inbox ? at('inbox') : at('nodate')).push(t);
      else if (t.plan === 'week') (diffDays(T, t.due) < 7 ? at('week') : at('later')).push(t);
      else if (t.plan === 'month') at('later').push(t);
      else if (t.due === T) at('today').push(t);
      else if (t.due === tm) at('tomorrow').push(t);
      else if (t.due <= weekEnd) at('week').push(t);
      else at('later').push(t);
    });
    g.forEach((x) => x.items.sort(x.key === 'later' ? (a, b) => (a.due || '').localeCompare(b.due || '') : sortTasks));
    return g.filter((x) => x.items.length || ['inbox', 'today'].includes(x.key));
  }
  if (by === 'status') {
    const cols = [{ key: 'todo', title: 'À faire', drop: { status: 'todo', done: false } }, { key: 'progress', title: 'En cours', drop: { status: 'progress', done: false } }, { key: 'waiting', title: 'En attente', drop: { status: 'waiting', done: false } }, { key: 'done', title: 'Terminé', drop: { done: true, doneAt: new Date().toISOString() } }];
    return cols.map((c) => ({ ...c, items: tasks.filter((t) => (c.key === 'done' ? t.done : !t.done && t.status === c.key)).sort(sortTasks) }));
  }
  if (by === 'priority') return [3, 2, 1, 0].map((p) => ({ key: 'p' + p, title: p ? `Priorité ${PRIORITY[p].label.toLowerCase()}` : 'Sans priorité', items: tasks.filter((t) => (t.priority || 0) === p).sort(sortTasks), drop: { priority: p } }));
  if (by === 'folder') return [...s.folders.map((f) => ({ key: f.id, title: f.name, items: tasks.filter((t) => t.folderId === f.id).sort(sortTasks), drop: { folderId: f.id } })), { key: 'none', title: 'Sans dossier', items: tasks.filter((t) => !t.folderId).sort(sortTasks), drop: { folderId: null } }];
  if (by === 'tag') return [...s.tags.map((tg) => ({ key: tg.id, title: '#' + tg.name, items: tasks.filter((t) => t.tags.includes(tg.id)).sort(sortTasks) })), { key: 'none', title: 'Sans tag', items: tasks.filter((t) => !t.tags.length).sort(sortTasks) }];
  return [{ key: 'all', title: 'Toutes', items: tasks.slice().sort(sortTasks) }];
}

export function TaskTable({ tasks }) {
  const [sort, setSort] = useState({ k: 'due', dir: 1 });
  const folders = useStore((s) => s.folders);
  const ui = useUI();
  const val = (t, k) => ({ title: t.title, due: t.due || '9999', priority: -(t.priority || 0), status: t.done ? 'z' : t.status, folder: folders.find((f) => f.id === t.folderId)?.name || '~' }[k]);
  const list = tasks.slice().sort((a, b) => String(val(a, sort.k)).localeCompare(String(val(b, sort.k))) * sort.dir);
  const th = (k, label) => <th onClick={() => setSort({ k, dir: sort.k === k ? -sort.dir : 1 })}>{label}{sort.k === k ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</th>;
  return (
    <table className="tbl">
      <thead><tr><th style={{ width: 30 }} />{th('title', 'Titre')}{th('due', 'Date')}{th('priority', 'Priorité')}{th('status', 'Statut')}{th('folder', 'Dossier')}<th>Tags</th></tr></thead>
      <tbody>
        {list.map((t) => (
          <tr key={t.id} className={ui.openId === t.id ? 'sel' : ''} onClick={() => nav.open(t.id)}>
            <td><Check item={t} size={16} /></td>
            <td className={t.done ? 'done' : ''}>{t.title}</td>
            <td className={isOverdue(t) ? 'red' : ''}>{t.plan === 'someday' ? 'Un jour' : t.due ? relDay(t.due) + (t.time ? ' ' + t.time : '') : '—'}</td>
            <td><span style={{ color: PRIORITY[t.priority || 0].color }}>{t.priority ? '⚑ ' + PRIORITY[t.priority].label : '—'}</span></td>
            <td>{t.done ? 'Terminé' : { todo: 'À faire', progress: 'En cours', waiting: 'En attente' }[t.status]}</td>
            <td><FolderChip id={t.folderId} /></td>
            <td><TagChips ids={t.tags} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function TaskBoard({ groups }) {
  const ui = useUI();
  return (
    <div className="board">
      {groups.map((g) => (
        <div key={g.key} className="board-col" {...(g.drop ? dropProps((id) => updateItem(id, g.drop)) : {})}>
          <div className="board-head"><span>{g.title}</span><span className="section-count">{g.items.length}</span></div>
          <div className="board-body">
            {g.items.map((t) => <div key={t.id} className="card-item"><ItemRow item={t} selected={ui.openId === t.id} /></div>)}
            {!g.items.length && <div className="board-empty">Déposez ici</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TasksPage() {
  const s = useStore((x) => x);
  const ui = useUI();
  const [layout, setLayout] = useState('list');
  const [group, setGroup] = useState('smart');
  const [showDone, setShowDone] = useState(false);
  const [prio, setPrio] = useState(null);
  const [text, setText] = useState('');
  const [openMenu, menuNode] = useMenu();
  const tasks = useMemo(() => tasksOf(s).filter((t) => !t.parentId && (showDone || !t.done || group === 'status' || (group === 'smart' && layout !== 'list' && false)) && (prio == null || (t.priority || 0) === prio)), [s, showDone, prio, group, layout]);
  const effGroup = layout === 'board' && group === 'smart' ? 'status' : group;
  const groups = groupTasks(tasks, effGroup, s);
  const GL = { smart: 'Intelligent', status: 'Statut', priority: 'Priorité', folder: 'Dossier', tag: 'Tag', none: 'Aucun' };
  return (
    <div className={`page ${layout !== 'list' ? 'wide' : ''}`}>
      <div className="page-head">
        <div><h1>Tâches</h1><div className="page-sub">{tasksOf(s).filter((t) => !t.done && !t.parentId).length} à faire · {tasksOf(s).filter((t) => t.done).length} terminées</div></div>
        <span className="grow" />
        <button className="btn ghost sm" onClick={(e) => openMenu(e, Object.entries(GL).map(([k, v]) => ({ label: v, active: group === k, onClick: () => setGroup(k) })))}><Icon name="board" size={13} /> Grouper : {GL[effGroup]}</button>
        <button className={`btn ghost sm ${prio != null ? 'on' : ''}`} onClick={(e) => openMenu(e, [{ label: 'Toutes priorités', active: prio == null, onClick: () => setPrio(null) }, ...PRIORITY.map((p) => ({ icon: <span style={{ color: p.color }}>⚑</span>, label: p.label, active: prio === p.v, onClick: () => setPrio(p.v) }))])}><Icon name="filter" size={13} /> Filtrer</button>
        <button className={`btn ghost sm ${showDone ? 'on' : ''}`} onClick={() => setShowDone(!showDone)}>✓ Terminées</button>
        <Segmented value={layout} onChange={setLayout} options={[{ value: 'list', icon: 'list', title: 'Liste' }, { value: 'board', icon: 'board', title: 'Tableau Kanban' }, { value: 'table', icon: 'table', title: 'Table' }]} />
      </div>
      <div className="add-line"><Icon name="plus" size={15} /><input placeholder="Nouvelle tâche… (« vendredi rapport #travail !2 »)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { createFromText(text, {}, 'task'); setText(''); } }} /></div>
      {layout === 'table' && <TaskTable tasks={tasks} />}
      {layout === 'board' && <TaskBoard groups={groups} />}
      {layout === 'list' && (
        tasks.length ? groups.map((g) => (
          <Section key={g.key} title={g.title} count={g.items.length} defaultOpen={g.key !== 'done' && g.key !== 'someday'} dropTarget={g.drop ? (id) => updateItem(id, g.drop) : undefined}>
            {g.items.map((t) => <ItemRow key={t.id} item={t} selected={ui.openId === t.id} />)}
            {!g.items.length && <div className="drop-hint">Glissez des tâches ici</div>}
          </Section>
        )) : <Empty icon="tasks" title="Aucune tâche" text="Tapez ci-dessus ou appuyez sur Ctrl+N pour ajouter votre première tâche." />
      )}
      {menuNode}
    </div>
  );
}
