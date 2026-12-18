import React, { useMemo, useState } from 'react';
import { useStore, tasksOf, eventsOnDay, habitsOf, habitDueOn, isOverdue, updateItem, sortTasks, notesOf, getState } from '../store.js';
import { Icon, ItemRow, Section, Empty, dropProps, toast } from '../ui.jsx';
import { useUI, nav } from '../nav.js';
import { todayYmd, ymd, addDays, parseYmd, fmt, cap, greeting, startOfWeek, diffDays } from '../dates.js';
import { createFromText } from '../actions.js';

export function WeekStrip({ day, setDay, span = 14 }) {
  const fd = useStore((s) => s.settings.firstDay);
  const marks = useStore((s) => {
    const m = {};
    tasksOf(s).forEach((t) => { if (t.due && !t.done) m[t.due] = (m[t.due] || 0) + 1; });
    Object.values(s.items).forEach((e) => { if (e.kind === 'event' && !e.deletedAt) { const k = e.start.slice(0, 10); m[k] = (m[k] || 0) + 1; } });
    return m;
  });
  const base0 = startOfWeek(new Date(), fd);
  const off = diffDays(day, ymd(base0));
  const base = off >= 0 && off < span ? base0 : startOfWeek(parseYmd(day), fd);
  const days = Array.from({ length: span }, (_, i) => addDays(base, i));
  return (
    <div className="week-strip">
      {days.map((d) => {
        const k = ymd(d);
        return (
          <button key={k} className={`ws-day ${k === day ? 'sel' : ''} ${k === todayYmd() ? 'today' : ''} ${k < todayYmd() ? 'past' : ''}`} onClick={() => setDay(k)}
            {...dropProps((id) => { const it = getState().items[id]; if (it?.kind === 'task') updateItem(id, { due: k, plan: null }); })}>
            <span className="ws-n">{d.getDate()}</span>
            <span className="ws-w">{fmt.weekdayShort(d)}</span>
            {marks[k] ? <span className="ws-dot" /> : <span className="ws-dot off" />}
          </button>
        );
      })}
    </div>
  );
}

export default function Today() {
  const [day, setDay] = useState(todayYmd());
  const [text, setText] = useState('');
  const [showDone, setShowDone] = useState(true);
  const ui = useUI();
  const settings = useStore((s) => s.settings);
  const T = todayYmd();
  const isToday = day === T;
  const data = useStore((s) => {
    const all = tasksOf(s).filter((t) => !t.parentId);
    const dayTasks = all.filter((t) => t.due === day && !t.plan);
    const weekTasks = isToday ? all.filter((t) => t.plan === 'week' && !t.done && diffDays(T, t.due) >= 0 && diffDays(T, t.due) < 7) : [];
    const monthTasks = isToday ? all.filter((t) => t.plan === 'month' && !t.done && t.due?.slice(0, 7) === T.slice(0, 7)) : [];
    const overdue = isToday ? all.filter(isOverdue) : [];
    const events = eventsOnDay(s, day);
    const habits = habitsOf(s).filter((h) => habitDueOn(h, day));
    const notes = notesOf(s).filter((n) => n.date === day);
    const doneToday = all.filter((t) => t.done && t.doneAt?.slice(0, 10) === day && t.due !== day);
    return { dayTasks, weekTasks, monthTasks, overdue, events, habits, notes, doneToday };
  });

  const timeline = useMemo(() => {
    const timed = [
      ...data.events.map((e) => ({ t: e.allDay ? '00:00' : e.start.slice(0, 10) < day ? '00:00' : e.start.slice(11, 16), item: e })),
      ...data.dayTasks.filter((t) => t.time && !t.done).map((t) => ({ t: t.time, item: t })),
      ...data.habits.filter((h) => h.time).map((h) => ({ t: h.time, item: h })),
    ].sort((a, b) => a.t.localeCompare(b.t));
    const untimed = [...data.dayTasks.filter((t) => !t.time && !t.done).sort(sortTasks), ...data.habits.filter((h) => !h.time)];
    const done = [...data.dayTasks.filter((t) => t.done), ...data.doneToday];
    return { timed, untimed, done };
  }, [data, day]);

  const imp = data.dayTasks.filter((t) => !t.done && t.priority >= 2).length;
  const nowHM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  const add = () => { if (!text.trim()) return; createFromText(text, { due: day }); setText(''); };
  const moveAll = () => { data.overdue.forEach((t) => updateItem(t.id, { due: T })); toast(`${data.overdue.length} tâche(s) déplacée(s) à aujourd'hui`); };
  const evening = isToday && settings.eveningReview && new Date().getHours() >= 18;
  const remaining = data.dayTasks.filter((t) => !t.done);
  const pushTomorrow = () => { const tm = ymd(addDays(new Date(), 1)); remaining.forEach((t) => updateItem(t.id, { due: tm })); toast(`${remaining.length} tâche(s) reportée(s) à demain`); };

  const d = parseYmd(day);
  let nowShown = !isToday;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{isToday ? "Aujourd'hui" : cap(fmt.weekdayLong(d))}</h1>
          <div className="page-sub">{cap(fmt.long(d))}</div>
        </div>
        <span className="grow" />
        <button className="btn ghost sm" onClick={() => setDay(T)}>Aujourd'hui</button>
        <button className="icon-btn" onClick={() => setDay(ymd(addDays(d, -1)))}><Icon name="left" /></button>
        <button className="icon-btn" onClick={() => setDay(ymd(addDays(d, 1)))}><Icon name="right" /></button>
      </div>
      <WeekStrip day={day} setDay={setDay} />
      <div className="summary">
        {isToday ? `${greeting()}${settings.name ? ' ' + settings.name : ''}, vous avez` : 'Ce jour-là :'}
        <span className="pill red"><Icon name="events" size={12} /> {data.events.length} événement{data.events.length > 1 ? 's' : ''}</span>
        <span className="pill"><Icon name="tasks" size={12} /> {data.dayTasks.filter((t) => !t.done).length} tâche{data.dayTasks.filter((t) => !t.done).length > 1 ? 's' : ''}</span>
        <span className="pill green"><Icon name="habits" size={12} /> {data.habits.length} habitude{data.habits.length > 1 ? 's' : ''}</span>
        {imp > 0 && <>et <span className="pill amber">⚠ {imp} importante{imp > 1 ? 's' : ''}</span></>}
      </div>

      <div className="add-line">
        <Icon name="plus" size={15} />
        <input placeholder={`Ajouter pour ${isToday ? "aujourd'hui" : fmt.dayMonth(d)}… (« 15h appeler Léa », « réunion 10h-11h »)`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
      </div>

      {data.overdue.length > 0 && (
        <Section title="En retard" count={data.overdue.length} right={<button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); moveAll(); }}>Tout déplacer à aujourd'hui</button>}>
          {data.overdue.map((t) => <ItemRow key={t.id} item={t} selected={ui.openId === t.id} />)}
        </Section>
      )}

      {data.notes.length > 0 && (
        <div className="dated-notes">{data.notes.map((n) => <ItemRow key={n.id} item={n} compact />)}</div>
      )}

      <div className="timeline" {...dropProps((id) => { const it = getState().items[id]; if (it?.kind === 'task') updateItem(id, { due: day, plan: null }); })}>
        {timeline.timed.map(({ t, item }) => {
          const showNow = !nowShown && t > nowHM; if (showNow) nowShown = true;
          return (
            <React.Fragment key={item.id}>
              {showNow && <div className="now-line"><span>{nowHM}</span></div>}
              <ItemRow item={item} showDate={false} selected={ui.openId === item.id} />
            </React.Fragment>
          );
        })}
        {!nowShown && timeline.timed.length > 0 && <div className="now-line"><span>{nowHM}</span></div>}
        {timeline.untimed.map((item) => <ItemRow key={item.id} item={item} showDate={false} selected={ui.openId === item.id} />)}
        {!timeline.timed.length && !timeline.untimed.length && (
          <Empty icon="today" title={isToday ? 'Journée libre' : 'Rien de prévu'} text="Ajoutez une tâche ci-dessus, ou glissez-en une depuis la boîte de réception." />
        )}
      </div>

      {(data.weekTasks.length > 0 || data.monthTasks.length > 0) && (
        <Section title="Cette semaine & ce mois" count={data.weekTasks.length + data.monthTasks.length} defaultOpen>
          {[...data.weekTasks, ...data.monthTasks].map((t) => <ItemRow key={t.id} item={t} selected={ui.openId === t.id} />)}
        </Section>
      )}

      {evening && (
        <div className="review-card">
          <div className="review-ic">🌙</div>
          <div className="grow">
            <div className="review-title">Revue du soir</div>
            <div className="review-text">{timeline.done.length} terminée{timeline.done.length > 1 ? 's' : ''} aujourd'hui · {remaining.length} restante{remaining.length > 1 ? 's' : ''}. {remaining.length ? 'On les reporte à demain ?' : 'Belle journée, tout est fait ! 🎉'}</div>
          </div>
          {remaining.length > 0 && <button className="btn accent sm" onClick={pushTomorrow}>Reporter à demain</button>}
        </div>
      )}

      {timeline.done.length > 0 && (
        <Section title="Terminé" count={timeline.done.length} defaultOpen={showDone}>
          {timeline.done.map((t) => <ItemRow key={t.id} item={t} showDate={false} selected={ui.openId === t.id} />)}
        </Section>
      )}
    </div>
  );
}
