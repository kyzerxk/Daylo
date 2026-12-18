import React from 'react';
import { Icon } from '../ui.jsx';
import { nav, useUI } from '../nav.js';
import { useStore, setSettings } from '../store.js';

export default function TopBar() {
  const ui = useUI();
  const s = useStore((st) => st.settings);
  return (
    <header className="topbar">
      <div className="tb-left no-drag">
        <span className="brand"><Logo size={22} /> <span>Daylo</span></span>
        <div className="tb-pill">
          <button className="icon-btn" title="Barre latérale (Ctrl+\)" onClick={() => setSettings({ sidebarCollapsed: !s.sidebarCollapsed })}><Icon name="sidebar" /></button>
          <button className="icon-btn" title="Précédent (Alt+←)" disabled={!ui.back.length} onClick={nav.backward}><Icon name="left" /></button>
          <button className="icon-btn" title="Suivant (Alt+→)" disabled={!ui.fwd.length} onClick={nav.forward}><Icon name="right" /></button>
        </div>
      </div>
      <button className="tb-search no-drag" data-tour="search" onClick={() => nav.palette(true)}>
        <Icon name="search" size={14} />
        <span>Rechercher ou créer…</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div className="tb-right tb-pill no-drag">
        <button className="icon-btn" data-tour="add" title="Nouvel élément (Ctrl+N)" onClick={() => nav.quick({ kind: null, text: '' })}><Icon name="plus" /></button>
        <button className={`icon-btn ${s.rightRail && ui.rail === 'inbox' && !ui.openId ? 'on' : ''}`} title="Boîte de réception" onClick={() => { setSettings({ rightRail: true }); nav.rail('inbox'); }}><Icon name="inbox" /></button>
        <button className={`icon-btn ${s.rightRail && ui.rail === 'assistant' && !ui.openId ? 'on' : ''}`} data-tour="assistant" title="Assistant (Ctrl+J)" onClick={() => { setSettings({ rightRail: true }); nav.rail('assistant'); }}><Icon name="sparkle" /></button>
        <button className="icon-btn" title="Panneau de droite (Ctrl+.)" onClick={() => { if (ui.openId) nav.close(); setSettings({ rightRail: !s.rightRail }); }}><Icon name="rail" /></button>
      </div>
    </header>
  );
}

export function Logo({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="dlg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff6b5e" /><stop offset="1" stopColor="#d9283a" /></linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#dlg)" />
      <circle cx="32" cy="36" r="13" fill="none" stroke="#fff" strokeWidth="5" />
      <path d="M32 9v8M14 18l5 5M50 18l-5 5" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <path d="M26 36l4.5 4.5L39 32" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
