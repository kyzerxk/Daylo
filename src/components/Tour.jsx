import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore, setSettings, loadSample, removeSample, hasSample } from '../store.js';
import { nav } from '../nav.js';
import { Icon } from '../ui.jsx';
import { Logo } from './TopBar.jsx';

// Visite guidée : du contenu d'exemple est affiché pendant la visite, puis retiré
// à la fin (ou si on la passe) pour démarrer avec une application vierge.
const STEPS = [
  { title: 'Bienvenue dans Daylo', text: 'Une visite d’une minute pour découvrir l’essentiel. Les éléments affichés sont des exemples : ils disparaîtront à la fin.', route: 'today' },
  { target: 'sidebar', title: 'Vos espaces', text: 'Aujourd’hui, À venir, Calendrier, Notes, Tâches, Événements et Habitudes. Glissez un élément sur « Aujourd’hui » pour le planifier.', route: 'today', place: 'right' },
  { target: 'main', title: 'Votre journée', text: 'Le résumé du jour, la frise horaire avec vos événements, tâches et habitudes, et ce qui est en retard.', route: 'today', place: 'inside' },
  { target: 'rail-add', title: 'Ajoutez n’importe quoi', text: 'Tâche, événement, note ou habitude : choisissez le type, ou laissez « Auto » le deviner (« demain 10h réunion », « lire chaque soir »).', route: 'today', rail: 'inbox', place: 'left' },
  { target: 'add', title: 'Création rapide', text: 'Le bouton + (Ctrl+N, ou Alt+Espace partout dans Windows) comprend le langage naturel : dates, heures, #tags, !priorité.', route: 'today', place: 'below' },
  { target: 'search', title: 'Tout retrouver', text: 'Ctrl+K pour rechercher dans toutes vos notes, tâches et événements, ou lancer une commande.', route: 'today', place: 'below' },
  { target: 'main', title: 'Calendrier', text: 'Glissez dans la grille pour créer un événement, déplacez-le ou étirez-le pour changer l’horaire.', route: 'calendar', place: 'inside' },
  { target: 'main', title: 'Notes', text: 'Des notes riches avec titres, listes, cases à cocher, tableaux et images. Tapez « / » pour insérer un bloc.', route: 'notes', place: 'inside' },
  { target: 'main', title: 'Habitudes', text: 'Cochez vos habitudes chaque jour et suivez vos séries 🔥.', route: 'habits', place: 'inside' },
  { target: 'assistant', title: 'Lumi, votre assistant', text: 'Demandez-lui de planifier votre journée, de résumer une note ou de créer des éléments pour vous.', route: 'today', place: 'below' },
  { title: 'C’est parti !', text: 'Les exemples vont être retirés : votre Daylo est maintenant vierge et prêt pour vos propres tâches, notes et événements.', route: 'today', last: true },
];

function rectOf(target) {
  if (!target) return null;
  const el = document.querySelector(target === 'main' ? 'main.main' : `[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}

export default function Tour() {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const step = STEPS[i];
  const railOn = useStore((s) => s.settings.rightRail);

  useEffect(() => { if (!hasSample()) loadSample(); }, []);

  useEffect(() => {
    nav.go({ page: step.route });
    if (step.rail) { setSettings({ rightRail: true }); nav.rail(step.rail); }
  }, [i]);

  useLayoutEffect(() => {
    let raf;
    const upd = () => { setRect(rectOf(step.target)); raf = requestAnimationFrame(upd); };
    upd();
    return () => cancelAnimationFrame(raf);
  }, [i, railOn]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); finish(); }
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.stopPropagation(); next(); }
      if (e.key === 'ArrowLeft') { e.stopPropagation(); setI((n) => Math.max(0, n - 1)); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const finish = () => {
    removeSample();
    setSettings({ tourDone: true });
    nav.close();
    nav.go({ page: 'today' });
    nav.rail('inbox');
  };
  const next = () => (step.last ? finish() : setI(i + 1));

  const vw = window.innerWidth, vh = window.innerHeight, W = 340, pad = 14;
  let style;
  if (!rect || !step.target) style = { left: (vw - W) / 2, top: vh / 2 - 130 };
  else if (step.place === 'right') style = { left: Math.min(rect.x + rect.w + pad, vw - W - pad), top: Math.max(pad, rect.y + 60) };
  else if (step.place === 'left') style = { left: Math.max(pad, rect.x - W - pad), top: Math.max(pad, rect.y) };
  else if (step.place === 'below') style = { left: Math.min(Math.max(pad, rect.x + rect.w / 2 - W / 2), vw - W - pad), top: rect.y + rect.h + pad };
  else style = { left: rect.x + rect.w - W - 28, top: rect.y + rect.h - 230 };

  const hole = rect && step.target ? { left: rect.x - 6, top: rect.y - 6, width: rect.w + 12, height: rect.h + 12 } : null;

  return createPortal(
    <div className="tour">
      {hole ? <div className="tour-hole" style={hole} /> : <div className="tour-dim" />}
      <div className={`tour-card glass ${!hole ? 'center' : ''}`} style={{ ...style, width: W }}>
        {!hole && <div className="tour-logo"><Logo size={52} /></div>}
        <div className="tour-step">{i + 1} / {STEPS.length}</div>
        <h3>{step.title}</h3>
        <p>{step.text}</p>
        <div className="tour-foot">
          {!step.last && <button className="btn ghost" onClick={finish}>Passer</button>}
          <span className="grow" />
          {i > 0 && <button className="btn" onClick={() => setI(i - 1)}><Icon name="left" size={12} /></button>}
          <button className="btn accent" onClick={next}>{step.last ? 'Commencer' : i === 0 ? 'Visiter' : 'Suivant'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
