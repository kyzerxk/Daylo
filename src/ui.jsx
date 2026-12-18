import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore, toggleTask, toggleHabit, isOverdue, countdown, subtasksOf, habitStreak, updateItem, getState } from './store.js';
import { relDay, todayYmd, ymd, addDays, parseYmd, fmt, cap, startOfWeek, startOfMonth, pad, diffDays } from './dates.js';
import { nav } from './nav.js';
import IOS from './icons-ios.js';

// ---------------- Icônes ----------------
const P = {
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  upcoming: <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9h18M8 2v4M16 2v4M7 13h4M7 17h7" /></>,
  calendar: <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9h18M8 2v4M16 2v4" /></>,
  notes: <><path d="M5 4h14M5 9h14M5 14h10M5 19h7" /></>,
  note: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7M9 17h5" /></>,
  tasks: <><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M8 12l3 3 5-6" /></>,
  events: <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9h18M8 2v4M16 2v4" /><circle cx="12" cy="15" r="1.6" fill="currentColor" /></>,
  habits: <><path d="M12 3c1 3 4 4.5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z" /></>,
  analytics: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  folder: <><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></>,
  tag: <><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><circle cx="8" cy="8" r="1.5" /></>,
  star: <><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  left: <><path d="M15 18l-6-6 6-6" /></>,
  right: <><path d="M9 18l6-6-6-6" /></>,
  down: <><path d="M6 9l6 6 6-6" /></>,
  up: <><path d="M18 15l-6-6-6 6" /></>,
  inbox: <><path d="M3 13h5l1 3h6l1-3h5" /><path d="M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z" /></>,
  sparkle: <><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
  more: <><circle cx="5" cy="12" r="1.4" fill="currentColor" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /><circle cx="19" cy="12" r="1.4" fill="currentColor" /></>,
  x: <><path d="M6 6l12 12M18 6L6 18" /></>,
  board: <><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="17" y="4" width="4" height="7" rx="1.5" /></>,
  list: <><path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01" /></>,
  table: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M9 4v16" /></>,
  filter: <><path d="M4 5h16l-6 8v6l-4-2v-4z" /></>,
  bell: <><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" /></>,
  pin: <><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  repeat: <><path d="M17 2l3 3-3 3M3 11V9a4 4 0 0 1 4-4h13M7 22l-3-3 3-3M21 13v2a4 4 0 0 1-4 4H4" /></>,
  sidebar: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /></>,
  rail: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M15 4v16" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  flag: <><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></>,
  sub: <><path d="M6 4v10a3 3 0 0 0 3 3h9M15 14l3 3-3 3" /></>,
  views: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3" /></>,
  moon: <><path d="M20 15A8 8 0 1 1 9 4a7 7 0 0 0 11 11z" /></>,
  send: <><path d="M4 12l16-8-6 16-2-6z" /></>,
  hourglass: <><path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9" /></>,
  play: <><path d="M7 4l13 8-13 8z" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 9" /></>,
  convert: <><path d="M4 7h13l-3-3M20 17H7l3 3" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  expand: <><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></>,
  download: <><path d="M12 4v12M6 11l6 6 6-6M4 20h16" /></>,
  upload: <><path d="M12 20V8M6 13l6-6 6 6M4 4h16" /></>,
  grip: <><circle cx="9" cy="6" r="1.2" fill="currentColor" /><circle cx="15" cy="6" r="1.2" fill="currentColor" /><circle cx="9" cy="12" r="1.2" fill="currentColor" /><circle cx="15" cy="12" r="1.2" fill="currentColor" /><circle cx="9" cy="18" r="1.2" fill="currentColor" /><circle cx="15" cy="18" r="1.2" fill="currentColor" /></>,
};
export function Icon({ name, size = 16, stroke = 1.7, className = '', style }) {
  const ios = IOS[name];
  if (ios) return <svg className={`ic ${className}`} style={style} width={size} height={size} viewBox="0 0 56 56" fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ios }} />;
  return (
    <svg className={`ic ${className}`} style={style} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name] || P.note}</svg>
  );
}

/** Tuile colorée façon Réglages iOS (glyphe blanc sur carré arrondi). */
export function Tile({ icon, color, size = 22 }) {
  return <span className="tile" style={{ '--tile': color, width: size, height: size }}><Icon name={IOS[icon + '_fill'] ? icon + '_fill' : icon} size={Math.round(size * 0.62)} /></span>;
}

export const PRIORITY = [
  { v: 0, label: 'Aucune', color: 'var(--muted)' },
  { v: 1, label: 'Basse', color: '#0090ff' },
  { v: 2, label: 'Moyenne', color: '#f5a524' },
  { v: 3, label: 'Haute', color: '#e5484d' },
];

// ---------------- Popover / Menu ----------------
export function Popover({ anchor, onClose, children, width, align = 'left', className = '' }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: -9999, left: -9999 });
  useLayoutEffect(() => {
    if (!anchor || !ref.current) return;
    const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor;
    const el = ref.current.getBoundingClientRect();
    let left = align === 'right' ? r.right - el.width : r.left;
    let top = r.bottom + 6;
    if (top + el.height > window.innerHeight - 8) top = Math.max(8, r.top - el.height - 6);
    left = Math.max(8, Math.min(left, window.innerWidth - el.width - 8));
    setPos({ top, left });
  }, [anchor]);
  useEffect(() => {
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target) && !(anchor?.contains && anchor.contains(e.target))) onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    setTimeout(() => document.addEventListener('mousedown', onDown), 0);
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey, true); };
  }, [onClose, anchor]);
  return createPortal(<div ref={ref} className={`popover ${className}`} style={{ ...pos, width }}>{children}</div>, document.body);
}

export function Menu({ anchor, items, onClose, width = 230, align }) {
  return (
    <Popover anchor={anchor} onClose={onClose} width={width} align={align} className="menu">
      {items.filter(Boolean).map((it, i) => it === '-' ? <div key={i} className="menu-sep" /> : it.header ? <div key={i} className="menu-head">{it.header}</div> : (
        <button key={i} className={`menu-item ${it.danger ? 'danger' : ''} ${it.active ? 'active' : ''}`} disabled={it.disabled} onClick={() => { it.onClick?.(); if (!it.keep) onClose(); }}>
          {it.icon && (typeof it.icon === 'string' && P[it.icon] ? <Icon name={it.icon} size={15} /> : <span className="menu-emoji">{it.icon}</span>)}
          <span className="grow">{it.label}</span>
          {it.hint && <span className="kbd-hint">{it.hint}</span>}
          {it.active && <span className="check">✓</span>}
        </button>
      ))}
    </Popover>
  );
}

export function useMenu() {
  const [m, setM] = useState(null);
  const open = (e, items, opts = {}) => { e.preventDefault(); e.stopPropagation(); setM({ anchor: opts.point ? { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, getBoundingClientRect() { return this; } } : e.currentTarget, items, ...opts }); };
  const node = m ? <Menu anchor={m.anchor} items={m.items} width={m.width} align={m.align} onClose={() => setM(null)} /> : null;
  return [open, node];
}

// ---------------- Sélecteur de date ----------------
export function DatePicker({ anchor, value, time, plan, onChange, onClose, allowTime = true, allowPlan = true }) {
  const st = useStore((s) => s.settings);
  const [month, setMonth] = useState(() => startOfMonth(value ? parseYmd(value) : new Date()));
  const [t, setT] = useState(time || '');
  const T = new Date();
  const pick = (d, p = null) => { onChange({ due: d, plan: p, time: p ? null : t || null }); onClose(); };
  const first = startOfWeek(month, st.firstDay);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const wk = Array.from({ length: 7 }, (_, i) => fmt.weekdayShort(addDays(first, i)).slice(0, 2));
  const satur = addDays(T, (6 - T.getDay() + 7) % 7 || 7);
  return (
    <Popover anchor={anchor} onClose={onClose} width={268} className="datepicker">
      <div className="dp-quick">
        <button onClick={() => pick(ymd(T))}><Icon name="today" size={14} />Aujourd'hui</button>
        <button onClick={() => pick(ymd(addDays(T, 1)))}><Icon name="upcoming" size={14} />Demain</button>
        <button onClick={() => pick(ymd(satur))}><Icon name="calendar" size={14} />Ce week-end</button>
        <button onClick={() => pick(ymd(addDays(startOfWeek(T, st.firstDay), 7)))}><Icon name="right" size={14} />Semaine pro.</button>
        {allowPlan && <button onClick={() => pick(ymd(startOfWeek(T, st.firstDay)), 'week')}><Icon name="board" size={14} />Cette semaine</button>}
        {allowPlan && <button onClick={() => pick(ymd(startOfMonth(T)), 'month')}><Icon name="table" size={14} />Ce mois</button>}
        {allowPlan && <button onClick={() => pick(null, 'someday')}><Icon name="moon" size={14} />Un jour</button>}
        <button onClick={() => { onChange({ due: null, plan: null, time: null }); onClose(); }}><Icon name="x" size={14} />Aucune date</button>
      </div>
      <div className="dp-head">
        <button className="icon-btn sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon name="left" size={14} /></button>
        <span>{cap(fmt.monthYear(month))}</span>
        <button className="icon-btn sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Icon name="right" size={14} /></button>
      </div>
      <div className="dp-grid">
        {wk.map((w, i) => <span key={i} className="dp-wd">{w}</span>)}
        {days.map((d) => {
          const k = ymd(d);
          return <button key={k} className={`dp-day ${d.getMonth() !== month.getMonth() ? 'out' : ''} ${k === ymd(T) ? 'today' : ''} ${k === value ? 'sel' : ''}`} onClick={() => pick(k)}>{d.getDate()}</button>;
        })}
      </div>
      {allowTime && (
        <div className="dp-time">
          <Icon name="clock" size={14} />
          <input type="time" value={t} onChange={(e) => setT(e.target.value)} />
          <button className="btn sm" onClick={() => { onChange({ due: value || ymd(T), plan: null, time: t || null }); onClose(); }}>OK</button>
        </div>
      )}
    </Popover>
  );
}

// ---------------- Éléments ----------------
export function Check({ item, size = 18 }) {
  const isHabit = item.kind === 'habit';
  const done = isHabit ? !!item.completions?.[todayYmd()] : item.done;
  const color = PRIORITY[item.priority || 0]?.color;
  const cls = `check-box ${done ? 'done' : ''} ${item.status === 'progress' ? 'progress' : ''} ${item.status === 'waiting' ? 'waiting' : ''} ${isHabit ? 'habit' : ''}`;
  return (
    <button className={cls} style={{ '--pc': item.priority ? color : undefined, width: size, height: size }} title={done ? 'Marquer comme non fait' : 'Terminer'}
      onClick={(e) => { e.stopPropagation(); isHabit ? toggleHabit(item.id) : toggleTask(item.id); }}>
      {done && <svg viewBox="0 0 24 24" width={size - 6} height={size - 6}><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>}
    </button>
  );
}

export function TagChips({ ids, max = 3 }) {
  const tags = useStore((s) => s.tags);
  const list = (ids || []).map((id) => tags.find((t) => t.id === id)).filter(Boolean);
  return list.slice(0, max).map((t) => <span key={t.id} className="chip" style={{ '--c': t.color }} onClick={(e) => { e.stopPropagation(); nav.go({ page: 'tag', id: t.id }); }}>{t.name}</span>);
}

export function FolderChip({ id }) {
  const f = useStore((s) => s.folders.find((x) => x.id === id));
  if (!f) return null;
  return <span className="chip folder" onClick={(e) => { e.stopPropagation(); nav.go({ page: 'folder', id: f.id }); }}><Icon name="folder" size={11} />{f.name}</span>;
}

function planLabel(t) {
  if (t.plan === 'someday') return 'Un jour';
  if (t.plan === 'week') return diffDays(t.due, ymd(startOfWeek(new Date(), getState().settings.firstDay))) === 0 ? 'Cette semaine' : `Semaine du ${fmt.dayMonth(parseYmd(t.due))}`;
  if (t.plan === 'month') return cap(fmt.month(parseYmd(t.due)));
  return null;
}

export function dragProps(item) {
  return {
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.setData('text/daylo-id', item.id); e.dataTransfer.effectAllowed = 'move'; document.body.classList.add('dragging'); },
    onDragEnd: () => document.body.classList.remove('dragging'),
  };
}
export function dropProps(onDrop) {
  return {
    onDragOver: (e) => { if (e.dataTransfer.types.includes('text/daylo-id')) { e.preventDefault(); e.currentTarget.classList.add('drop-over'); } },
    onDragLeave: (e) => e.currentTarget.classList.remove('drop-over'),
    onDrop: (e) => { e.currentTarget.classList.remove('drop-over'); const id = e.dataTransfer.getData('text/daylo-id'); if (id) { e.preventDefault(); onDrop(id, e); } },
  };
}

export function ItemRow({ item, selected, showDate = true, compact = false, onOpen }) {
  const subs = useStore((s) => (item.kind === 'task' ? subtasksOf(s, item.id) : []));
  const open = onOpen || (() => nav.open(item.id));
  const [openMenu, menuNode] = useMenu();
  const ctx = (e) => openMenu(e, itemMenu(item), { point: true });
  if (item.kind === 'event') {
    const t = item.allDay ? 'Toute la journée' : `${item.start.slice(11, 16)} – ${item.end?.slice(11, 16) || ''}`;
    return (
      <div className={`row event-row ${selected ? 'sel' : ''}`} onClick={() => open(item)} onContextMenu={ctx} {...dragProps(item)}>
        <span className="ev-dot" style={{ background: item.color || 'var(--accent)' }} />
        <div className="row-main">
          <div className="row-title">{item.title || 'Sans titre'}</div>
          {!compact && <div className="row-meta">
            {showDate && <span>{relDay(item.start.slice(0, 10))}</span>}<span>{t}</span>
            {item.location && <span><Icon name="pin" size={11} /> {item.location}</span>}
            <TagChips ids={item.tags} />
            {item.url && <a className="chip join" href={item.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Rejoindre</a>}
          </div>}
        </div>
        {menuNode}
      </div>
    );
  }
  if (item.kind === 'note') {
    return (
      <div className={`row note-row ${selected ? 'sel' : ''}`} onClick={() => nav.go({ page: 'note', id: item.id })} onContextMenu={ctx} {...dragProps(item)}>
        <span className="note-ic">{item.icon || <Icon name="note" size={15} />}</span>
        <div className="row-main"><div className="row-title">{item.title || 'Sans titre'}</div>
          {!compact && <div className="row-meta"><span>Modifiée {relDay(item.updatedAt.slice(0, 10)).toLowerCase()}</span><FolderChip id={item.folderId} /><TagChips ids={item.tags} /></div>}
        </div>
        {menuNode}
      </div>
    );
  }
  if (item.kind === 'habit') {
    const streak = habitStreak(item);
    return (
      <div className={`row task-row ${selected ? 'sel' : ''}`} onClick={() => open(item)} onContextMenu={ctx}>
        <Check item={item} />
        <div className="row-main"><div className={`row-title ${item.completions?.[todayYmd()] ? 'done' : ''}`}>{item.title}</div>
          {!compact && <div className="row-meta">{item.time && <span>{item.time}</span>}<span className="chip habit"><Icon name="repeat" size={10} /> {repeatLabel(item.repeat)}</span>{streak > 0 && <span className="chip streak">🔥 {streak}</span>}<TagChips ids={item.tags} /></div>}
        </div>
        {menuNode}
      </div>
    );
  }
  const overdue = isOverdue(item);
  const cd = countdown(item);
  const pl = planLabel(item);
  const subDone = subs.filter((s) => s.done).length;
  return (
    <div className={`row task-row ${selected ? 'sel' : ''} ${item.done ? 'is-done' : ''}`} onClick={() => open(item)} onContextMenu={ctx} {...dragProps(item)}>
      <Check item={item} />
      <div className="row-main">
        <div className={`row-title ${item.done ? 'done' : ''}`}>{item.favorite && <span className="fav">★</span>}{item.title || 'Sans titre'}</div>
        {!compact && (
          <div className="row-meta">
            {showDate && item.due && !item.plan && <span className={overdue ? 'red' : ''}>{relDay(item.due)}</span>}
            {pl && <span className="chip plan">{pl}</span>}
            {item.time && <span className={overdue ? 'red' : 'accent'}>{item.time}</span>}
            {item.status === 'progress' && <span className="chip progress">En cours</span>}
            {item.status === 'waiting' && <span className="chip waiting"><Icon name="hourglass" size={10} />En attente{item.waitUntil ? ` · ${relDay(item.waitUntil)}` : ''}</span>}
            {cd && !overdue && <span className="chip muted">{cd}</span>}
            {subs.length > 0 && <span className="chip muted"><Icon name="sub" size={10} />{subDone}/{subs.length}</span>}
            {item.reminder && <span className="muted-ic"><Icon name="bell" size={11} /></span>}
            {item.location && <span className="muted-ic"><Icon name="pin" size={11} /></span>}
            <FolderChip id={item.folderId} />
            <TagChips ids={item.tags} />
          </div>
        )}
      </div>
      {menuNode}
    </div>
  );
}

export function repeatLabel(r) {
  if (!r) return 'Quotidien';
  const d = r.days || [];
  if (d.length === 7) return 'Chaque jour';
  if (d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x))) return 'En semaine';
  if (d.length === 2 && d.includes(0) && d.includes(6)) return 'Le week-end';
  const names = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
  return d.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => names[x]).join(', ');
}

// Menu contextuel commun à tous les items
import { trashItem, duplicateItem, convertItem } from './store.js';
export function itemMenu(item) {
  const fav = { icon: 'star', label: item.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris', onClick: () => updateItem(item.id, { favorite: !item.favorite }) };
  const base = [
    { icon: 'expand', label: 'Ouvrir', onClick: () => (item.kind === 'note' ? nav.go({ page: 'note', id: item.id }) : nav.open(item.id)) },
    fav,
    item.kind === 'task' && { icon: 'today', label: "Pour aujourd'hui", onClick: () => updateItem(item.id, { due: todayYmd(), plan: null }) },
    item.kind === 'task' && { icon: 'upcoming', label: 'Pour demain', onClick: () => updateItem(item.id, { due: ymd(addDays(new Date(), 1)), plan: null }) },
    item.kind === 'task' && { icon: 'play', label: item.status === 'progress' ? 'Arrêter « en cours »' : 'Marquer en cours', onClick: () => updateItem(item.id, { status: item.status === 'progress' ? 'todo' : 'progress' }) },
    '-',
    { icon: 'copy', label: 'Dupliquer', onClick: () => duplicateItem(item.id) },
    item.kind !== 'note' && { icon: 'convert', label: 'Convertir en note', onClick: () => convertItem(item.id, 'note') },
    item.kind !== 'task' && { icon: 'convert', label: 'Convertir en tâche', onClick: () => convertItem(item.id, 'task') },
    item.kind !== 'event' && item.kind !== 'habit' && { icon: 'convert', label: 'Convertir en événement', onClick: () => convertItem(item.id, 'event') },
    item.kind === 'task' && { icon: 'repeat', label: 'Transformer en habitude', onClick: () => convertItem(item.id, 'habit') },
    '-',
    { icon: 'trash', label: 'Mettre à la corbeille', danger: true, hint: 'Suppr', onClick: () => { trashItem(item.id); nav.closeIf(item.id); } },
  ];
  return base;
}

export function Empty({ icon = 'sparkle', title, text, children }) {
  return (
    <div className="empty">
      <div className="empty-ic"><Icon name={icon} size={22} /></div>
      <div className="empty-title">{title}</div>
      {text && <div className="empty-text">{text}</div>}
      {children}
    </div>
  );
}

export function Section({ title, count, children, right, collapsible = true, defaultOpen = true, dropTarget }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="section" {...(dropTarget ? dropProps(dropTarget) : {})}>
      <div className="section-head" onClick={() => collapsible && setOpen(!open)}>
        {collapsible && <Icon name="down" size={12} className={open ? '' : 'rot'} />}
        <span className="section-title">{title}</span>
        {count != null && <span className="section-count">{count}</span>}
        <span className="grow" />
        {right}
      </div>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}

export function Segmented({ value, options, onChange }) {
  return (
    <div className="segmented">
      {options.map((o) => <button key={o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)} title={o.title || o.label}>{o.icon ? <Icon name={o.icon} size={14} /> : null}{o.label && <span>{o.label}</span>}</button>)}
    </div>
  );
}

export function Modal({ onClose, children, width = 520, className = '' }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${className}`} style={{ width }}>{children}</div>
    </div>, document.body);
}

export function Toasts() {
  const [list, setList] = useState([]);
  useEffect(() => {
    toastFn = (msg, action) => { const id = Math.random(); setList((l) => [...l, { id, msg, action }]); setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 4000); };
  }, []);
  return <div className="toasts">{list.map((t) => <div key={t.id} className="toast">{t.msg}{t.action && <button onClick={() => { t.action.onClick(); setList((l) => l.filter((x) => x.id !== t.id)); }}>{t.action.label}</button>}</div>)}</div>;
}
let toastFn = () => {};
export const toast = (msg, action) => toastFn(msg, action);
export { pad };
