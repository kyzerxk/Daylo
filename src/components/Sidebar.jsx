import React, { useState } from 'react';
import { useStore, addFolder, addTag, updateItem, trashItem, deleteFolder, deleteTag, updateFolder, updateTag, tasksOf, isOverdue, addView, deleteView, TAG_COLORS } from '../store.js';
import { Icon, Tile, useMenu, dropProps } from '../ui.jsx';
import { nav, useUI } from '../nav.js';
import { todayYmd, ymd, addDays } from '../dates.js';

const MAIN = [
  { page: 'today', label: "Aujourd'hui", icon: 'today', color: '#ff9500' },
  { page: 'upcoming', label: 'À venir', icon: 'upcoming', color: '#ff3b30' },
  { page: 'calendar', label: 'Calendrier', icon: 'calendar', color: '#ff2d55' },
  { page: 'notes', label: 'Notes', icon: 'notes', color: '#ffcc00' },
  { page: 'tasks', label: 'Tâches', icon: 'tasks', color: '#007aff' },
  { page: 'events', label: 'Événements', icon: 'events', color: '#af52de' },
  { page: 'habits', label: 'Habitudes', icon: 'habits', color: '#34c759' },
];

function Group({ title, children, onAdd, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="sb-group">
      <div className="sb-group-head">
        <button className="sb-group-title" onClick={() => setOpen(!open)}>{title} <Icon name="down" size={10} className={open ? '' : 'rot'} /></button>
        {onAdd && <button className="sb-add" onClick={onAdd} title="Ajouter"><Icon name="plus" size={12} /></button>}
      </div>
      {open && children}
    </div>
  );
}

export default function Sidebar() {
  const ui = useUI();
  const r = ui.route;
  const folders = useStore((s) => s.folders);
  const tags = useStore((s) => s.tags);
  const views = useStore((s) => s.views);
  const favs = useStore((s) => Object.values(s.items).filter((i) => i.favorite && !i.deletedAt));
  const recent = useStore((s) => Object.values(s.items).filter((i) => i.kind === 'note' && !i.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4));
  const counts = useStore((s) => {
    const T = todayYmd(); const ts = tasksOf(s).filter((t) => !t.done && !t.parentId);
    return { today: ts.filter((t) => t.due && t.due <= T && !t.plan).length, overdue: ts.filter(isOverdue).length, tasks: ts.length };
  });
  const [openMenu, menuNode] = useMenu();
  const [editing, setEditing] = useState(null);

  const active = (route) => r.page === route.page && (route.id == null || r.id === route.id);
  const item = (route, label, icon, extra = {}) => (
    <button key={label + (route.id || '')} className={`sb-item ${active(route) ? 'active' : ''}`} onClick={() => nav.go(route)} {...extra}>
      {typeof icon === 'string' ? <Icon name={icon} size={16} /> : icon}
      <span className="grow ellipsis">{label}</span>
    </button>
  );

  const dropOnPage = (page) => (id) => {
    if (page === 'today') updateItem(id, { due: todayYmd(), plan: null });
    if (page === 'upcoming') updateItem(id, { due: ymd(addDays(new Date(), 1)), plan: null });
  };

  const rename = (kind, obj) => setEditing({ kind, id: obj.id, name: obj.name });
  const commitRename = () => { if (!editing) return; if (editing.name.trim()) (editing.kind === 'folder' ? updateFolder : updateTag)(editing.id, { name: editing.name.trim() }); setEditing(null); };

  return (
    <nav className="sidebar" data-tour="sidebar">
      <div className="sb-scroll">
        {MAIN.map((m) => (
          <button key={m.page} className={`sb-item ${r.page === m.page ? 'active' : ''}`} onClick={() => nav.go({ page: m.page })} {...(['today', 'upcoming'].includes(m.page) ? dropProps(dropOnPage(m.page)) : {})}>
            <Tile icon={m.icon} color={m.color} />
            <span className="grow">{m.label}</span>
            {m.page === 'today' && counts.today > 0 && <span className={`sb-count ${counts.overdue ? 'red' : ''}`}>{counts.today}</span>}
          </button>
        ))}

        <Group title="Favoris">
          {favs.length === 0 && <div className="sb-empty">Étoilez un élément pour l'épingler ici</div>}
          {favs.map((f) => item(f.kind === 'note' ? { page: 'note', id: f.id } : { page: '_', id: f.id }, f.title || 'Sans titre', <span className="sb-emoji">{f.icon || (f.kind === 'note' ? '📄' : f.kind === 'event' ? '📅' : f.kind === 'habit' ? '🔁' : '⭐')}</span>, f.kind !== 'note' ? { onClick: () => nav.open(f.id) } : {}))}
        </Group>

        <Group title="Récents" defaultOpen>
          {recent.map((n) => item({ page: 'note', id: n.id }, n.title || 'Sans titre', <span className="sb-emoji">{n.icon || '📄'}</span>))}
        </Group>

        <Group title="Dossiers" onAdd={() => { const f = addFolder('Nouveau dossier'); nav.go({ page: 'folder', id: f.id }); setEditing({ kind: 'folder', id: f.id, name: f.name }); }}>
          {folders.map((f) => editing?.id === f.id ? (
            <input key={f.id} className="sb-rename" autoFocus value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} onBlur={commitRename} onKeyDown={(e) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setEditing(null); }} />
          ) : item({ page: 'folder', id: f.id }, f.name, <Icon name="folder" size={15} style={{ color: f.color || undefined }} />, {
            ...dropProps((id) => updateItem(id, { folderId: f.id })),
            onContextMenu: (e) => openMenu(e, [
              { icon: 'note', label: 'Renommer', onClick: () => rename('folder', f) },
              { header: 'Couleur' },
              ...TAG_COLORS.map((c) => ({ icon: <span className="dot" style={{ background: c }} />, label: c === f.color ? 'Actuelle' : ' ', onClick: () => updateFolder(f.id, { color: c }) })).slice(0, 0),
              { icon: 'trash', label: 'Supprimer le dossier', danger: true, onClick: () => { if (confirm(`Supprimer le dossier « ${f.name} » ? Les éléments sont conservés.`)) { deleteFolder(f.id); nav.go({ page: 'today' }); } } },
            ], { point: true }),
          }))}
        </Group>

        <Group title="Tags" onAdd={() => { const name = prompt('Nom du tag'); if (name) addTag(name.replace(/^#/, '')); }}>
          {tags.map((t) => editing?.id === t.id ? (
            <input key={t.id} className="sb-rename" autoFocus value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} onBlur={commitRename} onKeyDown={(e) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setEditing(null); }} />
          ) : item({ page: 'tag', id: t.id }, t.name, <span className="tag-dot" style={{ background: t.color }} />, {
            ...dropProps((id) => updateItem(id, (it) => ({ tags: it.tags.includes(t.id) ? it.tags : [...it.tags, t.id] }))),
            onContextMenu: (e) => openMenu(e, [
              { icon: 'note', label: 'Renommer', onClick: () => rename('tag', t) },
              { header: 'Couleur' },
              ...TAG_COLORS.map((c) => ({ icon: <span className="tag-dot" style={{ background: c }} />, label: c === t.color ? 'Couleur actuelle' : 'Choisir', onClick: () => updateTag(t.id, { color: c }) })),
              '-',
              { icon: 'trash', label: 'Supprimer le tag', danger: true, onClick: () => { if (confirm(`Supprimer le tag « ${t.name} » ?`)) { deleteTag(t.id); nav.go({ page: 'today' }); } } },
            ], { point: true }),
          }))}
        </Group>

        <Group title="Vues" onAdd={() => { const v = addView({ name: 'Nouvelle vue' }); nav.go({ page: 'view', id: v.id }); }} defaultOpen={views.length > 0}>
          {views.map((v) => item({ page: 'view', id: v.id }, v.name, <span className="sb-emoji">{v.icon || '◎'}</span>, { onContextMenu: (e) => openMenu(e, [{ icon: 'trash', label: 'Supprimer la vue', danger: true, onClick: () => { deleteView(v.id); nav.go({ page: 'views' }); } }], { point: true }) }))}
          {item({ page: 'views' }, 'Toutes les vues', 'views')}
        </Group>
      </div>
      <div className="sb-bottom">
        {item({ page: 'analytics' }, 'Statistiques', <Tile icon="analytics" color="#5856d6" />)}
        {item({ page: 'trash' }, 'Corbeille', <Tile icon="trash" color="#8e8e93" />, dropProps((id) => trashItem(id)))}
        {item({ page: 'settings' }, 'Réglages', <Tile icon="settings" color="#8e8e93" />)}
      </div>
      {menuNode}
    </nav>
  );
}
