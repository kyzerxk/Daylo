import React, { useState } from 'react';
import { useStore, tasksOf, eventsOnDay, habitsOf, habitDueOn, updateItem, sortTasks, getState } from '../store.js';
import { Icon, ItemRow, Segmented, dropProps } from '../ui.jsx';
import { useUI } from '../nav.js';
import { todayYmd, ymd, addDays, fmt, cap, relDay } from '../dates.js';
import { createFromText } from '../actions.js';

function DayAdd({ day }) {
  const [t, setT] = useState('');
  return <div className="day-add"><Icon name="plus" size={13} /><input placeholder="Ajouter…" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && t.trim()) { createFromText(t, { due: day }); setT(''); } }} /></div>;
}

export default function Upcoming() {
  const [layout, setLayout] = useState('list');
  const [showHabits, setShowHabits] = useState(false);
  const ui = useUI();
  const s = useStore((x) => x);
  const days = Array.from({ length: 30 }, (_, i) => addDays(new Date(), i));
  const dayData = (k) => ({
    events: eventsOnDay(s, k),
    tasks: tasksOf(s).filter((t) => !t.parentId && t.due === k && !t.plan && !t.done).sort(sortTasks),
    habits: showHabits ? habitsOf(s).filter((h) => habitDueOn(h, k)) : [],
  });
  const drop = (k) => dropProps((id) => { const it = getState().items[id]; if (it?.kind === 'task') updateItem(id, { due: k, plan: null }); if (it?.kind === 'event') { const dur = new Date(it.end) - new Date(it.start); const st = `${k}T${it.start.slice(11)}`; const en = new Date(new Date(st).getTime() + dur); updateItem(id, { start: st, end: `${ymd(en)}T${String(en.getHours()).padStart(2, '0')}:${String(en.getMinutes()).padStart(2, '0')}` }); } });
  return (
    <div className={`page ${layout === 'board' ? 'wide' : ''}`}>
      <div className="page-head">
        <div><h1>À venir</h1><div className="page-sub">Les 30 prochains jours</div></div>
        <span className="grow" />
        <button className={`btn ghost sm ${showHabits ? 'on' : ''}`} onClick={() => setShowHabits(!showHabits)}><Icon name="habits" size={13} /> Habitudes</button>
        <Segmented value={layout} onChange={setLayout} options={[{ value: 'list', icon: 'list', title: 'Liste' }, { value: 'board', icon: 'board', title: 'Colonnes' }]} />
      </div>
      {layout === 'list' ? (
        <div className="upcoming-list">
          {days.map((d) => {
            const k = ymd(d); const dd = dayData(k); const n = dd.events.length + dd.tasks.length + dd.habits.length;
            return (
              <div key={k} className={`up-day ${n ? '' : 'empty-day'}`} {...drop(k)}>
                <div className="up-date">
                  <div className={`up-rel ${k === todayYmd() ? 'accent' : ''}`}>{relDay(k)}</div>
                  <div className="up-abs">{cap(fmt.dayMonth(d))}</div>
                </div>
                <div className="up-items">
                  {dd.events.map((e) => <ItemRow key={e.id} item={e} showDate={false} selected={ui.openId === e.id} />)}
                  {dd.tasks.map((t) => <ItemRow key={t.id} item={t} showDate={false} selected={ui.openId === t.id} />)}
                  {dd.habits.map((h) => <ItemRow key={h.id} item={h} showDate={false} compact />)}
                  <DayAdd day={k} />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="board">
          {days.slice(0, 14).map((d) => {
            const k = ymd(d); const dd = dayData(k);
            return (
              <div key={k} className="board-col" {...drop(k)}>
                <div className="board-head"><span className={k === todayYmd() ? 'accent' : ''}>{relDay(k)}</span><span className="section-count">{dd.events.length + dd.tasks.length}</span></div>
                <div className="board-body">
                  {dd.events.map((e) => <div key={e.id} className="card-item"><ItemRow item={e} showDate={false} /></div>)}
                  {dd.tasks.map((t) => <div key={t.id} className="card-item"><ItemRow item={t} showDate={false} /></div>)}
                  <DayAdd day={k} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
