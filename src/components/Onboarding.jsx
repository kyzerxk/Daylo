import React, { useState } from 'react';
import { setSettings, loadSample, useStore } from '../store.js';
import { Modal, Segmented } from '../ui.jsx';
import { Logo } from './TopBar.jsx';

export default function Onboarding() {
  const s = useStore((x) => x.settings);
  const [step, setStep] = useState(0);
  const [name, setName] = useState(s.name || '');
  const [sample, setSample] = useState(true);
  const finish = () => { setSettings({ onboarded: true, name: name.trim() }); if (sample) loadSample(); };
  const steps = [
    <div className="ob-step" key="0">
      <Logo size={64} />
      <h2>Bienvenue dans Daylo</h2>
      <p>Votre journée, joliment connectée. Tâches, calendrier, notes et habitudes réunis dans une seule application.</p>
      <input className="input big" autoFocus placeholder="Comment vous appelez-vous ?" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setStep(1)} />
    </div>,
    <div className="ob-step" key="1">
      <h2>Choisissez votre style</h2>
      <p>Vous pourrez le changer à tout moment dans les Réglages.</p>
      <Segmented value={s.theme} onChange={(v) => setSettings({ theme: v })} options={[{ value: 'light', label: 'Clair' }, { value: 'dark', label: 'Sombre' }, { value: 'system', label: 'Système' }]} />
      <div className="ob-sub">Premier jour de la semaine</div>
      <Segmented value={s.firstDay} onChange={(v) => setSettings({ firstDay: v })} options={[{ value: 1, label: 'Lundi' }, { value: 0, label: 'Dimanche' }]} />
    </div>,
    <div className="ob-step" key="2">
      <h2>Tapez, tout simplement</h2>
      <p>Appuyez sur <kbd>Alt</kbd>+<kbd>Espace</kbd> n'importe où dans Windows (ou <kbd>Ctrl</kbd>+<kbd>N</kbd> dans l'app) et écrivez naturellement :</p>
      <div className="ob-examples">
        <div>demain 10h <mark>réunion</mark> avec Anna <mark>#travail</mark></div>
        <div>appeler maman <mark>vendredi 18h30</mark></div>
        <div>méditer <mark>chaque jour 7h</mark></div>
        <div>rapport T4 <mark>cette semaine</mark> <mark>!3</mark></div>
      </div>
      <p className="muted"><kbd>Ctrl</kbd>+<kbd>K</kbd> pour tout rechercher · <kbd>/</kbd> dans une note pour insérer des blocs.</p>
    </div>,
    <div className="ob-step" key="3">
      <h2>Prêt{name ? `, ${name}` : ''} ?</h2>
      <p>Vos données restent sur votre PC. Rien n'est envoyé sur un serveur.</p>
      <label className="chk big"><input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} /> Ajouter du contenu d'exemple pour découvrir l'application</label>
    </div>,
  ];
  return (
    <Modal onClose={() => {}} width={520} className="onboarding">
      {steps[step]}
      <div className="ob-foot">
        <div className="ob-dots">{steps.map((_, i) => <span key={i} className={i === step ? 'on' : ''} />)}</div>
        <span className="grow" />
        {step > 0 && <button className="btn ghost" onClick={() => setStep(step - 1)}>Retour</button>}
        {step < steps.length - 1 ? <button className="btn accent" onClick={() => setStep(step + 1)}>Continuer</button> : <button className="btn accent" onClick={finish}>Commencer</button>}
      </div>
    </Modal>
  );
}
