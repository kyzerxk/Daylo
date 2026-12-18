import React, { useState } from 'react';
import { useStore, eventsOf } from '../store.js';
import { Icon, ItemRow, Section, Segmented, Empty } from '../ui.jsx';
import { useUI, nav } from '../nav.js';
import { todayYmd, relDay, parseYmd, fmt, cap } from '../dates.js';

export default function EventsPage() {
  const ui = useUI();
  const [tab, setTab] = useState('upcoming');
  const evs = useStore((s) => eventsOf(s));
  const T = todayYmd();
  const upcoming = evs.filter((e) => (e.end || e.start).slice(0, 10) >= T).sort((a, b) => a.start.localeCompare(b.start));
  const past = evs.filter((e) => (e.end || e.start).slice(0, 10) < T).sort((a, b) => b.start.localeCompare(a.start));
  const list = tab === 'upcoming' ? upcoming : tab === 'past' ? past : [...upcoming, ...past];
  const byMonth = {};
  list.forEach((e) => { const k = e.start.slice(0, 7); (byMonth[k] = byMonth[k] || []).push(e); });
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Événements</h1><div className="page-sub">{upcoming.length} à venir</div></div>
        <span className="grow" />
        <Segmented value={tab} onChange={setTab} options={[{ value: 'upcoming', label: 'À venir' }, { value: 'past', label: 'Passés' }, { value: 'all', label: 'Tous' }]} />
        <button className="btn accent sm" onClick={() => nav.quick({ kind: 'event', text: '' })}><Icon name="plus" size={13} /> Événement</button>
      </div>
      {list.length ? Object.entries(byMonth).map(([m, l]) => (
        <Section key={m} title={cap(fmt.monthYear(parseYmd(m + '-01')))} count={l.length}>
          {l.map((e) => <ItemRow key={e.id} item={e} selected={ui.openId === e.id} />)}
        </Section>
      )) : <Empty icon="events" title="Aucun événement" text="Créez-en un avec Ctrl+Maj+N ou directement dans le calendrier." />}
    </div>
  );
}
