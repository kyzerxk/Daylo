import React, { useState } from 'react';
import { useStore, habitsOf, toggleHabit, habitDueOn, habitStreak, habitRate } from '../store.js';
import { Icon, Empty, Segmented, repeatLabel, useMenu, itemMenu } from '../ui.jsx';
import { useUI, nav } from '../nav.js';
import { ymd, addDays, fmt, todayYmd } from '../dates.js';
import { createFromText } from '../actions.js';

export default function HabitsPage() {
  const ui = useUI();
  const habits = useStore((s) => habitsOf(s)).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const [text, setText] = useState('');
  const [group, setGroup] = useState('all');
  const [openMenu, menuNode] = useMenu();
  const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6));
  const T = todayYmd();
  const list = group === 'today' ? habits.filter((h) => habitDueOn(h, T)) : habits;
  const doneToday = habits.filter((h) => habitDueOn(h, T) && h.completions?.[T]).length;
  const dueToday = habits.filter((h) => habitDueOn(h, T)).length;
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Habitudes</h1><div className="page-sub">{doneToday}/{dueToday} aujourd'hui</div></div>
        <span className="grow" />
        <Segmented value={group} onChange={setGroup} options={[{ value: 'all', label: 'Toutes' }, { value: 'today', label: "Aujourd'hui" }]} />
      </div>
      {dueToday > 0 && <div className="progress-bar"><div style={{ width: `${(doneToday / dueToday) * 100}%` }} /></div>}
      <div className="add-line"><Icon name="plus" size={15} /><input placeholder="Nouvelle habitude… (« méditer chaque jour 7h », « sport tous les lundis »)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { createFromText(text, {}, 'habit'); setText(''); } }} /></div>
      {list.length ? (
        <div className="habit-table">
          <div className="ht-row ht-head">
            <span className="grow" />
            {days.map((d) => <span key={ymd(d)} className={`ht-day ${ymd(d) === T ? 'today' : ''}`}><b>{d.getDate()}</b>{fmt.weekdayShort(d)}</span>)}
            <span className="ht-stat">Série</span><span className="ht-stat">30 j</span>
          </div>
          {list.map((h) => (
            <div key={h.id} className={`ht-row ${ui.openId === h.id ? 'sel' : ''}`} onClick={() => nav.open(h.id)} onContextMenu={(e) => openMenu(e, itemMenu(h), { point: true })}>
              <div className="ht-title grow"><div className="row-title">{h.title}</div><div className="row-meta"><span>{repeatLabel(h.repeat)}</span>{h.time && <span>{h.time}</span>}</div></div>
              {days.map((d) => {
                const k = ymd(d); const due = habitDueOn(h, k); const done = h.completions?.[k];
                return <button key={k} className={`ht-cell ${done ? 'done' : ''} ${due ? '' : 'off'}`} onClick={(e) => { e.stopPropagation(); toggleHabit(h.id, k); }}>{done ? '✓' : ''}</button>;
              })}
              <span className="ht-stat">🔥 {habitStreak(h)}</span>
              <span className="ht-stat">{habitRate(h)}%</span>
            </div>
          ))}
        </div>
      ) : <Empty icon="habits" title="Construisez de bonnes habitudes" text="Créez une habitude, cochez-la chaque jour et regardez votre série grandir 🔥" />}
      {menuNode}
    </div>
  );
}
