// Éditeur par blocs : menu « / », raccourcis Markdown, mentions « @ », barre de mise en forme, lignes magiques « = »
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore, updateItem, uid, getState, alive, addItem } from '../store.js';
import { Icon, Popover, ItemRow, useMenu } from '../ui.jsx';
import { nav } from '../nav.js';
import { createFromText } from '../actions.js';

const SLASH = [
  { type: 'p', label: 'Texte', icon: '¶', keys: 'texte paragraphe text' },
  { type: 'h1', label: 'Titre 1', icon: 'H1', keys: 'titre heading h1' },
  { type: 'h2', label: 'Titre 2', icon: 'H2', keys: 'titre heading h2 sous' },
  { type: 'h3', label: 'Titre 3', icon: 'H3', keys: 'titre heading h3' },
  { type: 'todo', label: 'Case à cocher', icon: '☑', keys: 'todo case cocher checkbox' },
  { type: 'ul', label: 'Liste à puces', icon: '•', keys: 'liste puces bullet' },
  { type: 'ol', label: 'Liste numérotée', icon: '1.', keys: 'liste numérotée numbered' },
  { type: 'quote', label: 'Citation', icon: '❝', keys: 'citation quote' },
  { type: 'callout', label: 'Encadré', icon: '💡', keys: 'encadré callout info' },
  { type: 'code', label: 'Code', icon: '</>', keys: 'code' },
  { type: 'divider', label: 'Séparateur', icon: '—', keys: 'séparateur divider ligne' },
  { type: 'table', label: 'Tableau', icon: '▦', keys: 'tableau table' },
  { type: 'image', label: 'Image', icon: '🖼', keys: 'image photo' },
  { type: 'bookmark', label: 'Lien', icon: '🔗', keys: 'lien link url bookmark' },
  { type: 'new-task', label: 'Tâche', icon: '✓', keys: 'tâche task' },
  { type: 'new-event', label: 'Événement', icon: '📅', keys: 'événement event' },
  { type: 'new-note', label: 'Sous-note', icon: '📄', keys: 'note page sous-note' },
  { type: 'view-today', label: "Vue : tâches d'aujourd'hui", icon: '◎', keys: 'vue view aujourd' },
];

const textOf = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; return d.textContent || ''; };

function caretOffset(el) {
  const sel = window.getSelection(); if (!sel.rangeCount) return 0;
  const r = sel.getRangeAt(0); const pre = r.cloneRange(); pre.selectNodeContents(el); pre.setEnd(r.endContainer, r.endOffset);
  return pre.toString().length;
}
function setCaret(el, offset) {
  el.focus();
  const sel = window.getSelection(); const range = document.createRange();
  let n = 0; let done = false;
  const walk = (node) => {
    if (done) return;
    if (node.nodeType === 3) { const len = node.textContent.length; if (n + len >= offset) { range.setStart(node, offset - n); done = true; return; } n += len; }
    else node.childNodes.forEach(walk);
  };
  walk(el);
  if (!done) { range.selectNodeContents(el); range.collapse(false); } else range.collapse(true);
  sel.removeAllRanges(); sel.addRange(range);
}

// Lignes magiques : « 12 * 3 + 4 = » → 40 ; « 20% de 150 = » → 30
function magic(text) {
  const m = text.match(/^(.*?)([-+*/×x÷().,%\d\s^]+(?:de|of)?[-+*/×x÷().,%\d\s^]*)=\s*$/);
  if (!m) return null;
  let expr = m[2].trim();
  if (!/\d/.test(expr)) return null;
  expr = expr.replace(/(\d+(?:[.,]\d+)?)\s*%\s*(?:de|of)\s*(\d+(?:[.,]\d+)?)/g, '($1/100*$2)').replace(/×|x/g, '*').replace(/÷/g, '/').replace(/,/g, '.').replace(/\^/g, '**').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
  if (!/^[\d\s+\-*/().]+$/.test(expr)) return null;
  try {
    // eslint-disable-next-line no-new-func
    const v = Function(`"use strict";return (${expr})`)();
    if (typeof v !== 'number' || !isFinite(v)) return null;
    return Number.isInteger(v) ? v.toLocaleString('fr-FR') : v.toLocaleString('fr-FR', { maximumFractionDigits: 4 });
  } catch { return null; }
}

export default function Editor({ item, compact = false, placeholder = "Écrivez, ou tapez « / » pour insérer un bloc…" }) {
  const blocks = item.blocks?.length ? item.blocks : null;
  const [focusReq, setFocusReq] = useState(null); // { id, offset }
  const [slash, setSlash] = useState(null); // { id, anchor, q, idx }
  const [mention, setMention] = useState(null); // { id, anchor, q, idx }
  const [fmtBar, setFmtBar] = useState(null);
  const refs = useRef({});
  const wrap = useRef(null);
  const saveT = useRef(null);
  const pending = useRef(null);

  const list = blocks || [{ id: 'first', type: 'p', html: '' }];

  const commit = (next, undoable = true) => { pending.current = null; updateItem(item.id, { blocks: next }, undoable); };
  const current = () => getState().items[item.id]?.blocks?.length ? getState().items[item.id].blocks : [{ id: uid(), type: 'p', html: '' }];
  const flush = () => { if (pending.current) { clearTimeout(saveT.current); commit(pending.current, false); } };
  useEffect(() => () => flush(), []); // eslint-disable-line

  const updateBlock = (id, patch, immediate = false) => {
    const base = pending.current || current();
    let next = base.map((b) => (b.id === id || (id === 'first' && b === base[0]) ? { ...b, ...patch } : b));
    if (!base.length) next = [{ id: uid(), type: 'p', html: '', ...patch }];
    pending.current = next;
    clearTimeout(saveT.current);
    if (immediate) commit(next); else saveT.current = setTimeout(() => commit(next, false), 400);
  };

  const insertAfter = (id, block, focus = true) => {
    flush();
    const base = current();
    const i = base.findIndex((b) => b.id === id);
    const next = [...base]; next.splice(i < 0 ? base.length : i + 1, 0, block);
    commit(next);
    if (focus) setFocusReq({ id: block.id, offset: 0 });
  };
  const removeBlock = (id, focusPrev = true) => {
    flush();
    const base = current(); const i = base.findIndex((b) => b.id === id);
    if (base.length <= 1) { commit([{ ...base[0], type: 'p', html: '' }]); return; }
    const prev = base[i - 1] || base[i + 1];
    commit(base.filter((b) => b.id !== id));
    if (focusPrev && prev) setFocusReq({ id: prev.id, offset: 1e9 });
  };
  const moveBlock = (id, toIndex) => {
    flush();
    const base = current(); const i = base.findIndex((b) => b.id === id); if (i < 0) return;
    const next = [...base]; const [b] = next.splice(i, 1); next.splice(toIndex > i ? toIndex - 1 : toIndex, 0, b);
    commit(next);
  };

  useLayoutEffect(() => {
    if (!focusReq) return;
    const el = refs.current[focusReq.id];
    if (el) { setCaret(el, focusReq.offset); setFocusReq(null); }
  });

  // Barre de mise en forme
  useEffect(() => {
    const onSel = () => {
      const sel = window.getSelection();
      if (!sel.rangeCount || sel.isCollapsed || !wrap.current?.contains(sel.anchorNode)) { setFmtBar(null); return; }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      if (r.width < 2) { setFmtBar(null); return; }
      setFmtBar({ top: r.top - 44, left: r.left + r.width / 2 });
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  const applySlash = (opt, blockId) => {
    const el = refs.current[blockId];
    // Retirer « /requête »
    if (el) {
      const t = el.innerHTML;
      const i = t.lastIndexOf('/');
      el.innerHTML = i >= 0 ? t.slice(0, i) : t;
    }
    const html = el ? el.innerHTML : '';
    setSlash(null);
    const nb = (type, extra = {}) => ({ id: uid(), type, html: '', ...extra });
    const empty = !textOf(html).trim();
    const replaceOrInsert = (block) => {
      if (empty) { flush(); const base = current(); commit(base.map((b) => (b.id === blockId ? { ...block, id: blockId } : b))); setFocusReq({ id: blockId, offset: 0 }); }
      else { updateBlock(blockId, { html }, true); insertAfter(blockId, block); }
    };
    switch (opt.type) {
      case 'divider': replaceOrInsert(nb('divider')); insertAfter(blockId, nb('p')); break;
      case 'table': replaceOrInsert(nb('table', { rows: [['', '', ''], ['', '', ''], ['', '', '']] })); break;
      case 'image': {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = () => { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => replaceOrInsert(nb('image', { src: r.result })); r.readAsDataURL(f); };
        inp.click(); break;
      }
      case 'bookmark': { const url = window.prompt('Adresse du lien (https://…)'); if (url) replaceOrInsert(nb('bookmark', { url })); break; }
      case 'new-task': case 'new-event': case 'new-note': {
        const kind = opt.type.slice(4);
        const title = window.prompt(kind === 'task' ? 'Nouvelle tâche (ex. « demain 10h appeler Paul »)' : kind === 'event' ? 'Nouvel événement (ex. « vendredi 14h-15h dentiste »)' : 'Titre de la sous-note');
        if (!title) break;
        const it = kind === 'note' ? addItem('note', { title, folderId: item.folderId, parentNote: item.id }) : createFromText(title, { folderId: item.folderId, tags: item.tags }, kind);
        replaceOrInsert(nb('item', { itemId: it.id }));
        break;
      }
      case 'view-today': replaceOrInsert(nb('view', { view: 'today' })); break;
      default: {
        const t = opt.type;
        flush(); const base = current();
        commit(base.map((b) => (b.id === blockId ? { ...b, type: t, html, checked: t === 'todo' ? false : b.checked } : b)));
        setFocusReq({ id: blockId, offset: 1e9 });
      }
    }
  };

  const onInput = (b, el) => {
    let html = el.innerHTML;
    const text = el.textContent;
    // Raccourcis Markdown
    const md = [[/^#\s/, 'h1'], [/^##\s/, 'h2'], [/^###\s/, 'h3'], [/^[-*]\s/, 'ul'], [/^1[.)]\s/, 'ol'], [/^\[\s?\]\s/, 'todo'], [/^\[x\]\s/i, 'todo'], [/^>\s/, 'quote'], [/^```/, 'code'], [/^!\s/, 'callout']];
    if (b.type === 'p' || (b.type !== 'code' && /^#{1,3}\s/.test(text))) {
      for (const [re, type] of md.slice().reverse()) {
        if (re.test(text)) {
          if (text.startsWith('---')) break;
          const stripped = text.replace(re, '');
          el.textContent = stripped;
          flush(); const base = current();
          commit(base.map((x) => (x.id === b.id ? { ...x, type, html: stripped, checked: /\[x\]/i.test(text) } : x)));
          setFocusReq({ id: b.id, offset: stripped.length });
          return;
        }
      }
    }
    if (b.type === 'p' && text === '---') { el.textContent = ''; flush(); const base = current(); commit(base.map((x) => (x.id === b.id ? { ...x, type: 'divider', html: '' } : x))); insertAfter(b.id, { id: uid(), type: 'p', html: '' }); return; }
    // Menu « / »
    const off = caretOffset(el);
    const before = text.slice(0, off);
    const sm = before.match(/(?:^|\s)\/([\p{L}\d -]{0,20})$/u);
    if (sm && b.type !== 'code') {
      const r = window.getSelection().getRangeAt(0).getBoundingClientRect();
      setSlash({ id: b.id, anchor: { left: r.left, right: r.left, top: r.top, bottom: r.bottom + 2, getBoundingClientRect() { return this; } }, q: sm[1].toLowerCase(), idx: 0 });
    } else if (slash) setSlash(null);
    const mm = before.match(/(?:^|\s)@([\p{L}\d ]{0,24})$/u);
    if (mm && b.type !== 'code') {
      const r = window.getSelection().getRangeAt(0).getBoundingClientRect();
      setMention({ id: b.id, anchor: { left: r.left, right: r.left, top: r.top, bottom: r.bottom + 2, getBoundingClientRect() { return this; } }, q: mm[1].toLowerCase(), idx: 0 });
    } else if (mention) setMention(null);
    updateBlock(b.id, { html });
  };

  const slashOpts = useMemo(() => (slash ? SLASH.filter((o) => !slash.q || o.label.toLowerCase().includes(slash.q) || o.keys.includes(slash.q)) : []), [slash]);
  const allItems = useStore((s) => alive(s));
  const mentionOpts = useMemo(() => (mention ? allItems.filter((i) => i.id !== item.id && i.title && i.title.toLowerCase().includes(mention.q)).slice(0, 8) : []), [mention, allItems, item.id]);

  const insertMention = (target) => {
    const el = refs.current[mention.id]; if (!el) return;
    const off = caretOffset(el);
    const text = el.textContent;
    const at = text.slice(0, off).lastIndexOf('@');
    setCaret(el, at);
    const sel = window.getSelection(); const r = sel.getRangeAt(0);
    // sélectionner « @requête »
    const endR = document.createRange(); let n = 0; let found = false;
    const walk = (node) => { if (found) return; if (node.nodeType === 3) { const len = node.textContent.length; if (n + len >= off) { endR.setStart(node, off - n); found = true; return; } n += len; } else node.childNodes.forEach(walk); };
    walk(el);
    if (found) r.setEnd(endR.startContainer, endR.startOffset);
    r.deleteContents();
    const a = document.createElement('a'); a.className = `mention k-${target.kind}`; a.dataset.id = target.id; a.contentEditable = 'false'; a.textContent = `@${target.title}`;
    r.insertNode(a);
    const space = document.createTextNode('\u00a0'); a.after(space);
    const nr = document.createRange(); nr.setStartAfter(space); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr);
    setMention(null);
    updateBlock(mention.id, { html: el.innerHTML });
  };

  const onKeyDown = (e, b, i) => {
    const el = e.currentTarget;
    const popup = slash ? { opts: slashOpts, st: slash, set: setSlash, pick: (o) => applySlash(o, slash.id) } : mention ? { opts: mentionOpts, st: mention, set: setMention, pick: insertMention } : null;
    if (popup && popup.opts.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); popup.set({ ...popup.st, idx: (popup.st.idx + 1) % popup.opts.length }); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); popup.set({ ...popup.st, idx: (popup.st.idx - 1 + popup.opts.length) % popup.opts.length }); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); popup.pick(popup.opts[popup.st.idx]); return; }
    }
    if (e.key === 'Escape' && (slash || mention)) { setSlash(null); setMention(null); return; }
    if (e.key === 'Enter' && !e.shiftKey && b.type !== 'code') {
      e.preventDefault();
      const listy = ['ul', 'ol', 'todo'].includes(b.type);
      if (listy && !el.textContent.trim()) { el.innerHTML = ''; flush(); commit(current().map((x) => (x.id === b.id ? { ...x, type: 'p', html: '' } : x))); setFocusReq({ id: b.id, offset: 0 }); return; }
      const sel = window.getSelection(); const range = sel.getRangeAt(0);
      const tail = range.cloneRange(); tail.selectNodeContents(el); tail.setStart(range.endContainer, range.endOffset);
      const frag = tail.extractContents(); const tmp = document.createElement('div'); tmp.appendChild(frag);
      const afterHtml = tmp.textContent ? tmp.innerHTML : '';
      updateBlock(b.id, { html: el.innerHTML });
      const nextType = listy ? b.type : (b.type === 'quote' || b.type === 'callout' ? 'p' : 'p');
      insertAfter(b.id, { id: uid(), type: nextType, html: afterHtml, checked: false });
      return;
    }
    if (e.key === 'Backspace') {
      const sel = window.getSelection();
      if (sel.isCollapsed && caretOffset(el) === 0) {
        e.preventDefault();
        if (b.type !== 'p') { flush(); commit(current().map((x) => (x.id === b.id ? { ...x, type: 'p' } : x))); setFocusReq({ id: b.id, offset: 0 }); return; }
        const base = current(); const prev = base[i - 1];
        if (!prev) return;
        if (['divider', 'image', 'bookmark', 'item', 'view', 'table'].includes(prev.type)) { if (!el.textContent) removeBlock(b.id, false); flush(); commit(current().filter((x) => x.id !== prev.id)); setFocusReq({ id: b.id, offset: 0 }); return; }
        const prevLen = textOf(prev.html).length;
        flush();
        commit(current().filter((x) => x.id !== b.id).map((x) => (x.id === prev.id ? { ...x, html: (x.html || '') + el.innerHTML } : x)));
        setFocusReq({ id: prev.id, offset: prevLen });
        return;
      }
    }
    if (e.key === 'ArrowUp' && caretOffset(el) === 0 && i > 0) { e.preventDefault(); const prev = list[i - 1]; if (refs.current[prev.id]) setCaret(refs.current[prev.id], 1e9); return; }
    if (e.key === 'ArrowDown' && caretOffset(el) >= el.textContent.length && i < list.length - 1) { e.preventDefault(); const nx = list[i + 1]; if (refs.current[nx.id]) setCaret(refs.current[nx.id], 0); return; }
    if (e.key === 'Tab' && b.type === 'code') { e.preventDefault(); document.execCommand('insertText', false, '  '); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && b.type === 'todo') { e.preventDefault(); updateBlock(b.id, { checked: !b.checked }, true); }
  };

  const onPaste = (e, b) => {
    const text = e.clipboardData.getData('text/plain');
    const files = [...(e.clipboardData.files || [])];
    if (files.length && files[0].type.startsWith('image/')) {
      e.preventDefault();
      const r = new FileReader(); r.onload = () => insertAfter(b.id, { id: uid(), type: 'image', src: r.result }); r.readAsDataURL(files[0]); return;
    }
    if (/^https?:\/\/\S+$/.test(text.trim()) && !e.currentTarget.textContent.trim()) {
      e.preventDefault(); flush(); commit(current().map((x) => (x.id === b.id ? { ...x, type: 'bookmark', url: text.trim() } : x))); insertAfter(b.id, { id: uid(), type: 'p', html: '' }); return;
    }
    e.preventDefault();
    const lines = text.split(/\r?\n/);
    if (lines.length <= 1) { document.execCommand('insertText', false, text); return; }
    document.execCommand('insertText', false, lines[0]);
    updateBlock(b.id, { html: e.currentTarget.innerHTML }, true);
    let last = b.id;
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const newBlocks = lines.slice(1).map((l) => {
      let type = 'p'; let t = l;
      if (/^#{1,3}\s/.test(l)) { type = 'h' + l.match(/^#+/)[0].length; t = l.replace(/^#+\s/, ''); }
      else if (/^[-*]\s\[[ x]\]\s/i.test(l)) { type = 'todo'; t = l.replace(/^[-*]\s\[[ x]\]\s/i, ''); }
      else if (/^[-*•]\s/.test(l)) { type = 'ul'; t = l.replace(/^[-*•]\s/, ''); }
      else if (/^\d+[.)]\s/.test(l)) { type = 'ol'; t = l.replace(/^\d+[.)]\s/, ''); }
      else if (/^>\s/.test(l)) { type = 'quote'; t = l.slice(2); }
      return { id: uid(), type, html: esc(t), checked: /\[x\]/i.test(l) };
    });
    flush(); const base = current(); const idx = base.findIndex((x) => x.id === last);
    const next = [...base]; next.splice(idx + 1, 0, ...newBlocks); commit(next);
    setFocusReq({ id: newBlocks[newBlocks.length - 1].id, offset: 1e9 });
  };

  const onClickContent = (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    if (a.classList.contains('mention')) { e.preventDefault(); const it = getState().items[a.dataset.id]; if (it) it.kind === 'note' ? nav.go({ page: 'note', id: it.id }) : nav.open(it.id); }
    else if (a.href && (e.ctrlKey || e.metaKey)) { e.preventDefault(); window.open(a.href, '_blank'); }
  };

  // Glisser-déposer des blocs
  const [dragId, setDragId] = useState(null);
  const [dropIdx, setDropIdx] = useState(null);
  const [openMenu, menuNode] = useMenu();
  const blockMenu = (b, i) => [
    { header: 'Transformer en' },
    ...SLASH.filter((o) => ['p', 'h1', 'h2', 'h3', 'todo', 'ul', 'ol', 'quote', 'callout', 'code'].includes(o.type)).map((o) => ({ icon: o.icon, label: o.label, active: b.type === o.type, onClick: () => { flush(); commit(current().map((x) => (x.id === b.id ? { ...x, type: o.type } : x))); } })),
    '-',
    { icon: 'copy', label: 'Dupliquer', onClick: () => insertAfter(b.id, { ...b, id: uid() }, false) },
    { icon: 'up', label: 'Monter', disabled: i === 0, onClick: () => moveBlock(b.id, i - 1) },
    { icon: 'down', label: 'Descendre', disabled: i === list.length - 1, onClick: () => moveBlock(b.id, i + 2) },
    { icon: 'trash', label: 'Supprimer', danger: true, onClick: () => removeBlock(b.id, false) },
  ];

  let olN = 0;
  return (
    <div className={`editor ${compact ? 'compact' : ''}`} ref={wrap} onClick={onClickContent}>
      {list.map((b, i) => {
        olN = b.type === 'ol' ? olN + 1 : 0;
        return (
          <div key={b.id} className={`blk-wrap ${dropIdx === i ? 'drop-before' : ''} ${dragId === b.id ? 'dragging-blk' : ''}`}
            onDragOver={(e) => { if (dragId) { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setDropIdx(e.clientY < r.top + r.height / 2 ? i : i + 1); } }}
            onDrop={(e) => { if (dragId) { e.preventDefault(); moveBlock(dragId, dropIdx ?? i); setDragId(null); setDropIdx(null); } }}>
            {!compact && (
              <div className="blk-handle">
                <button className="blk-btn" title="Ajouter un bloc" onClick={() => insertAfter(b.id, { id: uid(), type: 'p', html: '' })}><Icon name="plus" size={13} /></button>
                <button className="blk-btn" draggable title="Glisser pour déplacer · clic pour le menu"
                  onDragStart={(e) => { setDragId(b.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.id); }}
                  onDragEnd={() => { setDragId(null); setDropIdx(null); }}
                  onClick={(e) => openMenu(e, blockMenu(b, i))}><Icon name="grip" size={13} /></button>
              </div>
            )}
            <Block b={b} i={i} olN={olN} list={list} refs={refs} placeholder={i === 0 && list.length === 1 ? placeholder : ''}
              onInput={onInput} onKeyDown={onKeyDown} onPaste={onPaste} updateBlock={updateBlock} removeBlock={removeBlock} commit={commit} current={current} flush={flush} />
          </div>
        );
      })}
      {dropIdx === list.length && <div className="drop-before end" />}
      <div className="editor-tail" onClick={() => { const last = list[list.length - 1]; if (last && (last.type !== 'p' || textOf(last.html))) insertAfter(last.id, { id: uid(), type: 'p', html: '' }); else if (last) setFocusReq({ id: last.id, offset: 1e9 }); }} />
      {slash && slashOpts.length > 0 && (
        <Popover anchor={slash.anchor} onClose={() => setSlash(null)} width={250} className="menu slash">
          <div className="menu-head">Blocs</div>
          {slashOpts.map((o, k) => (
            <button key={o.type} className={`menu-item ${k === slash.idx ? 'active' : ''}`} onMouseDown={(e) => { e.preventDefault(); applySlash(o, slash.id); }}>
              <span className="slash-ic">{o.icon}</span><span className="grow">{o.label}</span>
            </button>
          ))}
        </Popover>
      )}
      {mention && mentionOpts.length > 0 && (
        <Popover anchor={mention.anchor} onClose={() => setMention(null)} width={280} className="menu slash">
          <div className="menu-head">Mentionner</div>
          {mentionOpts.map((o, k) => (
            <button key={o.id} className={`menu-item ${k === mention.idx ? 'active' : ''}`} onMouseDown={(e) => { e.preventDefault(); insertMention(o); }}>
              <span className="slash-ic">{o.kind === 'task' ? '✓' : o.kind === 'event' ? '📅' : o.kind === 'habit' ? '🔁' : o.icon || '📄'}</span><span className="grow ellipsis">{o.title}</span>
            </button>
          ))}
        </Popover>
      )}
      {fmtBar && (
        <div className="fmt-bar" style={{ top: fmtBar.top, left: fmtBar.left }} onMouseDown={(e) => e.preventDefault()}>
          <button onClick={() => document.execCommand('bold')}><b>B</b></button>
          <button onClick={() => document.execCommand('italic')}><i>I</i></button>
          <button onClick={() => document.execCommand('underline')}><u>U</u></button>
          <button onClick={() => document.execCommand('strikeThrough')}><s>S</s></button>
          <button onClick={() => { const s = window.getSelection().toString(); document.execCommand('insertHTML', false, `<code>${s.replace(/</g, '&lt;')}</code>`); }}>{'</>'}</button>
          <button onClick={() => document.execCommand('hiliteColor', false, 'rgba(255,197,61,.45)')}>🖍</button>
          <button onClick={() => { const url = window.prompt('Lien (https://…)'); if (url) document.execCommand('createLink', false, url); }}><Icon name="link" size={13} /></button>
          <button onClick={() => document.execCommand('removeFormat')}>⌫</button>
        </div>
      )}
      {menuNode}
    </div>
  );
}

function Block({ b, i, olN, refs, placeholder, onInput, onKeyDown, onPaste, updateBlock, removeBlock, commit, current, flush }) {
  const ref = useRef(null);
  const [answer, setAnswer] = useState(() => magic(textOf(b.html)));
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    refs.current[b.id] = el;
    if (document.activeElement !== el && el.innerHTML !== (b.html || '')) el.innerHTML = b.html || '';
  });
  useEffect(() => () => { delete refs.current[b.id]; }, [b.id, refs]);

  if (b.type === 'divider') return <div className="blk blk-divider"><hr /></div>;
  if (b.type === 'image') return <div className="blk blk-image"><img src={b.src} alt="" /><button className="blk-x" onClick={() => removeBlock(b.id, false)}><Icon name="x" size={12} /></button></div>;
  if (b.type === 'bookmark') {
    let host = b.url; try { host = new URL(b.url).hostname; } catch {}
    return <a className="blk blk-bookmark" href={b.url} target="_blank" rel="noreferrer"><Icon name="link" size={15} /><div><div className="bm-title">{host}</div><div className="bm-url">{b.url}</div></div></a>;
  }
  if (b.type === 'item') return <ItemBlock id={b.itemId} />;
  if (b.type === 'view') return <ViewBlock />;
  if (b.type === 'table') return <TableBlock b={b} onChange={(rows) => updateBlock(b.id, { rows }, true)} />;

  const Tag = { h1: 'h1', h2: 'h2', h3: 'h3', code: 'pre' }[b.type] || 'div';
  return (
    <div className={`blk blk-${b.type} ${b.checked ? 'checked' : ''}`} data-n={b.type === 'ol' ? `${olN}.` : undefined}>
      {b.type === 'todo' && <button className={`check-box sm ${b.checked ? 'done' : ''}`} onClick={() => updateBlock(b.id, { checked: !b.checked }, true)}>{b.checked && <svg viewBox="0 0 24 24" width="10" height="10"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}</button>}
      {b.type === 'callout' && <span className="callout-ic">💡</span>}
      <Tag ref={ref} className="blk-text" contentEditable suppressContentEditableWarning spellCheck={b.type !== 'code'} data-ph={placeholder}
        onInput={(e) => { onInput(b, e.currentTarget); setAnswer(magic(e.currentTarget.textContent)); }}
        onKeyDown={(e) => onKeyDown(e, b, i)} onPaste={(e) => onPaste(e, b)} />
      {answer != null && b.type !== 'code' && <span className="magic" title="Ligne magique : cliquez pour insérer" onClick={() => { const el = ref.current; el.innerHTML = el.innerHTML.replace(/=\s*(&nbsp;)?\s*$/, '= ') + answer; updateBlock(b.id, { html: el.innerHTML }, true); setAnswer(null); }}>✦ {answer}</span>}
    </div>
  );
}

function ItemBlock({ id }) {
  const it = useStore((s) => s.items[id]);
  if (!it || it.deletedAt) return <div className="blk blk-missing">Élément supprimé</div>;
  return <div className="blk blk-item"><ItemRow item={it} /></div>;
}

function ViewBlock() {
  const T = new Date().toISOString().slice(0, 10);
  const tasks = useStore((s) => alive(s).filter((i) => i.kind === 'task' && !i.parentId && i.due && i.due <= T && !i.done));
  return (
    <div className="blk blk-view">
      <div className="view-head"><Icon name="views" size={13} /> Tâches d'aujourd'hui et en retard <span className="section-count">{tasks.length}</span></div>
      {tasks.length ? tasks.map((t) => <ItemRow key={t.id} item={t} />) : <div className="muted small pad">Rien pour aujourd'hui 🎉</div>}
    </div>
  );
}

function TableBlock({ b, onChange }) {
  const rows = b.rows || [['']];
  const set = (r, c, v) => onChange(rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
  return (
    <div className="blk blk-table">
      <table><tbody>
        {rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}><input value={cell} onChange={(e) => set(r, c, e.target.value)} className={r === 0 ? 'th' : ''} /></td>)}</tr>)}
      </tbody></table>
      <div className="table-actions">
        <button className="btn ghost sm" onClick={() => onChange([...rows, rows[0].map(() => '')])}>+ Ligne</button>
        <button className="btn ghost sm" onClick={() => onChange(rows.map((row) => [...row, '']))}>+ Colonne</button>
        {rows.length > 1 && <button className="btn ghost sm" onClick={() => onChange(rows.slice(0, -1))}>− Ligne</button>}
        {rows[0].length > 1 && <button className="btn ghost sm" onClick={() => onChange(rows.map((row) => row.slice(0, -1)))}>− Colonne</button>}
      </div>
    </div>
  );
}
