import React, { useEffect, useState } from 'react';
import { useStore, setSettings, exportJSON, exportCSV, importJSON, loadSample, removeSample, resetAll, getState } from '../store.js';
import { Icon, Tile, Segmented, toast } from '../ui.jsx';
import { frenchVoices, speak } from '../voice.js';
import { ccStatus } from '../components/RightRail.jsx';

const desk = typeof window !== 'undefined' ? window.daylo : null;
const ACCENTS = ['#e5484d', '#f76b15', '#f5a524', '#46a758', '#12a594', '#0090ff', '#6e56cf', '#d6409f', '#1c1c1e'];
const SECTIONS = [['general', 'Général', 'settings', '#8e8e93'], ['appearance', 'Apparence', 'today', '#007aff'], ['calendar', 'Calendrier', 'calendar', '#ff3b30'], ['notifications', 'Notifications', 'bell', '#ff2d55'], ['ai', 'Assistant IA', 'sparkle', '#af52de'], ['data', 'Données', 'download', '#34c759'], ['shortcuts', 'Raccourcis', 'grip', '#ff9500'], ['about', 'À propos', 'note', '#5ac8fa']];
const WALLPAPERS = [['aurora', 'Aurore'], ['sunset', 'Coucher de soleil'], ['ocean', 'Océan'], ['meadow', 'Prairie'], ['graphite', 'Graphite']];

function Row({ label, hint, children }) {
  return <div className="set-row"><div className="set-label"><div>{label}</div>{hint && <div className="set-hint">{hint}</div>}</div><div className="set-ctl">{children}</div></div>;
}
function Toggle({ value, onChange }) { return <button className={`toggle ${value ? 'on' : ''}`} onClick={() => onChange(!value)}><span /></button>; }

async function save(content, name, mime) {
  if (desk?.exportData) { const p = await desk.exportData(content, name); if (p) toast('Exporté : ' + p); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type: mime })); a.download = name; a.click();
}

function ClaudeCodeSettings({ s }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = async () => { setBusy(true); setSt(await ccStatus(true)); setBusy(false); };
  useEffect(() => { refresh(); }, [s.ccPath]);
  const cmd = 'irm https://claude.ai/install.ps1 | iex';
  return <>
    <div className="set-sub">Abonnement Claude</div>
    <Row label="Claude Code" hint={!st ? 'Recherche…' : st.installed ? `✓ Installé${st.version ? ' (v' + st.version + ')' : ''}` : 'Non trouvé sur ce PC'}>
      {st && !st.installed && <button className="btn accent" onClick={() => desk.cc.install()}>Installer</button>}
      <button className="btn" disabled={busy} onClick={refresh}>{busy ? 'Vérification…' : 'Vérifier'}</button>
    </Row>
    {st && !st.installed && (
      <div className="set-info small">Installez Claude Code : ouvrez <b>PowerShell</b> et collez la commande ci-dessous, puis cliquez sur « Vérifier ».
        <div className="cc-cmd"><code>{cmd}</code><button className="btn sm" onClick={() => { navigator.clipboard.writeText(cmd); toast('Commande copiée'); }}><Icon name="copy" size={12} /> Copier</button></div>
      </div>
    )}
    {st?.installed && (
      <Row label="Compte Claude" hint={st.loggedIn ? (/api/i.test(st.authMethod || '') ? '✓ Connecté avec une clé API (facturée à l’usage, pas l’abonnement)' : '✓ Connecté avec votre compte Claude') : 'Connectez-vous avec votre compte Claude (Pro, Max…) dans la fenêtre qui s’ouvre, puis cliquez sur « Vérifier ».'}>
        <button className={`btn ${st.loggedIn ? '' : 'accent'}`} onClick={() => desk.cc.login(s.ccPath || '')}>{st.loggedIn ? 'Changer de compte' : 'Se connecter'}</button>
      </Row>
    )}
    <Row label="Modèle (abonnement)" hint="Sonnet est le plus rapide ; Opus consomme davantage votre quota">
      <select className="select" value={s.ccModel || 'sonnet'} onChange={(e) => setSettings({ ccModel: e.target.value })}>
        <option value="sonnet">Sonnet (recommandé)</option>
        <option value="opus">Opus</option>
        <option value="haiku">Haiku</option>
        <option value="">Par défaut de Claude Code</option>
      </select>
    </Row>
    <div className="set-hint pad-x">Daylo lance Claude Code sans le modifier : vous vous connectez par la page officielle d'Anthropic et Daylo ne voit jamais vos identifiants. Les demandes comptent dans les limites de votre abonnement. Utilisez ce mode pour votre usage personnel.</div>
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
    <Row label="Reconnaissance vocale" hint={dl ? `Téléchargement… ${Math.round(dl.received / 1048576)} / ${Math.round(dl.total / 1048576)} Mo` : st?.installed ? '✓ Installée sur ce PC — fonctionne sans Internet' : 'Le modèle se télécharge une seule fois'}>
      <Segmented value={model} onChange={(v) => setSettings({ voiceModel: v })} options={[{ value: 'small', label: 'Précise (375 Mo)' }, { value: 'base', label: 'Rapide (160 Mo)' }]} />
      {st && !st.installed && !dl && <button className="btn" onClick={async () => { const r = await desk.stt.install(model); if (!r.ok) toast(r.error); refresh(); }}>Télécharger</button>}
      {st?.installed && <button className="btn ghost danger" onClick={async () => { await desk.stt.remove(model); refresh(); }}>Supprimer</button>}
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
  const [sec, setSec] = useState('general');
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
          {sec === 'ai' && <>
            <div className="set-info">Lumi peut utiliser <b>votre abonnement Claude</b> (Pro, Max…) grâce à <b>Claude Code</b>, l'outil officiel d'Anthropic installé sur votre PC, ou une <b>clé API</b> (facturée à l'usage). Sans l'un ni l'autre, Lumi répond en mode hors ligne.</div>
            {desk ? <>
              <Row label="Moteur de Lumi">
                <select className="select" value={s.aiProvider || 'auto'} onChange={(e) => setSettings({ aiProvider: e.target.value })}>
                  <option value="auto">Automatique</option>
                  <option value="claude-code">Abonnement Claude (Claude Code)</option>
                  <option value="api">Clé API Anthropic</option>
                  <option value="offline">Hors ligne</option>
                </select>
              </Row>
              <ClaudeCodeSettings s={s} />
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
