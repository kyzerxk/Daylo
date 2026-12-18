import React, { useEffect, useRef, useState } from 'react';
import { useStore, updateItem, COVERS, trashItem, getState, alive } from '../store.js';
import { Icon, Popover, useMenu, itemMenu, DatePicker, toast } from '../ui.jsx';
import { FolderTagBadges } from '../components/ItemDetail.jsx';
import Editor from '../components/Editor.jsx';
import { nav } from '../nav.js';
import { relDay, parseYmd, fmt } from '../dates.js';
import { noteToMarkdown } from '../actions.js';

const EMOJIS = '📄📝📌📍💡🚀🎯📚🎨🎵🏠✈️🏖️🍳🧠💼📈🛒🎁❤️⭐🔥🌱🌙☀️🧘🏃‍♂️💪🍎📅✅🗂️🔒🧾💰🐶🎮🎬📷🔬⚙️🧩'.match(/\p{Extended_Pictographic}(\u200d\p{Extended_Pictographic}|\ufe0f)*/gu);
const desk = typeof window !== 'undefined' ? window.daylo : null;

export default function NotePage({ id }) {
  const note = useStore((s) => s.items[id]);
  const backlinks = useStore((s) => alive(s).filter((i) => i.id !== id && (i.blocks || []).some((b) => (b.html || '').includes(`data-id="${id}"`) || b.itemId === id)));
  const [iconPick, setIconPick] = useState(null);
  const [dp, setDp] = useState(null);
  const [openMenu, menuNode] = useMenu();
  const titleRef = useRef(null);
  useEffect(() => { if (note && !note.title && titleRef.current) titleRef.current.focus(); }, []); // eslint-disable-line
  useEffect(() => { if (titleRef.current) { titleRef.current.style.height = 'auto'; titleRef.current.style.height = titleRef.current.scrollHeight + 'px'; } }, [note?.title]);
  if (!note) return <div className="page"><div className="muted pad">Note introuvable.</div></div>;

  const exportMd = async () => {
    const md = noteToMarkdown(note);
    if (desk?.exportData) { const r = await desk.exportData(md, `${(note.title || 'note').replace(/[\\/:*?"<>|]/g, '')}.md`); if (r) toast('Note exportée'); }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = `${note.title || 'note'}.md`; a.click(); }
  };
  const more = [
    { icon: 'star', label: note.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris', onClick: () => updateItem(id, { favorite: !note.favorite }) },
    { icon: 'image', label: note.cover ? 'Changer la couverture' : 'Ajouter une couverture', onClick: () => updateItem(id, { cover: COVERS[(COVERS.indexOf(note.cover) + 1) % COVERS.length] }) },
    note.cover && { icon: 'x', label: 'Retirer la couverture', onClick: () => updateItem(id, { cover: null }) },
    { icon: 'calendar', label: note.date ? 'Changer la date du jour' : "Épingler à un jour (page Aujourd'hui)", onClick: () => setDp(document.querySelector('.note-more')) },
    '-',
    { icon: 'download', label: 'Exporter en Markdown', onClick: exportMd },
    { icon: 'copy', label: 'Copier en Markdown', onClick: () => { navigator.clipboard.writeText(noteToMarkdown(note)); toast('Copié'); } },
    { icon: 'note', label: 'Imprimer / PDF', hint: 'Ctrl+P', onClick: () => window.print() },
    '-',
    ...itemMenu(note).filter((x) => x !== '-' && x && (x.label?.startsWith('Dupliquer') || x.label?.startsWith('Convertir'))),
    { icon: 'trash', label: 'Mettre à la corbeille', danger: true, onClick: () => { trashItem(id); nav.backward(); toast('Note mise à la corbeille'); } },
  ];
  return (
    <div className="note-page">
      {note.cover && <div className="note-cover" style={{ background: note.cover }} onClick={() => updateItem(id, { cover: COVERS[(COVERS.indexOf(note.cover) + 1) % COVERS.length] })} title="Cliquer pour changer" />}
      <div className={`note-inner ${note.cover ? 'with-cover' : ''}`}>
        <div className="note-tools">
          {!note.icon && <button className="btn ghost sm" onClick={(e) => setIconPick(e.currentTarget)}>☺ Icône</button>}
          {!note.cover && <button className="btn ghost sm" onClick={() => updateItem(id, { cover: COVERS[Math.floor(Math.random() * COVERS.length)] })}><Icon name="image" size={13} /> Couverture</button>}
          <span className="grow" />
          <button className="icon-btn note-more" onClick={(e) => openMenu(e, more, { align: 'right' })}><Icon name="more" /></button>
        </div>
        {note.icon && <button className="note-icon" onClick={(e) => setIconPick(e.currentTarget)}>{note.icon}</button>}
        <textarea ref={titleRef} rows={1} className="note-title" placeholder="Sans titre" value={note.title} onChange={(e) => updateItem(id, { title: e.target.value.replace(/\n/g, '') }, false)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); const first = document.querySelector('.note-page .blk-text'); first?.focus(); } }} />
        <div className="badges note-badges">
          <span className="badge static"><Icon name="calendar" size={12} />Créée {fmt.dayMonth(new Date(note.createdAt))}</span>
          <span className="badge static"><Icon name="clock" size={12} />Modifiée {relDay(note.updatedAt.slice(0, 10)).toLowerCase()}</span>
          {note.date && <button className="badge accent" onClick={(e) => setDp(e.currentTarget)}><Icon name="today" size={12} />{relDay(note.date)}</button>}
          <FolderTagBadges item={note} />
        </div>
        <Editor item={note} key={note.id} />
        {backlinks.length > 0 && (
          <div className="backlinks">
            <div className="sub-head">Mentionnée dans</div>
            {backlinks.map((b) => <button key={b.id} className="backlink" onClick={() => (b.kind === 'note' ? nav.go({ page: 'note', id: b.id }) : nav.open(b.id))}>{b.icon || '↩'} {b.title}</button>)}
          </div>
        )}
      </div>
      {iconPick && (
        <Popover anchor={iconPick} onClose={() => setIconPick(null)} width={290} className="emoji-pop">
          <div className="emoji-grid">{EMOJIS.map((e) => <button key={e} onClick={() => { updateItem(id, { icon: e }); setIconPick(null); }}>{e}</button>)}</div>
          {note.icon && <button className="btn ghost sm full" onClick={() => { updateItem(id, { icon: null }); setIconPick(null); }}>Retirer l'icône</button>}
        </Popover>
      )}
      {dp && <DatePicker anchor={dp} value={note.date} allowTime={false} allowPlan={false} onChange={(v) => updateItem(id, { date: v.due })} onClose={() => setDp(null)} />}
      {menuNode}
    </div>
  );
}
