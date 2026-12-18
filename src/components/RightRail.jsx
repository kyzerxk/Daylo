import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, tasksOf, eventsOnDay, getState, setState, uid, undo, isOverdue } from '../store.js';
import { useUI, nav } from '../nav.js';
import { Icon, ItemRow, useMenu, Empty, toast } from '../ui.jsx';
import { todayYmd } from '../dates.js';
import { createFromText, openItem } from '../actions.js';
import { parseQuick, KIND_LABEL } from '../quickadd.js';
import ItemDetail from './ItemDetail.jsx';
import { askClaude, askAgent, localAnswer } from '../assistant.js';
import { pickEngine, engineLabel, agentCfg } from '../agents.js';
import { VoiceWave, LiveText, createLevelBus, animateWords } from './VoiceFx.jsx';
import { listen, transcribe, browserRecognize, localStt, voiceSupported, voiceModel, speak, stopSpeaking } from '../voice.js';

const desk = typeof window !== 'undefined' ? window.daylo : null;

function Inbox() {
  const [scope, setScope] = useState('inbox');
  const [text, setText] = useState('');
  const [openMenu, menuNode] = useMenu();
  const ui = useUI();
  const T = todayYmd();
  const data = useStore((s) => {
    const ts = tasksOf(s).filter((t) => !t.parentId && !t.done);
    return {
      overdue: ts.filter(isOverdue),
      inbox: ts.filter((t) => t.inbox && !t.due && !t.plan),
      today: ts.filter((t) => t.due === T),
      events: eventsOnDay(s, T),
      recentNotes: Object.values(s.items).filter((i) => i.kind === 'note' && !i.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6),
      added: Object.values(s.items).filter((i) => !i.deletedAt && !i.parentId && !(i.kind === 'task' && i.inbox && !i.due && !i.plan)).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 6),
    };
  });
  const [kind, setKind] = useState('auto');
  const titles = { inbox: 'Boîte de réception', agenda: 'Agenda du jour', notes: 'Notes récentes' };
  const guess = text.trim() ? parseQuick(text).kind : null;
  const add = () => {
    if (!text.trim()) return;
    const it = createFromText(text, {}, kind === 'auto' ? null : kind);
    setText('');
    if (it) toast(`${KIND_LABEL[it.kind]} ajouté${it.kind === 'note' || it.kind === 'habit' ? 'e' : ''} : ${it.title || 'Sans titre'}`, { label: 'Ouvrir', onClick: () => openItem(it) });
  };
  const KINDS = [
    { k: 'auto', label: 'Auto', icon: 'sparkle' },
    { k: 'task', label: 'Tâche', icon: 'tasks' },
    { k: 'event', label: 'Événement', icon: 'events' },
    { k: 'note', label: 'Note', icon: 'notes' },
    { k: 'habit', label: 'Habitude', icon: 'habits' },
  ];
  const PH = { auto: 'Ajouter… (« demain 10h réunion », « méditer chaque jour »)', task: 'Nouvelle tâche…', event: 'Nouvel événement… (« vendredi 14h-15h dentiste »)', note: 'Titre de la nouvelle note…', habit: 'Nouvelle habitude… (« lire chaque soir 21h »)' };
  return (
    <div className="rail-inner">
      <div className="rail-head">
        <button className="rail-title" onClick={(e) => openMenu(e, Object.entries(titles).map(([k, v]) => ({ label: v, active: scope === k, onClick: () => setScope(k) })))}>{titles[scope]} <Icon name="down" size={12} /></button>
        <span className="grow" />
        <button className="icon-btn sm" title="Assistant" onClick={() => nav.rail('assistant')}><Icon name="sparkle" size={14} /></button>
      </div>
      <div className="rail-add-wrap" data-tour="rail-add">
        <div className="rail-add"><Icon name="plus" size={14} /><input placeholder={PH[kind]} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          {kind === 'auto' && guess && <span className={`kind-guess k-${guess}`}>{KIND_LABEL[guess]}</span>}
        </div>
        <div className="kind-chips">{KINDS.map((o) => <button key={o.k} className={`kind-chip ${kind === o.k ? 'on' : ''}`} onClick={() => setKind(o.k)}><Icon name={o.icon} size={12} />{o.label}</button>)}</div>
      </div>
      <div className="rail-scroll">
        {scope === 'inbox' && (
          <>
            {data.overdue.length > 0 && <><div className="rail-sec red">En retard</div>{data.overdue.map((t) => <ItemRow key={t.id} item={t} selected={ui.openId === t.id} />)}</>}
            <div className="rail-sec">Boîte de réception</div>
            {data.inbox.length ? data.inbox.map((t) => <ItemRow key={t.id} item={t} selected={ui.openId === t.id} />) : <div className="rail-empty">Rien à trier. Les tâches sans date arrivent ici.</div>}
            {data.added.length > 0 && <><div className="rail-sec">Ajoutés récemment</div>
            {data.added.map((n) => <ItemRow key={n.id} item={n} compact selected={ui.openId === n.id} />)}</>}
          </>
        )}
        {scope === 'agenda' && (
          <>
            {data.events.map((e) => <ItemRow key={e.id} item={e} showDate={false} selected={ui.openId === e.id} />)}
            {data.today.map((t) => <ItemRow key={t.id} item={t} showDate={false} selected={ui.openId === t.id} />)}
            {!data.events.length && !data.today.length && <div className="rail-empty">Journée libre ✨</div>}
          </>
        )}
        {scope === 'notes' && data.recentNotes.map((n) => <ItemRow key={n.id} item={n} />)}
      </div>
      {menuNode}
    </div>
  );
}

function Md({ text, animate }) {
  // Markdown minimal : **gras**, _italique_, listes
  let html = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1<i>$2</i>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/^[-*]\s/gm, '• ').replace(/\n/g, '<br/>');
  if (animate) html = animateWords(html);
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />;
}

const TOOL_LABEL = { list_items: 'Lecture du planning', create_task: 'Tâche créée', create_event: 'Événement créé', create_note: 'Note créée', create_habit: 'Habitude créée', update_item: 'Élément modifié', complete_item: 'Élément terminé', delete_item: 'Mis à la corbeille' };

function trimHistory(arr) {
  if (arr.length <= 40) return arr;
  for (let i = arr.length - 40; i < arr.length; i++) if (arr[i].role === 'user' && typeof arr[i].content === 'string') return arr.slice(i);
  return [];
}

function VoiceSetup({ onReady, onCancel }) {
  const model = voiceModel();
  const [st, setSt] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    desk.stt.status(model).then(setSt);
    const off = desk.stt.onProgress((x) => setSt(x));
    return off;
  }, []);
  const dl = st?.downloading;
  const size = (st?.models?.[model]?.sizeMb || 375) + (getState().settings.voiceLive !== false && !st?.models?.live?.installed ? st?.models?.live?.sizeMb || 128 : 0);
  const go = async () => {
    setErr('');
    const r = await desk.stt.install(model);
    if (!r.ok) { setErr(r.error); return; }
    if (getState().settings.voiceLive !== false) await desk.stt.install('live').catch(() => {});
    onReady();
  };
  const pct = dl && dl.total ? Math.min(100, Math.round((dl.received / dl.total) * 100)) : 0;
  return (
    <div className="voice-setup">
      <div className="vs-icon"><Icon name="mic" size={20} /></div>
      <div className="vs-title">Activer la voix</div>
      <div className="vs-sub">Daylo transcrit votre voix directement sur votre PC : rien n'est envoyé sur Internet. Le modèle de reconnaissance ({size} Mo) se télécharge une seule fois.</div>
      {dl ? (
        <>
          <div className="vs-bar"><span style={{ width: pct + '%' }} /></div>
          <div className="muted small">{dl.model === 'live' ? 'Texte en direct… ' : dl.phase === 'archive' ? 'Téléchargement (source de secours)… ' : 'Téléchargement… '}{Math.round(dl.received / 1048576)} / {Math.round(dl.total / 1048576)} Mo</div>
        </>
      ) : (
        <div className="vs-actions"><button className="btn ghost sm" onClick={onCancel}>Plus tard</button><button className="btn accent sm" onClick={go}>Télécharger</button></div>
      )}
      {err && <div className="msg error">{err}</div>}
    </div>
  );
}

function Assistant() {
  const chat = useStore((s) => s.chats[0]) || null;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const [engine, setEngine] = useState('offline');
  const provider = useStore((x) => x.settings.aiProvider);
  const [voice, setVoice] = useState('off'); // off | setup | listening | transcribing | thinking | speaking
  const [level, setLevel] = useState(0);
  const [partial, setPartial] = useState('');
  const bus = useMemo(() => createLevelBus(), []);
  const session = useRef({ active: false, rec: null, stopTalk: null });
  const scroller = useRef(null);
  const msgs = chat?.view || [];
  useEffect(() => { desk?.ai?.hasKey().then(setHasKey); return () => endVoice(); }, []);
  useEffect(() => { pickEngine().then(setEngine); }, [provider]);
  useEffect(() => { scroller.current?.scrollTo(0, 1e9); }, [msgs.length, busy, voice]);

  const saveChat = (patch) => setState((s) => {
    const c = s.chats[0] || { id: uid(), view: [], api: [] };
    return { ...s, chats: [{ ...c, ...patch(c) }, ...s.chats.slice(1)] };
  }, false);

  /** Envoie une question ; retourne le texte de la réponse (pour la lecture vocale). */
  const send = async (q, { fromVoice = false } = {}) => {
    q = (q ?? text).trim(); if (!q || busy) return '';
    if (!fromVoice) setText('');
    saveChat((c) => ({ view: [...c.view, { role: 'user', text: q, voice: fromVoice || undefined }] }));
    setBusy(true);
    let reply = '';
    try {
      const eng = await pickEngine(); setEngine(eng);
      if (eng.startsWith('agent:')) {
        const id = eng.slice(6);
        const hist = (getState().chats[0]?.view || []).filter((m) => m.role === 'user' || m.role === 'assistant').slice(0, -1);
        reply = await askAgent(id, agentCfg(id), q, hist, (st) => saveChat((c) => ({ view: [...c.view, { role: 'tool', name: st.name, input: st.input }] })));
        saveChat((c) => ({ view: [...c.view, { role: 'assistant', text: reply, t: Date.now() }] }));
      } else if (eng === 'api') {
        const prior = getState().chats[0]?.api || [];
        const history = [...prior, { role: 'user', content: q }];
        const out = await askClaude(history, (st) => {
          if (st.type === 'text') reply += (reply ? '\n' : '') + st.text;
          saveChat((c) => ({ view: [...c.view, st.type === 'text' ? { role: 'assistant', text: st.text, t: Date.now() } : { role: 'tool', name: st.name, input: st.input }] }));
        });
        saveChat(() => ({ api: trimHistory(out) }));
      } else {
        reply = localAnswer(q);
        saveChat((c) => ({ view: [...c.view, { role: 'assistant', text: reply, t: Date.now() }] }));
      }
    } catch (e) {
      reply = '';
      saveChat((c) => ({ view: [...c.view, { role: 'error', text: String(e.message || e) }] }));
    }
    setBusy(false);
    return reply;
  };

  // ---------- Conversation vocale ----------
  const endVoice = () => {
    const ss = session.current; ss.active = false;
    ss.rec?.cancel(); ss.rec = null;
    ss.stopTalk?.(); ss.stopTalk = null; stopSpeaking();
    clearInterval(ss.partialTimer); ss.partialTimer = null; ss.after = null;
    setVoice('off'); setLevel(0); setPartial('');
  };
  const voiceTurn = async () => {
    const ss = session.current;
    if (!ss.active) return;
    setVoice('listening');
    let heard = '';
    try {
      if (localStt()) {
        setPartial(''); ss.after = 'send';
        desk.stt.warm?.(voiceModel());
        // Texte en direct : modèle en continu si installé, sinon Whisper par intervalles
        const live = getState().settings.voiceLive !== false ? await desk.stt.liveStart?.().catch(() => false) : false;
        let pend = [], pendLen = 0, lastSend = 0;
        const offLive = live ? desk.stt.onLive((t) => { if (ss.active && t) setPartial(t); }) : null;
        const rec = listen({
          onLevel: (l, voiced) => bus.push(l, voiced),
          onChunk: live ? (d) => {
            pend.push(d); pendLen += d.length;
            const now = performance.now();
            if (now - lastSend > 120) {
              const out = new Float32Array(pendLen); let o = 0; for (const c of pend) { out.set(c, o); o += c.length; }
              desk.stt.liveChunk(out); pend = []; pendLen = 0; lastSend = now;
            }
          } : undefined,
        });
        ss.rec = rec;
        let inflight = false;
        if (!live) {
          ss.partialTimer = setInterval(async () => {
            if (inflight || !rec.speaking) return;
            const snap = rec.snapshot(); if (!snap || snap.length < 12000) return;
            inflight = true;
            try { const t = await transcribe(snap); if (ss.active && t && !ss.finalDone) setPartial(t); } catch {}
            inflight = false;
          }, 900);
        }
        ss.finalDone = false;
        const samples = await rec.done;
        clearInterval(ss.partialTimer); ss.partialTimer = null; ss.rec = null;
        if (live) { desk.stt.liveStop(); offLive?.(); }
        if (!ss.active) return;
        if (!samples) { endVoice(); return; }
        setVoice('transcribing');
        heard = await transcribe(samples);
        if (heard) heard = heard[0].toUpperCase() + heard.slice(1);
        ss.finalDone = true;
        if (heard) { setPartial(heard); await new Promise((r) => setTimeout(r, 700)); }
      } else {
        ss.rec = browserRecognize({ onLevel: setLevel });
        heard = await ss.rec.done; ss.rec = null; setLevel(0);
      }
    } catch (e) {
      saveChat((c) => ({ view: [...c.view, { role: 'error', text: String(e.message || e) }] }));
      endVoice(); return;
    }
    if (!ss.active) return;
    if (!heard) { endVoice(); return; }
    if (ss.after === 'edit') { endVoice(); setText((t) => (t ? t + ' ' : '') + heard); return; }
    setPartial('');
    setVoice('thinking');
    const reply = await send(heard, { fromVoice: true });
    if (!ss.active) return;
    if (reply && getState().settings.voiceReplies !== false) {
      setVoice('speaking');
      await new Promise((r) => { ss.stopTalk = speak(reply, { onEnd: r }); });
      ss.stopTalk = null;
    }
    if (ss.active && getState().settings.voiceContinuous !== false) voiceTurn(); else endVoice();
  };
  const startVoice = async () => {
    if (voice !== 'off') {
      // Pendant l'écoute : un appui termine la phrase ; sinon il arrête la conversation.
      if (voice === 'listening' && session.current.rec) { session.current.after = 'send'; session.current.rec.stop(); return; }
      endVoice(); return;
    }
    if (localStt()) {
      const st = await desk.stt.status(voiceModel());
      if (!st.installed) { setVoice('setup'); return; }
      if (getState().settings.voiceLive !== false && !st.models?.live?.installed && !st.downloading) {
        toast('Téléchargement du texte en direct (128 Mo) en arrière-plan…');
        desk.stt.install('live').then((r) => r.ok && toast('Texte en direct activé ✓'));
      }
    }
    session.current.active = true;
    voiceTurn();
  };

  useEffect(() => {
    const h = (e) => send(e.detail);
    window.addEventListener('daylo-ask', h);
    return () => window.removeEventListener('daylo-ask', h);
  });

  const SUGG = ["Qu'est-ce que j'ai au programme aujourd'hui ?", 'Ajoute une habitude : faire 100 pompes tous les jours', 'Fais-moi une liste de courses avec du lait, des œufs et du pain', 'Ajoute dimanche à 15h dentiste'];
  const VLABEL = { listening: 'Je vous écoute…', transcribing: 'Transcription…', thinking: 'Lumi réfléchit…', speaking: 'Lumi répond…' };
  return (
    <div className="rail-inner">
      <div className="rail-head">
        <span className="rail-title static"><Icon name="sparkle" size={14} /> Lumi</span>
        <span className="grow" />
        <button className="btn ghost sm" onClick={() => { endVoice(); setState((s) => ({ ...s, chats: [] }), false); }}>Nouvelle discussion</button>
        <button className="icon-btn sm" onClick={() => nav.rail('inbox')} title="Boîte de réception"><Icon name="inbox" size={14} /></button>
      </div>
      <div className="rail-scroll chat" ref={scroller}>
        {!msgs.length && voice !== 'setup' && (
          <div className="ask-hero">
            <div className="ask-orb"><Icon name="sparkle" size={26} /></div>
            <div className="ask-title">Demandez à Lumi</div>
            <div className="ask-sub">{engine !== 'offline' ? 'Votre assistant de planification, connecté à toute votre journée. Écrivez ou appuyez sur le micro pour parler.' : 'Écrivez ou appuyez sur le micro pour parler. Lumi ajoute vos événements, listes et habitudes.'}</div>
            <div className="ask-sugg">{SUGG.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => m.role === 'tool' ? (
          <div key={i} className="msg tool"><Icon name="sparkle" size={11} /> {TOOL_LABEL[m.name] || m.name}{m.input?.title ? ` · ${m.input.title}` : ''}{m.name !== 'list_items' && <button className="link-btn" onClick={undo}>Annuler</button>}</div>
        ) : (
          <div key={i} className={`msg ${m.role}`}>{m.role === 'assistant' ? <Md text={m.text} animate={m.t && Date.now() - m.t < 4000} /> : <>{m.voice && <Icon name="mic" size={11} className="msg-mic" />}{m.text}</>}</div>
        ))}
        {busy && voice === 'off' && <div className="msg assistant typing"><span /><span /><span /></div>}
        {voice === 'setup' && <VoiceSetup onReady={() => { setVoice('off'); session.current.active = true; voiceTurn(); }} onCancel={() => setVoice('off')} />}
      </div>
      {(voice === 'thinking' || voice === 'speaking' || (voice === 'listening' && !localStt())) && (
        <div className={`voice-live v-${voice}`} onClick={startVoice}>
          <div className="vl-orb" style={{ '--lvl': level }}><Icon name={voice === 'speaking' ? 'speaker' : 'mic'} size={20} /></div>
          <div className="vl-text"><div className="vl-label">{VLABEL[voice]}</div><div className="muted small">{voice === 'listening' ? 'Parlez, puis faites une pause. Touchez pour terminer.' : 'Touchez pour arrêter la conversation.'}</div></div>
          <button className="icon-btn sm" title="Arrêter" onClick={(e) => { e.stopPropagation(); endVoice(); }}><Icon name="x" size={14} /></button>
        </div>
      )}
      {(voice === 'listening' || voice === 'transcribing') && localStt() ? (
        <div className={`chat-input voice-mode ${voice}`}>
          <LiveText text={partial} placeholder={voice === 'transcribing' ? 'Transcription…' : 'Je vous écoute…'} />
          <div className="vm-row">
            <button className="vm-btn" title="Annuler" onClick={endVoice}><Icon name="x" size={14} /></button>
            <VoiceWave bus={bus} />
            <button className="vm-btn" title="Arrêter et modifier le texte" onClick={() => { const ss = session.current; ss.after = 'edit'; if (ss.rec) ss.rec.stop(); }}><Icon name="stop" size={11} /></button>
            <button className="vm-btn send" title="Envoyer" onClick={() => { const ss = session.current; ss.after = 'send'; if (ss.rec) ss.rec.stop(); }}><Icon name="arrow_up" size={14} /></button>
          </div>
        </div>
      ) : (
      <div className="chat-input">
        <textarea rows={2} placeholder="Demandez, planifiez, créez…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <div className="chat-foot">
          <button className="engine-chip" title="Changer de moteur (Réglages ▸ Agents)" onClick={() => nav.go({ page: 'settings', id: 'agents' })}>{engineLabel(engine)}</button>
          <span className="grow" />
          {voiceSupported() && (
            <button className={`icon-btn mic-btn ${voice !== 'off' && voice !== 'setup' ? 'live' : ''}`} title={voice === 'off' ? 'Parler à Lumi' : 'Arrêter'} onClick={startVoice} disabled={busy && voice === 'off'} style={{ '--lvl': level }}>
              <Icon name={voice !== 'off' && voice !== 'setup' ? 'stop' : 'mic'} size={15} />
            </button>
          )}
          <button className="icon-btn accent-btn" disabled={busy || !text.trim()} onClick={() => send()}><Icon name="send" size={14} /></button>
        </div>
      </div>
      )}
    </div>
  );
}

export default function RightRail() {
  const ui = useUI();
  return (
    <aside className="rail card">
      {ui.openId ? <ItemDetail id={ui.openId} key={ui.openId} /> : ui.rail === 'assistant' ? <Assistant /> : <Inbox />}
    </aside>
  );
}
