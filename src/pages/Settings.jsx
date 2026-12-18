import React, { useEffect, useState } from 'react';
import { useStore, setSettings, exportJSON, exportCSV, importJSON, loadSample, removeSample, resetAll, getState } from '../store.js';
import { Icon, Tile, Segmented, toast, useMenu } from '../ui.jsx';
import { useUI } from '../nav.js';
import { frenchVoices, speak } from '../voice.js';
import { AGENT_IDS, AGENT_META, agentCfg, setAgentCfg, useAgents, refreshAgents } from '../agents.js';

const desk = typeof window !== 'undefined' ? window.daylo : null;
const ACCENTS = ['#e5484d', '#f76b15', '#f5a524', '#46a758', '#12a594', '#0090ff', '#6e56cf', '#d6409f', '#1c1c1e'];
const SECTIONS = [['general', 'Général', 'settings', '#8e8e93'], ['appearance', 'Apparence', 'today', '#007aff'], ['calendar', 'Calendrier', 'calendar', '#ff3b30'], ['notifications', 'Notifications', 'bell', '#ff2d55'], ['ai', 'Assistant IA', 'sparkle', '#af52de'], ['agents', 'Agents', 'bubble', '#1c1c1e'], ['data', 'Données', 'download', '#34c759'], ['shortcuts', 'Raccourcis', 'grip', '#ff9500'], ['about', 'À propos', 'note', '#5ac8fa']];
const WALLPAPERS = [['aurora', 'Aurore'], ['sunset', 'Coucher de soleil'], ['ocean', 'Océan'], ['meadow', 'Prairie'], ['graphite', 'Graphite']];

function Row({ label, hint, children }) {
  return <div className="set-row"><div className="set-label"><div>{label}</div>{hint && <div className="set-hint">{hint}</div>}</div><div className="set-ctl">{children}</div></div>;
}
function Toggle({ value, onChange }) { return <button className={`toggle ${value ? 'on' : ''}`} onClick={() => onChange(!value)}><span /></button>; }

async function save(content, name, mime) {
  if (desk?.exportData) { const p = await desk.exportData(content, name); if (p) toast('Exporté : ' + p); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type: mime })); a.download = name; a.click();
}

function AgentLogo({ id, size = 34 }) {
  const m = AGENT_META[id];
  const glyph = {
    claude: <path d="M12 2.5l1.4 6.3 5.2-3.8-3.8 5.2 6.3 1.4-6.3 1.4 3.8 5.2-5.2-3.8L12 21.5l-1.4-6.3-5.2 3.8 3.8-5.2-6.3-1.4 6.3-1.4L5.4 5l5.2 3.8z" fill="#d97757" />,
    codex: <g fill="none" stroke="#e8e8ea" strokeWidth="1.6"><path d="M12 3.5l7.4 4.2v8.6L12 20.5l-7.4-4.2V7.7z" /><path d="M8.5 10.2L11 12l-2.5 1.8M12.5 14h3" strokeLinecap="round" strokeLinejoin="round" /></g>,
    antigravity: <g fill="none" strokeWidth="2.2" strokeLinecap="round"><path d="M5 18c2.5-8 4.5-12 7-12s4.5 4 7 12" stroke="url(#agg)" /><defs><linearGradient id="agg" x1="0" x2="1"><stop offset="0" stopColor="#4285f4" /><stop offset=".5" stopColor="#ea4335" /><stop offset="1" stopColor="#fbbc04" /></linearGradient></defs></g>,
    opencode: <g fill="none" stroke="#e8e8ea" strokeWidth="1.8"><rect x="5" y="4.5" width="14" height="15" rx="1.5" /><rect x="8.5" y="8.5" width="7" height="7" fill="#e8e8ea" stroke="none" opacity=".35" /></g>,
  }[id];
  return <span className="ag-logo" style={{ width: size, height: size }}><svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} aria-hidden="true">{glyph}</svg></span>;
}

function AgentRow({ id, st }) {
  useStore((x) => x.settings.agents);
  const cfg = agentCfg(id);
  const [open, setOpen] = useState(false);
  const [openMenu, menuNode] = useMenu();
  const [cmd, setCmd] = useState(cfg.command);
  const m = AGENT_META[id];
  const installed = !!st?.installed;
  const act = async (kind, extra) => { const r = await desk.agents.action(id, kind, { custom: cfg.path, command: cfg.command, ...(extra || {}) }); if (r && !r.ok && r.error) toast(r.error); };
  const statusTxt = !st ? 'Recherche…' : !installed ? 'Non installé' : st.loggedIn === false ? 'Non connecté' : st.account || (st.loggedIn ? 'Connecté' : 'Installé');
  return (
    <div className={`ag-row ${installed ? '' : 'missing'} ${cfg.enabled ? '' : 'off'}`}>
      <div className="ag-main">
        <AgentLogo id={id} />
        <div className="ag-info">
          <div className="ag-name">{m.name}{st?.version && <span className="ag-ver">v{st.version}</span>}<span className={`ag-dot ${installed ? (st.loggedIn === false ? 'warn' : 'ok') : ''}`} title={statusTxt} /></div>
          <code className="ag-cmd">{installed ? cfg.command : st?.install || 'Voir la page officielle'}</code>
        </div>
        <div className="ag-ctrls">
        {installed ? <>
          <div className="segmented sm"><button className={cfg.mode === 'chat' ? 'on' : ''} onClick={() => setAgentCfg(id, { mode: 'chat' })} title="Répond dans Lumi">Chat</button><button className={cfg.mode === 'cli' ? 'on' : ''} onClick={() => { setAgentCfg(id, { mode: 'cli' }); }} title="S'ouvre dans un terminal">CLI</button></div>
          {st.loggedIn === false
            ? <button className="btn sm accent" onClick={() => act('login')}>Se connecter</button>
            : cfg.mode === 'cli'
              ? <button className="btn sm" onClick={() => act('open')}><Icon name="expand" size={11} /> Ouvrir</button>
              : <button className="btn sm" onClick={() => act('update')}>Mettre à jour</button>}
          <Toggle value={cfg.enabled} onChange={(v) => setAgentCfg(id, { enabled: v })} />
        </> : <>
          {st?.install && <button className="btn sm" onClick={() => { navigator.clipboard.writeText(st.install); toast('Commande d’installation copiée — collez-la dans PowerShell'); }}><Icon name="copy" size={12} /> Copier</button>}
          <button className="btn sm accent" onClick={() => act('page')}>Installer</button>
        </>}
        <button className="icon-btn sm" title="Plus" onClick={(e) => openMenu(e, [
          ...(installed ? [
            { icon: 'expand', label: 'Ouvrir dans un terminal', onClick: () => act('open') },
            { icon: 'person', label: st.loggedIn ? 'Changer de compte' : 'Se connecter', onClick: () => act('login') },
            { icon: 'download', label: 'Mettre à jour', onClick: () => act('update') },
          ] : []),
          { icon: 'link', label: 'Page officielle', onClick: () => act('page') },
          { icon: 'convert', label: 'Utiliser pour Lumi', onClick: () => { setAgentCfg(id, { enabled: true, mode: 'chat' }); setSettings({ aiProvider: 'agent:' + id }); toast(`Lumi utilise maintenant ${m.name}`); } },
        ])}><Icon name="more" size={14} /></button>
        <button className={`icon-btn sm ag-chev ${open ? 'open' : ''}`} onClick={() => setOpen(!open)}><Icon name="right" size={13} /></button>
        </div>
      </div>
      {open && (
        <div className="ag-details">
          <div className="ag-kv"><span>Compte</span><b>{statusTxt}{st?.loggedIn === false ? '' : ''}</b><span className="muted small">{m.sub}</span></div>
          {installed && <div className="ag-kv"><span>Emplacement</span><code className="small">{st.path}</code></div>}
          <div className="ag-kv"><span>Commande CLI</span><input className="input" value={cmd} onChange={(e) => setCmd(e.target.value)} onBlur={() => setAgentCfg(id, { command: cmd.trim() || cfg.command })} /></div>
          <div className="ag-kv"><span>Modèle (Chat)</span>
            {id === 'claude'
              ? <select className="select" value={cfg.model} onChange={(e) => setAgentCfg(id, { model: e.target.value })}>{(st?.models || [['sonnet', 'Sonnet (rapide)'], ['opus', 'Opus'], ['haiku', 'Haiku'], ['', 'Par défaut']]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              : <input className="input" placeholder="Par défaut" value={cfg.model} onChange={(e) => setAgentCfg(id, { model: e.target.value })} />}
          </div>
          <div className="ag-kv"><span>Exécutable</span><input className="input" placeholder="Détection automatique" value={cfg.path} onChange={(e) => setAgentCfg(id, { path: e.target.value })} onBlur={() => refreshAgents()} /></div>
          {installed && <div className="ag-actions"><button className="btn sm" onClick={() => act('login')}>{st.loggedIn ? 'Changer de compte' : 'Se connecter'}</button><button className="btn sm" onClick={() => act('open')}><Icon name="expand" size={12} /> Ouvrir dans un terminal</button></div>}
        </div>
      )}
      {menuNode}
    </div>
  );
}

function AgentsSection({ s }) {
  const { agents, busy, refresh } = useAgents();
  const n = agents ? AGENT_IDS.filter((id) => agents[id]?.installed).length : 0;
  return <>
    <div className="set-info">Utilisez les agents IA déjà installés sur votre PC avec <b>votre propre abonnement</b> (Claude Pro/Max, ChatGPT, compte Google…), sans clé API. En mode <b>Chat</b>, l'agent répond dans Lumi et crée vos événements, listes et habitudes ; en mode <b>CLI</b>, il s'ouvre dans un terminal. Daylo lance les outils officiels sans les modifier et ne voit jamais vos identifiants.</div>
    <div className="ag-head"><b>Installés</b><span className="ag-badge">{agents ? `${n} détecté${n > 1 ? 's' : ''}` : '…'}</span><span className="grow" /><button className="btn ghost sm" disabled={busy} onClick={refresh}><Icon name="repeat" size={12} /> {busy ? 'Recherche…' : 'Actualiser'}</button></div>
    <div className="ag-list">{AGENT_IDS.map((id) => <AgentRow key={id} id={id} st={agents?.[id]} />)}</div>
    <div className="set-hint pad-x">Les demandes comptent dans les limites de l'abonnement de chaque outil. Mode prévu pour votre usage personnel.</div>
  </>;
}

function VoiceSettings({ s }) {
  const [st, setSt] = useState(null);
  const [voices, setVoices] = useState(frenchVoices());
  const refresh = () => desk.stt.status(s.voiceModel || 'small').then(setSt);
  useEffect(() => {
    refresh();
    const off = desk.stt.onProgress(setSt);
    const t = setTimeout(() => setVoices(frenchVoices()), 500);
    return () => { off(); clearTimeout(t); };
  }, [s.voiceModel]);
  const model = s.voiceModel || 'small';
  const dl = st?.downloading;
  return <>
    <div className="set-sub">Voix</div>
    <Row label="Modèle de transcription" hint={dl ? `Téléchargement ${dl.model === 'live' ? 'du texte en direct' : ''}… ${Math.round(dl.received / 1048576)} / ${Math.round(dl.total / 1048576)} Mo` : st?.installed ? '✓ Installé sur ce PC — fonctionne sans Internet' : 'Se télécharge une seule fois'}>
      <Segmented value={model} onChange={(v) => setSettings({ voiceModel: v })} options={[{ value: 'base', label: 'Rapide · 160 Mo' }, { value: 'small', label: 'Précis · 375 Mo' }, { value: 'turbo', label: 'Très précis · 1 Go' }]} />
      {st && !st.installed && !dl && <button className="btn" onClick={async () => { const r = await desk.stt.install(model); if (!r.ok) toast(r.error); refresh(); }}>Télécharger</button>}
      {st?.installed && <button className="btn ghost danger" onClick={async () => { await desk.stt.remove(model); refresh(); }}>Supprimer</button>}
    </Row>
    <Row label="Texte en direct" hint={st?.models?.live?.installed ? '✓ Les mots s’affichent pendant que vous parlez (128 Mo)' : 'Affiche les mots pendant que vous parlez, puis les corrige avec le modèle choisi (128 Mo)'}>
      <Toggle value={s.voiceLive !== false} onChange={(v) => setSettings({ voiceLive: v })} />
      {s.voiceLive !== false && st && !st.models?.live?.installed && !dl && <button className="btn" onClick={async () => { const r = await desk.stt.install('live'); if (!r.ok) toast(r.error); refresh(); }}>Télécharger</button>}
    </Row>
    <Row label="Lire les réponses à voix haute"><Toggle value={s.voiceReplies !== false} onChange={(v) => setSettings({ voiceReplies: v })} /></Row>
    <Row label="Conversation continue" hint="Après sa réponse, Lumi vous écoute à nouveau"><Toggle value={s.voiceContinuous !== false} onChange={(v) => setSettings({ voiceContinuous: v })} /></Row>
    <Row label="Voix de Lumi" hint={voices.length ? 'Voix françaises installées sur Windows' : 'Aucune voix française trouvée : ajoutez-en dans Paramètres Windows ▸ Heure et langue ▸ Voix'}>
      <select className="select" value={s.voiceName || ''} onChange={(e) => setSettings({ voiceName: e.target.value })}>
        <option value="">Automatique</option>
        {voices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
      </select>
      <button className="btn" onClick={() => speak('Bonjour, je suis Lumi. Que puis-je faire pour vous ?')}><Icon name="speaker" size={13} /> Tester</button>
    </Row>
  </>;
}

export default function Settings() {
  const s = useStore((x) => x.settings);
  const ui = useUI();
  const [sec, setSec] = useState(ui.route.id || 'general');
  useEffect(() => { if (ui.route.id) setSec(ui.route.id); }, [ui.route.id]);
  const [info, setInfo] = useState(null);
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  useEffect(() => { desk?.info?.().then(setInfo); desk?.ai?.hasKey().then(setHasKey); }, []);
  const setPref = async (p) => { const r = await desk?.setPrefs?.(p); if (r) setInfo((i) => ({ ...i, prefs: r })); };

  const doImport = async () => {
    let text = null;
    if (desk?.importData) text = await desk.importData();
    else text = await new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = () => i.files[0]?.text().then(res); i.click(); });
    if (!text) return;
    if (!confirm('Importer remplacera toutes vos données actuelles. Continuer ?')) return;
    try { importJSON(text); toast('Données importées'); } catch (e) { alert('Import impossible : ' + e.message); }
  };

  return (
    <div className="page settings">
      <div className="page-head"><h1>Réglages</h1></div>
      <div className="set-layout">
        <div className="set-nav">{SECTIONS.map(([k, l, i, c]) => <button key={k} className={sec === k ? 'on' : ''} onClick={() => setSec(k)}><Tile icon={i} color={c} size={20} /> {l}</button>)}</div>
        <div className="set-body">
          {sec === 'general' && <>
            <Row label="Votre prénom" hint="Utilisé dans les salutations"><input className="input" value={s.name} onChange={(e) => setSettings({ name: e.target.value })} placeholder="Prénom" /></Row>
            <Row label="Son de validation" hint="Joué en cochant une tâche"><Toggle value={s.sound} onChange={(v) => setSettings({ sound: v })} /></Row>
            <Row label="Revue du soir" hint="Après 18 h sur la page Aujourd'hui"><Toggle value={s.eveningReview} onChange={(v) => setSettings({ eveningReview: v })} /></Row>
            {desk && <>
              <Row label="Lancer au démarrage de Windows"><Toggle value={!!info?.prefs?.launchAtLogin} onChange={(v) => setPref({ launchAtLogin: v })} /></Row>
              <Row label="Fermer dans la zone de notification" hint="La fenêtre se masque au lieu de quitter; les rappels continuent"><Toggle value={info?.prefs?.closeToTray !== false} onChange={(v) => setPref({ closeToTray: v })} /></Row>
              <Row label="Raccourci global d'ajout rapide" hint={`Actif : ${info?.hotkey || 'aucun'}`}>
                <select className="select" value={info?.prefs?.hotkey || 'Alt+Space'} onChange={(e) => setPref({ hotkey: e.target.value }).then(() => desk.info().then(setInfo))}>
                  {['Alt+Space', 'Control+Alt+Space', 'Control+Shift+Space', 'Control+Alt+N', 'Super+Shift+D'].map((k) => <option key={k} value={k}>{k.replace('Control', 'Ctrl').replace('Super', 'Win')}</option>)}
                </select>
              </Row>
            </>}
          </>}
          {sec === 'appearance' && <>
            <Row label="Thème"><Segmented value={s.theme} onChange={(v) => setSettings({ theme: v })} options={[{ value: 'light', label: 'Clair' }, { value: 'dark', label: 'Sombre' }, { value: 'system', label: 'Système' }]} /></Row>
            <Row label="Effet Liquid Glass" hint="Panneaux translucides et flous au-dessus du fond d'écran"><Toggle value={s.glass !== false} onChange={(v) => setSettings({ glass: v })} /></Row>
            <Row label="Fond d'écran"><div className="wp-picker">{WALLPAPERS.map(([k, l]) => <button key={k} title={l} className={`wp-thumb wp-${k} ${(s.wallpaper || 'aurora') === k ? 'on' : ''}`} onClick={() => setSettings({ wallpaper: k })} />)}</div></Row>
            <Row label="Couleur d'accent"><div className="swatches">{ACCENTS.map((c) => <button key={c} className={`swatch ${s.accent === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setSettings({ accent: c })} />)}</div></Row>
            <Row label="Panneau de droite visible"><Toggle value={s.rightRail} onChange={(v) => setSettings({ rightRail: v })} /></Row>
            <Row label="Barre latérale repliée"><Toggle value={s.sidebarCollapsed} onChange={(v) => setSettings({ sidebarCollapsed: v })} /></Row>
          </>}
          {sec === 'calendar' && <>
            <Row label="Premier jour de la semaine"><Segmented value={s.firstDay} onChange={(v) => setSettings({ firstDay: v })} options={[{ value: 1, label: 'Lundi' }, { value: 0, label: 'Dimanche' }, { value: 6, label: 'Samedi' }]} /></Row>
            <Row label="Vue par défaut"><Segmented value={s.calendarView} onChange={(v) => setSettings({ calendarView: v })} options={[{ value: 'day', label: 'Jour' }, { value: '3day', label: '3 jours' }, { value: 'week', label: 'Semaine' }, { value: 'month', label: 'Mois' }]} /></Row>
            <Row label="Heures de travail" hint="Les heures en dehors sont grisées">
              <select className="select" value={s.workStart} onChange={(e) => setSettings({ workStart: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}:00</option>)}</select>
              <span className="muted"> à </span>
              <select className="select" value={s.workEnd} onChange={(e) => setSettings({ workEnd: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h + 1}>{h + 1}:00</option>)}</select>
            </Row>
            <Row label="Durée par défaut des événements"><select className="select" value={s.defaultEventMin} onChange={(e) => setSettings({ defaultEventMin: Number(e.target.value) })}>{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</select></Row>
            <Row label="Afficher les tâches datées dans le calendrier"><Toggle value={s.showDueTasksInCalendar} onChange={(v) => setSettings({ showDueTasksInCalendar: v })} /></Row>
          </>}
          {sec === 'notifications' && <>
            <Row label="Notifications" hint="Rappels de tâches, d'événements et d'habitudes (notifications Windows)"><Toggle value={s.notifications} onChange={(v) => setSettings({ notifications: v })} /></Row>
            <Row label="Tester"><button className="btn" onClick={() => (desk?.notify ? desk.notify('Daylo', 'Les notifications fonctionnent 🎉') : new Notification('Daylo', { body: 'Les notifications fonctionnent 🎉' }))}>Envoyer une notification test</button></Row>
          </>}
          {sec === 'agents' && (desk ? <AgentsSection s={s} /> : <div className="muted">Les agents sont disponibles dans l'application Windows.</div>)}
          {sec === 'ai' && <>
            <div className="set-info">Lumi peut utiliser un <b>agent installé sur votre PC</b> avec votre abonnement (Claude, Codex, Antigravity, OpenCode — voir <button className="link-btn" onClick={() => setSec('agents')}>Agents</button>) ou une <b>clé API</b> Anthropic (facturée à l'usage). Sans l'un ni l'autre, Lumi répond en mode hors ligne.</div>
            {desk ? <>
              <Row label="Moteur de Lumi">
                <select className="select" value={s.aiProvider || 'auto'} onChange={(e) => setSettings({ aiProvider: e.target.value })}>
                  <option value="auto">Automatique</option>
                  {AGENT_IDS.map((id) => <option key={id} value={'agent:' + id}>{AGENT_META[id].name} — {AGENT_META[id].sub}</option>)}
                  <option value="api">Clé API Anthropic</option>
                  <option value="offline">Hors ligne</option>
                </select>
              </Row>
              <div className="set-sub">Clé API</div>
              <Row label="Clé API Anthropic" hint={hasKey ? '✓ Clé enregistrée (chiffrée avec Windows DPAPI)' : 'Facultatif — à créer sur console.anthropic.com ▸ API Keys'}>
                <input className="input" type="password" placeholder={hasKey ? '••••••••••••' : 'sk-ant-…'} value={key} onChange={(e) => setKey(e.target.value)} />
                <button className="btn accent" onClick={async () => { await desk.ai.setKey(key.trim()); setHasKey(!!key.trim()); setKey(''); toast(key.trim() ? 'Clé enregistrée' : 'Clé supprimée'); }}>{key.trim() ? 'Enregistrer' : hasKey ? 'Supprimer' : 'Enregistrer'}</button>
              </Row>
              <Row label="Modèle (clé API)">
                <select className="select" value={s.aiModel} onChange={(e) => setSettings({ aiModel: e.target.value })}>
                  <option value="claude-opus-5-5">Claude Opus 5.5 (recommandé)</option>
                  <option value="claude-sonnet-5-5">Claude Sonnet 5.5 (rapide)</option>
                  <option value="claude-haiku-5-5">Claude Haiku 5.5 (économique)</option>
                </select>
              </Row>
              <VoiceSettings s={s} />
            </> : <div className="muted">L'assistant IA est disponible dans l'application Windows.</div>}
          </>}
          {sec === 'data' && <>
            <div className="set-info">Toutes vos données sont stockées localement sur ce PC (aucun serveur). Pensez à exporter une sauvegarde de temps en temps.</div>
            <Row label="Sauvegarde complète" hint="Fichier JSON réimportable"><button className="btn" onClick={() => save(exportJSON(), `daylo-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`, 'application/json')}><Icon name="download" size={13} /> Exporter</button><button className="btn" onClick={doImport}><Icon name="upload" size={13} /> Importer</button></Row>
            <Row label="Exporter en tableur" hint="CSV : notes, tâches et événements"><button className="btn" onClick={() => save('\ufeff' + exportCSV(), 'daylo-export.csv', 'text/csv')}><Icon name="table" size={13} /> Exporter CSV</button></Row>
            <Row label="Visite guidée" hint="Revoir la présentation de l'application (les exemples sont retirés à la fin)"><button className="btn" onClick={() => setSettings({ tourDone: false })}>Revoir</button></Row>
            <Row label="Contenu d'exemple" hint="Retirer d'éventuels exemples restants"><button className="btn" onClick={() => { removeSample(); toast('Exemples retirés'); }}>Retirer</button></Row>
            <Row label="Réinitialiser" hint="Efface toutes les données locales"><button className="btn danger" onClick={() => { if (confirm('Effacer DÉFINITIVEMENT toutes les données ?') && confirm('Vraiment sûr ? Cette action est irréversible.')) resetAll(); }}>Tout effacer</button></Row>
          </>}
          {sec === 'shortcuts' && (
            <div className="shortcuts">
              {[['Alt+Espace', 'Ajout rapide depuis n’importe où (global)'], ['Ctrl+K ou /', 'Rechercher / palette de commandes'], ['Ctrl+N ou N', 'Nouvel élément'], ['Ctrl+Maj+N', 'Nouvel événement'], ['Ctrl+Alt+N', 'Nouvelle note'], ['Ctrl+1 … 7', "Aujourd'hui, À venir, Calendrier, Notes, Tâches, Événements, Habitudes"], ['Ctrl+J', 'Assistant Lumi'], ['Ctrl+\\', 'Afficher/masquer la barre latérale'], ['Ctrl+.', 'Afficher/masquer le panneau de droite'], ['Ctrl+Z / Ctrl+Maj+Z', 'Annuler / rétablir'], ['Alt+← / Alt+→', 'Précédent / suivant'], ['Suppr', "Mettre l'élément ouvert à la corbeille"], ['Échap', 'Fermer le panneau'], ['Calendrier : ← → T J S M', 'Naviguer, aujourd’hui, vues'], ['Notes : /', 'Menu des blocs'], ['Notes : @', 'Mentionner une tâche, un événement, une note'], ['Notes : « 12*3 = »', 'Ligne magique (calcul)'], ['Notes : # , - , [] , > , ```', 'Raccourcis Markdown'], ['Palette : Tab', 'Changer le type (tâche / événement / note / habitude)']].map(([k, d]) => (
                <div key={k} className="sc-row"><kbd>{k}</kbd><span>{d}</span></div>
              ))}
            </div>
          )}
          {sec === 'about' && <>
            <div className="about"><div className="about-logo">☀</div><div><b>Daylo</b> {info?.version ? 'v' + info.version : ''}<div className="muted">Tâches, notes, calendrier et habitudes — en un seul endroit.</div></div></div>
            <Row label="Icônes" hint="Framework7 Icons — licence MIT © Vladimir Kharlampidi"><span className="muted small">licenses/framework7-icons.txt</span></Row>
            <Row label="Données locales" hint="Stockées dans %APPDATA%\Daylo"><span className="muted small">{Object.keys(getState().items).length} éléments</span></Row>
          </>}
        </div>
      </div>
    </div>
  );
}
