import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore, eventsOf, tasksOf, updateItem, getState, toggleTask, setSettings } from '../store.js';
import { Icon, Segmented, Popover, Check, dropProps, dragProps } from '../ui.jsx';
import { useUI, nav } from '../nav.js';
import { ymd, addDays, parseYmd, parseDT, toDT, fmt, cap, startOfWeek, startOfMonth, todayYmd, pad, hhmm } from '../dates.js';
import { createFromText } from '../actions.js';

const H = 48; // hauteur d'une heure (px)
const SNAP = 15;

function layoutCol(items) {
  // items: {id, s, e} en minutes ; renvoie lane & lanes
  const sorted = [...items].sort((a, b) => a.s - b.s || b.e - a.e);
  const out = []; let cluster = []; let clusterEnd = -1;
  const flush = () => {
    const lanes = [];
    cluster.forEach((it) => { let l = lanes.findIndex((end) => end <= it.s); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = it.e; it.lane = l; });
    cluster.forEach((it) => { it.lanes = lanes.length; out.push(it); });
    cluster = [];
  };
  sorted.forEach((it) => { if (it.s >= clusterEnd && cluster.length) flush(); cluster.push(it); clusterEnd = Math.max(clusterEnd, it.e); });
  if (cluster.length) flush();
  return out;
}

function rangeTitle(view, anchor, days) {
  if (view === 'month') return cap(fmt.monthYear(anchor));
  if (view === 'day') return cap(fmt.long(anchor));
  const a = days[0], b = days[days.length - 1];
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${b.getDate()} ${fmt.monthYear(b)}`;
  return `${fmt.dayMonth(a)} – ${fmt.dayMonth(b)} ${b.getFullYear()}`;
}

export default function CalendarPage() {
  const settings = useStore((s) => s.settings);
  const [view, setView] = useState(settings.calendarView || 'week');
  const [anchor, setAnchor] = useState(new Date());
  const fd = settings.firstDay;
  const days = useMemo(() => {
    if (view === 'day') return [new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())];
    if (view === '3day') return [0, 1, 2].map((i) => addDays(new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate()), i));
    if (view === 'week') { const s = startOfWeek(anchor, fd); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); }
    return [];
  }, [view, anchor, fd]);
  const step = (dir) => {
    if (view === 'month') setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1));
    else setAnchor(addDays(anchor, dir * (view === 'day' ? 1 : view === '3day' ? 3 : 7)));
  };
  useEffect(() => {
    const k = (e) => {
      const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); if (e.key === 't') setAnchor(new Date());
      if (e.key === 'd') setView('day'); if (e.key === 'w') setView('week'); if (e.key === 'm') setView('month'); if (e.key === '3') setView('3day');
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  return (
    <div className="page cal-page">
      <div className="page-head">
        <div><h1>{rangeTitle(view, anchor, days)}</h1></div>
        <span className="grow" />
        <Segmented value={view} onChange={(v) => { setView(v); setSettings({ calendarView: v }); }} options={[{ value: 'day', label: 'Jour' }, { value: '3day', label: '3 jours' }, { value: 'week', label: 'Semaine' }, { value: 'month', label: 'Mois' }]} />
        <button className="btn ghost sm" onClick={() => setAnchor(new Date())}>Aujourd'hui</button>
        <button className="icon-btn" onClick={() => step(-1)}><Icon name="left" /></button>
        <button className="icon-btn" onClick={() => step(1)}><Icon name="right" /></button>
      </div>
      {view === 'month' ? <MonthGrid anchor={anchor} fd={fd} onDay={(d) => { setAnchor(d); setView('day'); }} /> : <TimeGrid days={days} />}
    </div>
  );
}

function TimeGrid({ days }) {
  const s = useStore((x) => x);
  const ui = useUI();
  const settings = s.settings;
  const scroller = useRef(null);
  const colsRef = useRef(null);
  const [drag, setDrag] = useState(null); // { id, mode: move|resize|create, dayIdx, s, e, moved }
  const [create, setCreate] = useState(null); // { day, s, e, anchor }
  const [now, setNow] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(i); }, []);
  useLayoutEffect(() => { if (scroller.current) scroller.current.scrollTop = Math.max(0, (settings.workStart || 8) * H - 16); }, []); // eslint-disable-line

  const keys = days.map(ymd);
  const perDay = useMemo(() => keys.map((k) => {
    const items = [];
    eventsOf(s).forEach((e) => {
      if (e.allDay) return;
      const st = parseDT(e.start), en = parseDT(e.end || e.start);
      const ds = parseYmd(k), de = addDays(ds, 1);
      if (en <= ds || st >= de) return;
      const sm = st < ds ? 0 : st.getHours() * 60 + st.getMinutes();
      const em = en >= de ? 1440 : en.getHours() * 60 + en.getMinutes();
      items.push({ id: e.id, s: sm, e: Math.max(em, sm + 15), item: e });
    });
    tasksOf(s).forEach((t) => {
      if (t.due !== k || !t.time || t.parentId) return;
      const sm = Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3, 5));
      items.push({ id: t.id, s: sm, e: Math.min(1440, sm + (t.duration || 30)), item: t });
    });
    return layoutCol(items);
  }), [s, keys.join()]); // eslint-disable-line
  const allDay = keys.map((k) => [
    ...eventsOf(s).filter((e) => e.allDay && e.start.slice(0, 10) <= k && (e.end || e.start).slice(0, 10) >= k),
    ...(settings.showDueTasksInCalendar ? tasksOf(s).filter((t) => t.due === k && !t.time && !t.plan && !t.parentId) : []),
  ]);

  const posToSlot = (clientX, clientY) => {
    const cols = colsRef.current.querySelectorAll('.tg-col');
    let dayIdx = 0;
    cols.forEach((c, i) => { const r = c.getBoundingClientRect(); if (clientX >= r.left) dayIdx = i; });
    const r = cols[0].getBoundingClientRect();
    const mins = Math.max(0, Math.min(1440 - SNAP, Math.round(((clientY - r.top) / H) * 60 / SNAP) * SNAP));
    return { dayIdx, mins };
  };

  useEffect(() => {
    if (!drag) return;
    const move = (e) => {
      const { dayIdx, mins } = posToSlot(e.clientX, e.clientY);
      setDrag((d) => {
        if (!d) return d;
        const moved = d.moved || Math.abs(e.clientY - d.y0) > 4 || Math.abs(e.clientX - d.x0) > 4;
        if (d.mode === 'move') { const len = d.e0 - d.s0; const ns = Math.max(0, Math.min(1440 - len, mins - d.grab)); return { ...d, moved, dayIdx, s: ns, e: ns + len }; }
        if (d.mode === 'resize') return { ...d, moved, e: Math.max(d.s + SNAP, mins + SNAP) };
        if (d.mode === 'create') { const a = Math.min(d.s0, mins), b = Math.max(d.s0 + SNAP, mins + SNAP); return { ...d, moved, s: a, e: b }; }
        return d;
      });
    };
    const up = (e) => {
      setDrag((d) => {
        if (!d) return null;
        const it = d.id ? getState().items[d.id] : null;
        if (d.mode === 'create') {
          const sMin = d.moved ? d.s : d.s0; const eMin = d.moved ? d.e : d.s0 + (settings.defaultEventMin || 60);
          setCreate({ day: keys[d.dayIdx], s: sMin, e: Math.min(eMin, 1440), anchor: { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, getBoundingClientRect() { return this; } } });
          return null;
        }
        if (!d.moved) { if (it) nav.open(it.id); return null; }
        const day = keys[d.dayIdx];
        if (it?.kind === 'event') {
          if (d.mode === 'move') { const st = parseYmd(day); st.setMinutes(d.s); const en = parseYmd(day); en.setMinutes(d.e); updateItem(it.id, { start: toDT(st), end: toDT(en), notified: false }); }
          else { const en = parseDT(it.start); en.setHours(0, 0, 0, 0); en.setMinutes(d.e); if (keys[d.dayIdx] !== it.start.slice(0, 10)) { const x = parseYmd(keys[d.dayIdx]); x.setMinutes(d.e); updateItem(it.id, { end: toDT(x) }); } else updateItem(it.id, { end: toDT(en) }); }
        }
        if (it?.kind === 'task') {
          if (d.mode === 'move') updateItem(it.id, { due: day, time: hhmm(d.s), plan: null });
          else updateItem(it.id, { duration: d.e - d.s });
        }
        return null;
      });
    };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
  }, [!!drag]); // eslint-disable-line

  const startItemDrag = (e, b, dayIdx, mode) => {
    if (e.button !== 0) return;
    e.stopPropagation(); e.preventDefault();
    const { mins } = posToSlot(e.clientX, e.clientY);
    setDrag({ id: b.id, mode, dayIdx, s: b.s, e: b.e, s0: b.s, e0: b.e, grab: mins - b.s, x0: e.clientX, y0: e.clientY, moved: false });
  };
  const startCreate = (e, dayIdx) => {
    if (e.button !== 0 || e.target.closest('.tg-item')) return;
    const { mins } = posToSlot(e.clientX, e.clientY);
    setDrag({ mode: 'create', dayIdx, s0: mins, s: mins, e: mins + SNAP, x0: e.clientX, y0: e.clientY, moved: false });
  };

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const ws = settings.workStart ?? 8, we = settings.workEnd ?? 19;
  return (
    <div className="timegrid">
      <div className="tg-head">
        <div className="tg-gutter" />
        {days.map((d, i) => (
          <div key={i} className={`tg-dayhead ${keys[i] === todayYmd() ? 'today' : ''}`}>
            <span className="tg-wd">{fmt.weekdayShort(d)}</span><span className="tg-dn">{d.getDate()}</span>
          </div>
        ))}
      </div>
      <div className="tg-allday">
        <div className="tg-gutter small muted">journée</div>
        {allDay.map((list, i) => (
          <div key={i} className="tg-ad-col" {...dropProps((id) => { const it = getState().items[id]; if (it?.kind === 'task') updateItem(id, { due: keys[i], time: null, plan: null }); })}>
            {list.map((it) => it.kind === 'event' ? (
              <div key={it.id} className="ad-chip" style={{ '--c': it.color || 'var(--accent)' }} onClick={() => nav.open(it.id)} {...dragProps(it)}>{it.title}</div>
            ) : (
              <div key={it.id} className={`ad-chip task ${it.done ? 'done' : ''}`} onClick={() => nav.open(it.id)} {...dragProps(it)}><Check item={it} size={13} /> {it.title}</div>
            ))}
          </div>
        ))}
      </div>
      <div className="tg-scroll" ref={scroller}>
        <div className="tg-body" style={{ height: 24 * H }}>
          <div className="tg-gutter">
            {Array.from({ length: 24 }, (_, h) => <div key={h} className="tg-hour" style={{ top: h * H }}>{h ? `${pad(h)}:00` : ''}</div>)}
          </div>
          <div className="tg-cols" ref={colsRef}>
            {days.map((d, i) => (
              <div key={i} className={`tg-col ${keys[i] === todayYmd() ? 'today' : ''}`} onMouseDown={(e) => startCreate(e, i)}
                onDragOver={(e) => { if (e.dataTransfer.types.includes('text/daylo-id')) e.preventDefault(); }}
                onDrop={(e) => { const id = e.dataTransfer.getData('text/daylo-id'); if (!id) return; e.preventDefault(); const { mins } = posToSlot(e.clientX, e.clientY); const it = getState().items[id]; if (it?.kind === 'task') updateItem(id, { due: keys[i], time: hhmm(mins), plan: null }); if (it?.kind === 'event') { const dur = parseDT(it.end) - parseDT(it.start); const st = parseYmd(keys[i]); st.setMinutes(mins); updateItem(id, { start: toDT(st), end: toDT(new Date(st.getTime() + dur)), allDay: false }); } }}>
                <div className="tg-off" style={{ top: 0, height: ws * H }} />
                <div className="tg-off" style={{ top: we * H, height: (24 - we) * H }} />
                {Array.from({ length: 24 }, (_, h) => <div key={h} className="tg-line" style={{ top: h * H }} />)}
                {perDay[i].map((b) => {
                  const dragging = drag && drag.id === b.id && drag.moved;
                  if (dragging && drag.mode === 'move' && drag.dayIdx !== i) return null;
                  const sMin = dragging ? drag.s : b.s; const eMin = dragging ? drag.e : b.e;
                  const it = b.item; const isTask = it.kind === 'task';
                  const width = dragging ? 100 : 100 / b.lanes; const left = dragging ? 0 : b.lane * width;
                  return (
                    <div key={b.id} className={`tg-item ${isTask ? 'task' : 'event'} ${ui.openId === b.id ? 'sel' : ''} ${dragging ? 'dragging' : ''} ${it.done ? 'done' : ''}`}
                      style={{ top: (sMin / 60) * H, height: Math.max(18, ((eMin - sMin) / 60) * H - 2), left: `calc(${left}% + 2px)`, width: `calc(${width}% - 4px)`, '--c': it.color || (isTask ? 'var(--text-2)' : 'var(--accent)') }}
                      onMouseDown={(e) => startItemDrag(e, b, i, 'move')}>
                      <div className="tg-item-title">{isTask && <Check item={it} size={13} />}<span>{it.title || 'Sans titre'}</span></div>
                      {eMin - sMin >= 40 && <div className="tg-item-time">{hhmm(sMin)} – {hhmm(eMin % 1440)}{it.location ? ` · ${it.location}` : ''}</div>}
                      <div className="tg-resize" onMouseDown={(e) => startItemDrag(e, b, i, 'resize')} />
                    </div>
                  );
                })}
                {drag?.mode === 'move' && drag.moved && drag.dayIdx === i && !perDay[i].some((b) => b.id === drag.id) && (() => {
                  const it = getState().items[drag.id];
                  return <div className="tg-item event dragging" style={{ top: (drag.s / 60) * H, height: ((drag.e - drag.s) / 60) * H - 2, left: 2, right: 2, '--c': it?.color || 'var(--accent)' }}><div className="tg-item-title">{it?.title}</div></div>;
                })()}
                {drag?.mode === 'create' && drag.dayIdx === i && <div className="tg-ghost" style={{ top: (drag.s / 60) * H, height: ((drag.e - drag.s) / 60) * H }}>{hhmm(drag.s)} – {hhmm(drag.e % 1440)}</div>}
                {create && create.day === keys[i] && <div className="tg-ghost" style={{ top: (create.s / 60) * H, height: ((create.e - create.s) / 60) * H }}>{hhmm(create.s)} – {hhmm(create.e % 1440)}</div>}
                {keys[i] === todayYmd() && <div className="tg-now" style={{ top: (nowMin / 60) * H }}><span /></div>}
              </div>
            ))}
          </div>
        </div>
      </div>
      {create && <CreatePopover c={create} onClose={() => setCreate(null)} />}
    </div>
  );
}

function CreatePopover({ c, onClose }) {
  const [t, setT] = useState('');
  const [kind, setKind] = useState('event');
  const submit = () => {
    if (!t.trim()) return onClose();
    const st = parseYmd(c.day); st.setMinutes(c.s); const en = parseYmd(c.day); en.setMinutes(c.e);
    if (kind === 'event') createFromText(t, { start: toDT(st), end: toDT(en), allDay: false }, 'event');
    else createFromText(t, { due: c.day, time: hhmm(c.s), duration: c.e - c.s }, 'task');
    onClose();
  };
  return (
    <Popover anchor={c.anchor} onClose={onClose} width={300} className="create-pop">
      <div className="cp-head">
        <Segmented value={kind} onChange={setKind} options={[{ value: 'event', label: 'Événement' }, { value: 'task', label: 'Tâche' }]} />
        <span className="muted small">{fmt.dayMonth(parseYmd(c.day))} · {hhmm(c.s)}–{hhmm(c.e % 1440)}</span>
      </div>
      <input autoFocus className="cp-input" placeholder={kind === 'event' ? 'Titre de l’événement… (#tag)' : 'Titre de la tâche…'} value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
      <div className="cp-foot"><button className="btn ghost sm" onClick={onClose}>Annuler</button><button className="btn accent sm" onClick={submit}>Créer</button></div>
    </Popover>
  );
}

function MonthGrid({ anchor, fd, onDay }) {
  const s = useStore((x) => x);
  const first = startOfWeek(startOfMonth(anchor), fd);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const wk = Array.from({ length: 7 }, (_, i) => fmt.weekdayShort(addDays(first, i)));
  const byDay = useMemo(() => {
    const m = {};
    const push = (k, it) => (m[k] = m[k] || []).push(it);
    eventsOf(s).forEach((e) => { let d = parseYmd(e.start.slice(0, 10)); const end = (e.end || e.start).slice(0, 10); for (let i = 0; i < 62 && ymd(d) <= end; i++) { push(ymd(d), e); d = addDays(d, 1); } });
    if (s.settings.showDueTasksInCalendar) tasksOf(s).forEach((t) => { if (t.due && !t.plan && !t.parentId) push(t.due, t); });
    Object.values(m).forEach((l) => l.sort((a, b) => (a.kind === 'event' ? a.start.slice(11) : a.time || '99').localeCompare(b.kind === 'event' ? b.start.slice(11) : b.time || '99')));
    return m;
  }, [s]);
  const [quick, setQuick] = useState(null);
  return (
    <div className="month">
      <div className="month-wk">{wk.map((w, i) => <span key={i}>{w}</span>)}</div>
      <div className="month-grid">
        {cells.map((d) => {
          const k = ymd(d); const list = byDay[k] || [];
          return (
            <div key={k} className={`m-cell ${d.getMonth() !== anchor.getMonth() ? 'out' : ''} ${k === todayYmd() ? 'today' : ''}`}
              onDoubleClick={(e) => { if (!e.target.closest('.m-item')) setQuick({ day: k, anchor: e.currentTarget }); }}
              {...dropProps((id) => { const it = getState().items[id]; if (it?.kind === 'task') updateItem(id, { due: k, plan: null }); if (it?.kind === 'event') { const dur = parseDT(it.end) - parseDT(it.start); const st = parseDT(`${k}T${it.start.slice(11)}`); updateItem(id, { start: toDT(st), end: toDT(new Date(st.getTime() + dur)) }); } })}>
              <button className="m-num" onClick={() => onDay(d)}>{d.getDate()}</button>
              {list.slice(0, 4).map((it) => (
                <div key={it.id} className={`m-item ${it.kind} ${it.done ? 'done' : ''}`} style={{ '--c': it.color || 'var(--accent)' }} onClick={() => nav.open(it.id)} {...dragProps(it)}>
                  {it.kind === 'event' ? <span className="ev-dot" /> : <Check item={it} size={11} />}
                  <span className="ellipsis">{it.kind === 'event' && !it.allDay ? it.start.slice(11, 16) + ' ' : it.time ? it.time + ' ' : ''}{it.title}</span>
                </div>
              ))}
              {list.length > 4 && <button className="m-more" onClick={() => onDay(d)}>+{list.length - 4} autres</button>}
            </div>
          );
        })}
      </div>
      {quick && (
        <Popover anchor={quick.anchor} onClose={() => setQuick(null)} width={280} className="create-pop">
          <div className="muted small" style={{ marginBottom: 6 }}>{cap(fmt.long(parseYmd(quick.day)))}</div>
          <input autoFocus className="cp-input" placeholder="« 14h dentiste », « réunion 10h-11h », « appeler Paul »" onKeyDown={(e) => { if (e.key === 'Enter' && e.currentTarget.value.trim()) { createFromText(e.currentTarget.value, { due: quick.day }); setQuick(null); } }} />
        </Popover>
      )}
    </div>
  );
}
