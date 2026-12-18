import React, { useState } from 'react';
import { useStore, alive, habitsOf } from '../store.js';
import { Icon } from '../ui.jsx';
import { fmt, cap, ymd, addDays, endOfMonth } from '../dates.js';

function stats(s, y, m) {
  const pre = `${y}-${String(m + 1).padStart(2, '0')}`;
  const items = alive(s);
  const inMonth = (iso) => iso && iso.slice(0, 7) === pre;
  const completions = habitsOf(s).reduce((n, h) => n + Object.keys(h.completions || {}).filter((k) => k.startsWith(pre)).length, 0);
  return {
    created: items.filter((i) => i.kind === 'task' && inMonth(i.createdAt)).length,
    done: items.filter((i) => i.kind === 'task' && i.done && inMonth(i.doneAt)).length,
    events: items.filter((i) => i.kind === 'event' && inMonth(i.start)).length,
    notes: items.filter((i) => i.kind === 'note' && inMonth(i.createdAt)).length,
    habits: completions,
    hours: Math.round(items.filter((i) => i.kind === 'event' && !i.allDay && inMonth(i.start)).reduce((n, e) => n + (new Date(e.end) - new Date(e.start)) / 3600000, 0)),
  };
}

export default function Analytics() {
  const [month, setMonth] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const s = useStore((x) => x);
  const y = month.getFullYear(), m = month.getMonth();
  const cur = stats(s, y, m);
  const prevD = new Date(y, m - 1, 1);
  const prev = stats(s, prevD.getFullYear(), prevD.getMonth());
  const cards = [
    ['created', 'Tâches créées', 'plus'], ['done', 'Tâches terminées', 'tasks'], ['events', 'Événements', 'events'],
    ['hours', 'Heures en réunion', 'clock'], ['notes', 'Notes créées', 'note'], ['habits', 'Habitudes cochées', 'habits'],
  ];
  const last = endOfMonth(month).getDate();
  const perDay = Array.from({ length: last }, (_, i) => {
    const k = ymd(new Date(y, m, i + 1));
    return { k, n: alive(s).filter((t) => t.kind === 'task' && t.done && t.doneAt?.slice(0, 10) === k).length + habitsOf(s).filter((h) => h.completions?.[k]).length };
  });
  const max = Math.max(1, ...perDay.map((d) => d.n));
  const tagCounts = s.tags.map((t) => ({ t, n: alive(s).filter((i) => i.tags?.includes(t.id) && (i.kind !== 'task' || i.done)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 6);
  const tmax = Math.max(1, ...tagCounts.map((x) => x.n));
  const rate = cur.created ? Math.round((cur.done / Math.max(cur.created, cur.done)) * 100) : 0;
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Statistiques</h1><div className="page-sub">Vue d'ensemble mensuelle</div></div>
        <span className="grow" />
        <button className="icon-btn" onClick={() => setMonth(new Date(y, m - 1, 1))}><Icon name="left" /></button>
        <span className="month-label">{cap(fmt.monthYear(month))}</span>
        <button className="icon-btn" onClick={() => setMonth(new Date(y, m + 1, 1))}><Icon name="right" /></button>
      </div>
      <div className="stat-grid">
        {cards.map(([k, label, icon]) => {
          const d = cur[k] - prev[k];
          return (
            <div key={k} className="stat-card">
              <div className="stat-top"><Icon name={icon} size={14} /> {label}</div>
              <div className="stat-val">{cur[k]}</div>
              <div className={`stat-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d > 0 ? '▲' : d < 0 ? '▼' : '='} {Math.abs(d)} vs mois précédent</div>
            </div>
          );
        })}
      </div>
      <div className="chart-card">
        <div className="chart-title">Activité quotidienne <span className="muted small">tâches terminées + habitudes cochées</span></div>
        <div className="bars">
          {perDay.map((d, i) => <div key={d.k} className="bar-wrap" title={`${d.k} : ${d.n}`}><div className="bar" style={{ height: `${(d.n / max) * 100}%` }} /><span>{(i + 1) % 5 === 1 ? i + 1 : ''}</span></div>)}
        </div>
      </div>
      <div className="two-col">
        <div className="chart-card">
          <div className="chart-title">Taux d'achèvement</div>
          <div className="ring" style={{ '--p': rate }}><span>{rate}%</span></div>
        </div>
        <div className="chart-card">
          <div className="chart-title">Tags les plus actifs</div>
          {tagCounts.length ? tagCounts.map(({ t, n }) => (
            <div key={t.id} className="hbar"><span className="ellipsis">#{t.name}</span><div><div style={{ width: `${(n / tmax) * 100}%`, background: t.color }} /></div><b>{n}</b></div>
          )) : <div className="muted small">Ajoutez des tags à vos éléments pour voir la répartition.</div>}
        </div>
      </div>
    </div>
  );
}
