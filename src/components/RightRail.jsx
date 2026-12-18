import React, { useEffect, useRef, useState } from 'react';
import { useStore, tasksOf, eventsOnDay, getState, setState, uid, undo, isOverdue } from '../store.js';
import { useUI, nav } from '../nav.js';
import { Icon, ItemRow, useMenu, Empty, toast } from '../ui.jsx';
import { todayYmd } from '../dates.js';
import { createFromText, openItem } from '../actions.js';
import { parseQuick, KIND_LABEL } from '../quickadd.js';
import ItemDetail from './ItemDetail.jsx';
import { askClaude, localAnswer } from '../assistant.js';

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

function Md({ text }) {
  // Markdown minimal : **gras**, _italique_, listes
  const html = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1<i>$2</i>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/^[-*]\s/gm, '• ').replace(/\n/g, '<br/>');
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />;
}

const TOOL_LABEL = { list_items: 'Lecture du planning', create_task: 'Tâche créée', create_event: 'Événement créé', create_note: 'Note créée', create_habit: 'Habitude créée', update_item: 'Élément modifié', complete_item: 'Élément terminé', delete_item: 'Mis à la corbeille' };

function trimHistory(arr) {
  if (arr.length <= 40) return arr;
  for (let i = arr.length - 40; i < arr.length; i++) if (arr[i].role === 'user' && typeof arr[i].content === 'string') return arr.slice(i);
  return [];
}

function Assistant() {
  const chat = useStore((s) => s.chats[0]) || null;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const scroller = useRef(null);
  const msgs = chat?.view || [];
  useEffect(() => { desk?.ai?.hasKey().then(setHasKey); }, []);
  useEffect(() => { scroller.current?.scrollTo(0, 1e9); }, [msgs.length, busy]);

  const saveChat = (patch) => setState((s) => {
    const c = s.chats[0] || { id: uid(), view: [], api: [] };
    return { ...s, chats: [{ ...c, ...patch(c) }, ...s.chats.slice(1)] };
  }, false);

  const send = async (q) => {
    q = (q ?? text).trim(); if (!q || busy) return;
    setText('');
    saveChat((c) => ({ view: [...c.view, { role: 'user', text: q }] }));
    setBusy(true);
    try {
      if (desk?.ai && (await desk.ai.hasKey())) {
        const prior = getState().chats[0]?.api || [];
        const history = [...prior, { role: 'user', content: q }];
        const steps = [];
        const out = await askClaude(history, (st) => { steps.push(st); saveChat((c) => ({ view: [...c.view, st.type === 'text' ? { role: 'assistant', text: st.text } : { role: 'tool', name: st.name, input: st.input }] })); });
        saveChat(() => ({ api: trimHistory(out) }));
      } else {
        const a = localAnswer(q);
        saveChat((c) => ({ view: [...c.view, { role: 'assistant', text: a }] }));
      }
    } catch (e) {
      saveChat((c) => ({ view: [...c.view, { role: 'error', text: String(e.message || e) }] }));
    }
    setBusy(false);
  };

  useEffect(() => {
    const h = (e) => send(e.detail);
    window.addEventListener('daylo-ask', h);
    return () => window.removeEventListener('daylo-ask', h);
  });

  const SUGG = ["Qu'est-ce que j'ai au programme aujourd'hui ?", 'Planifie ma semaine', "Qu'est-ce qui est en retard ? Aide-moi à replanifier", 'Crée une note avec une liste de bagages pour un week-end'];
  return (
    <div className="rail-inner">
      <div className="rail-head">
        <span className="rail-title static"><Icon name="sparkle" size={14} /> Lumi</span>
        <span className="grow" />
        <button className="btn ghost sm" onClick={() => setState((s) => ({ ...s, chats: [] }), false)}>Nouvelle discussion</button>
        <button className="icon-btn sm" onClick={() => nav.rail('inbox')} title="Boîte de réception"><Icon name="inbox" size={14} /></button>
      </div>
      <div className="rail-scroll chat" ref={scroller}>
        {!msgs.length && (
          <div className="ask-hero">
            <div className="ask-orb"><Icon name="sparkle" size={26} /></div>
            <div className="ask-title">Demandez à Lumi</div>
            <div className="ask-sub">{hasKey ? 'Votre assistant de planification, connecté à toute votre journée.' : 'Mode hors ligne. Ajoutez une clé API dans les Réglages pour l’IA complète.'}</div>
            <div className="ask-sugg">{SUGG.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => m.role === 'tool' ? (
          <div key={i} className="msg tool"><Icon name="sparkle" size={11} /> {TOOL_LABEL[m.name] || m.name}{m.input?.title ? ` · ${m.input.title}` : ''}{m.name !== 'list_items' && <button className="link-btn" onClick={undo}>Annuler</button>}</div>
        ) : (
          <div key={i} className={`msg ${m.role}`}>{m.role === 'assistant' ? <Md text={m.text} /> : m.text}</div>
        ))}
        {busy && <div className="msg assistant typing"><span /><span /><span /></div>}
      </div>
      <div className="chat-input">
        <textarea rows={2} placeholder="Demandez, planifiez, créez…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <div className="chat-foot"><span className="muted small">{hasKey ? getState().settings.aiModel : 'Hors ligne'}</span><button className="icon-btn accent-btn" disabled={busy || !text.trim()} onClick={() => send()}><Icon name="send" size={14} /></button></div>
      </div>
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
