import React, { useState } from 'react';
import { useStore, notesOf, addItem } from '../store.js';
import { Icon, Segmented, Empty, ItemRow, FolderChip, TagChips, useMenu, itemMenu, dragProps } from '../ui.jsx';
import { nav } from '../nav.js';
import { relDay } from '../dates.js';

const plain = (b) => (b || []).map((x) => (x.html || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ')).join(' ').slice(0, 160);

export function NoteCard({ n }) {
  const [openMenu, menuNode] = useMenu();
  return (
    <div className="note-card" onClick={() => nav.go({ page: 'note', id: n.id })} onContextMenu={(e) => openMenu(e, itemMenu(n), { point: true })} {...dragProps(n)}>
      <div className="nc-cover" style={{ background: n.cover || 'var(--surface-2)' }}>{n.icon && <span className="nc-icon">{n.icon}</span>}</div>
      <div className="nc-body">
        <div className="nc-title">{n.favorite && '★ '}{n.title || 'Sans titre'}</div>
        <div className="nc-excerpt">{plain(n.blocks) || <span className="muted">Note vide</span>}</div>
        <div className="nc-meta"><span>{relDay(n.updatedAt.slice(0, 10))}</span><FolderChip id={n.folderId} /><TagChips ids={n.tags} max={2} /></div>
      </div>
      {menuNode}
    </div>
  );
}

export function newNote(extra = {}) {
  const n = addItem('note', { title: '', ...extra });
  nav.go({ page: 'note', id: n.id, fresh: true });
  return n;
}

export default function NotesPage() {
  const [layout, setLayout] = useState('grid');
  const [sort, setSort] = useState('updated');
  const notes = useStore((s) => notesOf(s)).slice().sort((a, b) => (sort === 'title' ? (a.title || '').localeCompare(b.title || '') : sort === 'created' ? b.createdAt.localeCompare(a.createdAt) : b.updatedAt.localeCompare(a.updatedAt)));
  const pinned = notes.filter((n) => n.favorite);
  return (
    <div className="page wide-ish">
      <div className="page-head">
        <div><h1>Notes</h1><div className="page-sub">{notes.length} note{notes.length > 1 ? 's' : ''}</div></div>
        <span className="grow" />
        <select className="select sm" value={sort} onChange={(e) => setSort(e.target.value)}><option value="updated">Modifiées récemment</option><option value="created">Créées récemment</option><option value="title">Titre (A→Z)</option></select>
        <Segmented value={layout} onChange={setLayout} options={[{ value: 'grid', icon: 'board', title: 'Cartes' }, { value: 'list', icon: 'list', title: 'Liste' }]} />
        <button className="btn accent sm" onClick={() => newNote()}><Icon name="plus" size={13} /> Nouvelle note</button>
      </div>
      {!notes.length && <Empty icon="note" title="Un endroit pour chaque idée" text="Créez votre première note : listes, titres, cases à cocher, images, liens vers vos tâches…"><button className="btn accent" onClick={() => newNote()}>Nouvelle note</button></Empty>}
      {layout === 'grid' ? (
        <>
          {pinned.length > 0 && <><div className="sub-head">Favoris</div><div className="note-grid">{pinned.map((n) => <NoteCard key={n.id} n={n} />)}</div><div className="sub-head">Toutes les notes</div></>}
          <div className="note-grid">{notes.map((n) => <NoteCard key={n.id} n={n} />)}</div>
        </>
      ) : notes.map((n) => <ItemRow key={n.id} item={n} />)}
    </div>
  );
}
