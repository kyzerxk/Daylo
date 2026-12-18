import React, { useEffect, useRef, useState } from 'react';
import { useStore, updateItem, addItem, subtasksOf, addTag, habitStreak, habitBest, habitRate, toggleHabit, habitDueOn, EVENT_COLORS, getState, trashItem, undo } from '../store.js';
import { Icon, Check, DatePicker, Menu, useMenu, PRIORITY, ItemRow, itemMenu, repeatLabel, TagChips, toast } from '../ui.jsx';
import { nav } from '../nav.js';
import { relDay, todayYmd, ymd, addDays, parseYmd, startOfMonth, startOfWeek, fmt, cap, parseDT, toDT, addMinutes } from '../dates.js';
import { parseQuick } from '../quickadd.js';
import Editor from './Editor.jsx';

function AutoTitle({ value, onChange, className = '', placeholder = 'Sans titre', autoFocus }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [value]);
  return <textarea ref={ref} rows={1} className={`title-input ${className}`} value={value} placeholder={placeholder} autoFocus={autoFocus}
    onChange={(e) => onChange(e.target.value.replace(/\n/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />;
}

export function FolderTagBadges({ item }) {
  const folders = useStore((s) => s.folders);
  const tags = useStore((s) => s.tags);
  const [openMenu, menuNode] = useMenu();
  const folder = folders.find((f) => f.id === item.folderId);
  return (
    <>
      <button className="badge" onClick={(e) => openMenu(e, [
        { header: 'Dossier' },
        { icon: 'x', label: 'Aucun dossier', active: !item.folderId, onClick: () => updateItem(item.id, { folderId: null }) },
        ...folders.map((f) => ({ icon: 'folder', label: f.name, active: f.id === item.folderId, onClick: () => updateItem(item.id, { folderId: f.id }) })),
      ])}><Icon name="folder" size={12} />{folder ? folder.name : 'Dossier'}</button>
      <TagChips ids={item.tags} max={10} />
      <button className="badge" onClick={(e) => openMenu(e, [
        { header: 'Tags' },
        ...tags.map((t) => ({ icon: <span className="tag-dot" style={{ background: t.color }} />, label: t.name, active: item.tags.includes(t.id), keep: true, onClick: () => updateItem(item.id, (it) => ({ tags: it.tags.includes(t.id) ? it.tags.filter((x) => x !== t.id) : [...it.tags, t.id] })) })),
        '-',
        { icon: 'plus', label: 'Nouveau tag…', onClick: () => { const n = prompt('Nom du tag'); if (n) { const t = addTag(n.replace(/^#/, '')); updateItem(item.id, (it) => ({ tags: [...it.tags, t.id] })); } } },
      ])}><Icon name="tag" size={12} />{item.tags.length ? '' : 'Tag'}<Icon name="plus" size={10} /></button>
      {menuNode}
    </>
  );
}

function Header({ item, children }) {
  const [openMenu, menuNode] = useMenu();
  return (
    <div className="detail-top">
      <span className="detail-kind">{{ task: 'Tâche', event: 'Événement', habit: 'Habitude', note: 'Note' }[item.kind]}</span>
      <span className="grow" />
      {children}
      <button className={`icon-btn sm ${item.favorite ? 'fav-on' : ''}`} title="Favori" onClick={() => updateItem(item.id, { favorite: !item.favorite })}><Icon name="star" size={14} /></button>
      <button className="icon-btn sm" title="Plus" onClick={(e) => openMenu(e, itemMenu(item), { align: 'right' })}><Icon name="more" size={14} /></button>
      <button className="icon-btn sm" title="Fermer (Échap)" onClick={() => nav.close()}><Icon name="x" size={14} /></button>
      {menuNode}
    </div>
  );
}

function TaskDetail({ item }) {
  const subs = useStore((s) => subtasksOf(s, item.id));
  const parent = useStore((s) => (item.parentId ? s.items[item.parentId] : null));
  const [dp, setDp] = useState(null);
  const [newSub, setNewSub] = useState('');
  const [openMenu, menuNode] = useMenu();
  const addSub = () => {
    if (!newSub.trim()) return;
    const p = parseQuick(newSub);
    addItem('task', { title: p.title || newSub, parentId: item.id, due: p.due, time: p.time, priority: p.priority, folderId: item.folderId, inbox: false });
    setNewSub('');
  };
  const dateLabel = item.plan === 'someday' ? 'Un jour' : item.plan === 'week' ? 'Cette semaine' : item.plan === 'month' ? 'Ce mois' : item.due ? `${relDay(item.due)}${item.time ? ', ' + item.time : ''}` : 'Date';
  return (
    <div className="detail">
      <Header item={item} />
      {parent && <button className="crumb" onClick={() => nav.open(parent.id)}><Icon name="left" size={11} /> {parent.title}</button>}
      <div className="detail-title-row">
        <Check item={item} size={22} />
        <AutoTitle value={item.title} onChange={(v) => updateItem(item.id, { title: v }, false)} className={item.done ? 'done' : ''} />
      </div>
      <div className="badges">
        <button className={`badge ${item.due && item.due < todayYmd() && !item.done ? 'red' : item.due === todayYmd() ? 'accent' : ''}`} onClick={(e) => setDp(e.currentTarget)}><Icon name="calendar" size={12} />{dateLabel}</button>
        <button className="badge" style={{ color: item.priority ? PRIORITY[item.priority].color : undefined }} onClick={(e) => openMenu(e, PRIORITY.map((p) => ({ icon: <span className="flag" style={{ color: p.color }}>⚑</span>, label: p.label, active: item.priority === p.v, onClick: () => updateItem(item.id, { priority: p.v }) })))}><Icon name="flag" size={12} />{item.priority ? PRIORITY[item.priority].label : 'Priorité'}</button>
        <button className={`badge ${item.status !== 'todo' ? 'accent' : ''}`} onClick={(e) => openMenu(e, [
          { icon: 'tasks', label: 'À faire', active: item.status === 'todo', onClick: () => updateItem(item.id, { status: 'todo', waitUntil: null }) },
          { icon: 'play', label: 'En cours', active: item.status === 'progress', onClick: () => updateItem(item.id, { status: 'progress', waitUntil: null }) },
          { icon: 'hourglass', label: 'En attente…', active: item.status === 'waiting', onClick: () => { const d = prompt('En attente jusqu’au (AAAA-MM-JJ, vide = sans date)', ymd(addDays(new Date(), 3))); updateItem(item.id, { status: 'waiting', waitUntil: d || null, due: d || item.due }); } },
        ])}><Icon name={item.status === 'progress' ? 'play' : item.status === 'waiting' ? 'hourglass' : 'tasks'} size={12} />{{ todo: 'À faire', progress: 'En cours', waiting: `En attente${item.waitUntil ? ' · ' + relDay(item.waitUntil) : ''}` }[item.status]}</button>
        <label className={`badge ${item.reminder ? 'accent' : ''}`} title="Rappel">
          <Icon name="bell" size={12} />
          <input type="datetime-local" value={item.reminder ? toDT(new Date(item.reminder)) : ''} onChange={(e) => updateItem(item.id, { reminder: e.target.value ? new Date(e.target.value).toISOString() : null, notified: false })} />
          {!item.reminder && 'Rappel'}
        </label>
        <button className="badge" onClick={(e) => openMenu(e, [15, 30, 45, 60, 90, 120, 180, 240].map((m) => ({ label: m < 60 ? `${m} min` : `${m / 60} h`, active: item.duration === m, onClick: () => updateItem(item.id, { duration: m }) })).concat(['-', { label: 'Aucune durée', onClick: () => updateItem(item.id, { duration: null }) }]))}><Icon name="clock" size={12} />{item.duration ? (item.duration < 60 ? `${item.duration} min` : `${item.duration / 60} h`) : 'Durée'}</button>
        <label className="badge loc"><Icon name="pin" size={12} /><input placeholder="Lieu" value={item.location || ''} onChange={(e) => updateItem(item.id, { location: e.target.value }, false)} /></label>
        <FolderTagBadges item={item} />
      </div>
      <div className="subtasks">
        {subs.map((s) => <ItemRow key={s.id} item={s} showDate />)}
        <div className="sub-add"><Icon name="plus" size={14} /><input placeholder="Ajouter une sous-tâche…" value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSub()} /></div>
      </div>
      <div className="detail-note"><Editor item={item} compact placeholder="Ajouter une note… (tapez / pour les blocs)" /></div>
      <div className="detail-foot">Créée {relDay(item.createdAt.slice(0, 10)).toLowerCase()} · modifiée {relDay(item.updatedAt.slice(0, 10)).toLowerCase()}{item.doneAt ? ` · terminée ${relDay(item.doneAt.slice(0, 10)).toLowerCase()}` : ''}</div>
      {dp && <DatePicker anchor={dp} value={item.due} time={item.time} plan={item.plan} onChange={(v) => updateItem(item.id, v)} onClose={() => setDp(null)} />}
      {menuNode}
    </div>
  );
}

function EventDetail({ item }) {
  const [openMenu, menuNode] = useMenu();
  const s = parseDT(item.start); const e = parseDT(item.end || item.start);
  const setStart = (v) => { const ns = parseDT(v); const dur = e - s; updateItem(item.id, { start: v, end: toDT(new Date(ns.getTime() + Math.max(dur, 0))), notified: false }); };
  return (
    <div className="detail">
      <Header item={item}>{item.url && <a className="btn sm accent" href={item.url} target="_blank" rel="noreferrer">Rejoindre</a>}</Header>
      <div className="detail-title-row">
        <button className="ev-swatch" style={{ background: item.color || 'var(--accent)' }} onClick={(ev) => openMenu(ev, EVENT_COLORS.map((c) => ({ icon: <span className="tag-dot" style={{ background: c }} />, label: c === item.color ? 'Couleur actuelle' : 'Couleur', onClick: () => updateItem(item.id, { color: c }) })))} />
        <AutoTitle value={item.title} onChange={(v) => updateItem(item.id, { title: v }, false)} />
      </div>
      <div className="ev-form">
        <label className="row-field"><span>Toute la journée</span><input type="checkbox" checked={!!item.allDay} onChange={(ev) => updateItem(item.id, { allDay: ev.target.checked })} /></label>
        {item.allDay ? (
          <>
            <label className="row-field"><span>Début</span><input type="date" value={item.start.slice(0, 10)} onChange={(ev) => updateItem(item.id, { start: ev.target.value + 'T00:00', end: (item.end.slice(0, 10) < ev.target.value ? ev.target.value : item.end.slice(0, 10)) + 'T23:59' })} /></label>
            <label className="row-field"><span>Fin</span><input type="date" value={item.end.slice(0, 10)} onChange={(ev) => updateItem(item.id, { end: ev.target.value + 'T23:59' })} /></label>
          </>
        ) : (
          <>
            <label className="row-field"><span>Début</span><input type="datetime-local" value={item.start} onChange={(ev) => ev.target.value && setStart(ev.target.value)} /></label>
            <label className="row-field"><span>Fin</span><input type="datetime-local" value={item.end} onChange={(ev) => ev.target.value && updateItem(item.id, { end: ev.target.value })} /></label>
          </>
        )}
        <label className="row-field"><span>Rappel</span>
          <select value={item.reminderMin ?? ''} onChange={(ev) => updateItem(item.id, { reminderMin: ev.target.value === '' ? null : Number(ev.target.value), notified: false })}>
            <option value="">Aucun</option><option value="0">À l'heure</option><option value="5">5 min avant</option><option value="10">10 min avant</option><option value="15">15 min avant</option><option value="30">30 min avant</option><option value="60">1 h avant</option><option value="1440">1 jour avant</option>
          </select>
        </label>
        <label className="row-field"><span>Lieu</span><input placeholder="Ajouter un lieu" value={item.location || ''} onChange={(ev) => updateItem(item.id, { location: ev.target.value }, false)} /></label>
        <label className="row-field"><span>Lien visio</span><input placeholder="https://meet…" value={item.url || ''} onChange={(ev) => updateItem(item.id, { url: ev.target.value }, false)} /></label>
      </div>
      <div className="badges"><FolderTagBadges item={item} /></div>
      <div className="detail-note"><Editor item={item} compact placeholder="Ordre du jour, notes de réunion…" /></div>
      {menuNode}
    </div>
  );
}

function HabitDetail({ item }) {
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const fd = useStore((s) => s.settings.firstDay);
  const days = item.repeat?.days || [0, 1, 2, 3, 4, 5, 6];
  const toggleDay = (d) => { const nd = days.includes(d) ? days.filter((x) => x !== d) : [...days, d]; if (nd.length) updateItem(item.id, { repeat: { freq: nd.length === 7 ? 'daily' : 'weekly', days: nd } }); };
  const first = startOfWeek(month, fd);
  const grid = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const order = [0, 1, 2, 3, 4, 5, 6].map((i) => (i + fd) % 7);
  const names = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  return (
    <div className="detail">
      <Header item={item} />
      <div className="detail-title-row"><Check item={item} size={22} /><AutoTitle value={item.title} onChange={(v) => updateItem(item.id, { title: v }, false)} /></div>
      <div className="habit-stats">
        <div><b>🔥 {habitStreak(item)}</b><span>Série actuelle</span></div>
        <div><b>{habitBest(item)}</b><span>Meilleure série</span></div>
        <div><b>{habitRate(item, 30)}%</b><span>Sur 30 jours</span></div>
        <div><b>{Object.keys(item.completions || {}).length}</b><span>Au total</span></div>
      </div>
      <div className="field-label">Répéter — {repeatLabel(item.repeat)}</div>
      <div className="day-toggles">{order.map((d) => <button key={d} className={days.includes(d) ? 'on' : ''} onClick={() => toggleDay(d)}>{names[d]}</button>)}</div>
      <div className="ev-form">
        <label className="row-field"><span>Heure</span><input type="time" value={item.time || ''} onChange={(e) => updateItem(item.id, { time: e.target.value || null })} /></label>
        <label className="row-field"><span>Rappel à l'heure</span><input type="checkbox" checked={!!item.reminder} onChange={(e) => updateItem(item.id, { reminder: e.target.checked })} /></label>
        <label className="row-field"><span>Début</span><input type="date" value={item.startDate || ''} onChange={(e) => updateItem(item.id, { startDate: e.target.value || todayYmd() })} /></label>
      </div>
      <div className="hm-head">
        <button className="icon-btn sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon name="left" size={13} /></button>
        <span>{cap(fmt.monthYear(month))}</span>
        <button className="icon-btn sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Icon name="right" size={13} /></button>
      </div>
      <div className="hm-grid">
        {order.map((d) => <span key={d} className="dp-wd">{names[d]}</span>)}
        {grid.map((d) => {
          const k = ymd(d); const due = habitDueOn(item, k); const done = item.completions?.[k]; const future = k > todayYmd();
          return <button key={k} disabled={future} className={`hm-day ${d.getMonth() !== month.getMonth() ? 'out' : ''} ${done ? 'done' : ''} ${due ? 'due' : ''} ${k === todayYmd() ? 'today' : ''}`} onClick={() => toggleHabit(item.id, k)}>{d.getDate()}</button>;
        })}
      </div>
      <div className="badges"><FolderTagBadges item={item} /></div>
      <div className="detail-note"><Editor item={item} compact placeholder="Pourquoi cette habitude ? Notes…" /></div>
    </div>
  );
}

function GoNote({ id }) { useEffect(() => { nav.close(); nav.go({ page: 'note', id }); }, [id]); return null; }

export default function ItemDetail({ id }) {
  const item = useStore((s) => s.items[id]);
  if (!item) return null;
  if (item.deletedAt) return (
    <div className="detail"><Header item={item} /><div className="muted pad">Cet élément est dans la corbeille.</div></div>
  );
  if (item.kind === 'event') return <EventDetail item={item} />;
  if (item.kind === 'habit') return <HabitDetail item={item} />;
  if (item.kind === 'note') return <GoNote id={id} />;
  return <TaskDetail item={item} />;
}
