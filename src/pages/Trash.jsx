import React from 'react';
import { useStore, restoreItem, purgeItem, emptyTrash } from '../store.js';
import { Icon, Empty } from '../ui.jsx';
import { relDay } from '../dates.js';
import { KIND_LABEL } from '../quickadd.js';

export default function Trash() {
  const items = useStore((s) => Object.values(s.items).filter((i) => i.deletedAt).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)));
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Corbeille</h1><div className="page-sub">{items.length} élément(s)</div></div>
        <span className="grow" />
        {items.length > 0 && <button className="btn ghost sm danger" onClick={() => { if (confirm('Vider définitivement la corbeille ?')) emptyTrash(); }}><Icon name="trash" size={13} /> Vider la corbeille</button>}
      </div>
      {!items.length && <Empty icon="trash" title="La corbeille est vide" text="Les éléments supprimés apparaissent ici et peuvent être restaurés." />}
      {items.map((i) => (
        <div key={i.id} className="row trash-row">
          <span className="chip muted">{KIND_LABEL[i.kind]}</span>
          <div className="row-main"><div className="row-title">{i.icon ? i.icon + ' ' : ''}{i.title || 'Sans titre'}</div><div className="row-meta"><span>Supprimé {relDay(i.deletedAt.slice(0, 10)).toLowerCase()}</span></div></div>
          <button className="btn ghost sm" onClick={() => restoreItem(i.id)}>Restaurer</button>
          <button className="btn ghost sm danger" onClick={() => purgeItem(i.id)}>Supprimer</button>
        </div>
      ))}
    </div>
  );
}
