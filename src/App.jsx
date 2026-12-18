import React, { useEffect } from 'react';
import { useStore, getState, undo, redo, updateItem, setSettings, trashItem, eventsOf, tasksOf, habitsOf } from './store.js';
import { useUI, nav, getUI } from './nav.js';
import { Toasts, toast } from './ui.jsx';
import { todayYmd, parseDT } from './dates.js';
import Sidebar from './components/Sidebar.jsx';
import TopBar from './components/TopBar.jsx';
import RightRail from './components/RightRail.jsx';
import Palette from './components/Palette.jsx';
import Onboarding from './components/Onboarding.jsx';
import Tour from './components/Tour.jsx';
import Today from './pages/Today.jsx';
import Upcoming from './pages/Upcoming.jsx';
import CalendarPage from './pages/Calendar.jsx';
import TasksPage from './pages/Tasks.jsx';
import EventsPage from './pages/Events.jsx';
import NotesPage from './pages/Notes.jsx';
import NotePage from './pages/NotePage.jsx';
import HabitsPage from './pages/Habits.jsx';
import Analytics from './pages/Analytics.jsx';
import { FolderPage, TagPage, FavoritesPage, ViewPage, ViewsPage, FoldersPage, TagsPage } from './pages/Collections.jsx';
import Trash from './pages/Trash.jsx';
import Settings from './pages/Settings.jsx';

const desk = typeof window !== 'undefined' ? window.daylo : null;

function useTheme() {
  const { theme, accent, glass } = useStore((s) => s.settings);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.documentElement.style.setProperty('--accent', accent || '#e5484d');
      desk?.setTheme?.(dark, glass !== false);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme, accent, glass]);
}

function notify(title, body) {
  if (!getState().settings.notifications) return;
  if (desk?.notify) desk.notify(title, body);
  else if ('Notification' in window) {
    if (Notification.permission === 'granted') new Notification(title, { body });
    else if (Notification.permission !== 'denied') Notification.requestPermission();
  }
  toast(`🔔 ${title}`);
}

function useReminders() {
  useEffect(() => {
    const tick = () => {
      const s = getState(); const now = new Date();
      tasksOf(s).forEach((t) => {
        if (t.done || !t.reminder || t.notified) return;
        if (new Date(t.reminder) <= now) { notify(t.title, 'Rappel de tâche'); updateItem(t.id, { notified: true }, false); }
      });
      eventsOf(s).forEach((e) => {
        if (e.notified || e.reminderMin == null || e.allDay) return;
        const st = parseDT(e.start); const at = new Date(st.getTime() - e.reminderMin * 60000);
        if (at <= now && st > new Date(now.getTime() - 3600000)) { notify(e.title, e.reminderMin ? `Dans ${e.reminderMin} min · ${e.start.slice(11, 16)}` : `Maintenant · ${e.start.slice(11, 16)}`); updateItem(e.id, { notified: true }, false); }
      });
      const T = todayYmd(); const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      habitsOf(s).forEach((h) => {
        if (!h.reminder || !h.time || h.completions?.[T] || h.lastNotified === T) return;
        if (h.time <= hm) { notify(h.title, 'Habitude du jour'); updateItem(h.id, { lastNotified: T }, false); }
      });
    };
    tick();
    const i = setInterval(tick, 20000);
    return () => clearInterval(i);
  }, []);
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const tag = (e.target.tagName || '').toLowerCase();
      const editing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); nav.palette(true); return; }
      if (mod && e.key.toLowerCase() === 'n' && e.shiftKey) { e.preventDefault(); nav.quick({ kind: 'event', text: '' }); return; }
      if (mod && e.key.toLowerCase() === 'n' && e.altKey) { e.preventDefault(); nav.quick({ kind: 'note', text: '' }); return; }
      if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); nav.quick({ kind: null, text: '' }); return; }
      if (mod && e.key === ',') { e.preventDefault(); nav.go({ page: 'settings' }); return; }
      if (mod && e.key === '\\') { e.preventDefault(); setSettings({ sidebarCollapsed: !getState().settings.sidebarCollapsed }); return; }
      if (mod && e.key === '.') { e.preventDefault(); setSettings({ rightRail: !getState().settings.rightRail }); return; }
      if (mod && e.key.toLowerCase() === 'j') { e.preventDefault(); setSettings({ rightRail: true }); nav.rail(getUI().rail === 'assistant' ? 'inbox' : 'assistant'); return; }
      if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); nav.backward(); return; }
      if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); nav.forward(); return; }
      if (!editing && mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else if (undo()) toast('Annulé'); return; }
      if (!editing && mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (editing) return;
      if (mod && /^[1-7]$/.test(e.key)) { e.preventDefault(); nav.go({ page: ['today', 'upcoming', 'calendar', 'notes', 'tasks', 'events', 'habits'][Number(e.key) - 1] }); return; }
      if (e.key === 'Escape' && getUI().openId) { nav.close(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && getUI().openId) { const id = getUI().openId; trashItem(id); nav.close(); toast('Mis à la corbeille', { label: 'Annuler', onClick: undo }); return; }
      if (e.key === 'n' || e.key === 'q') { e.preventDefault(); nav.quick({ kind: null, text: '' }); }
      if (e.key === '/') { e.preventDefault(); nav.palette(true); }
    };
    window.addEventListener('keydown', onKey);
    const off = desk?.onAction?.((a) => {
      if (a === 'quick-add') nav.quick({ kind: null, text: '' });
      if (a === 'go-today') nav.go({ page: 'today' });
    });
    return () => { window.removeEventListener('keydown', onKey); off && off(); };
  }, []);
}

function Page({ route }) {
  switch (route.page) {
    case 'today': return <Today />;
    case 'upcoming': return <Upcoming />;
    case 'calendar': return <CalendarPage />;
    case 'tasks': return <TasksPage />;
    case 'events': return <EventsPage />;
    case 'notes': return <NotesPage />;
    case 'note': return <NotePage id={route.id} key={route.id} />;
    case 'habits': return <HabitsPage />;
    case 'analytics': return <Analytics />;
    case 'folder': return <FolderPage id={route.id} key={route.id} />;
    case 'folders': return <FoldersPage />;
    case 'tag': return <TagPage id={route.id} key={route.id} />;
    case 'tags': return <TagsPage />;
    case 'favorites': return <FavoritesPage />;
    case 'view': return <ViewPage id={route.id} key={route.id} />;
    case 'views': return <ViewsPage />;
    case 'trash': return <Trash />;
    case 'settings': return <Settings />;
    default: return <Today />;
  }
}

export default function App() {
  useTheme();
  useReminders();
  useShortcuts();
  const ui = useUI();
  const settings = useStore((s) => s.settings);
  const railVisible = settings.rightRail || !!ui.openId;
  return (
    <div className={`app wp-${settings.wallpaper || 'aurora'} ${settings.glass === false ? 'no-glass' : 'glass-ui'} ${settings.sidebarCollapsed ? 'sb-collapsed' : ''} ${railVisible ? 'has-rail' : ''} ${desk ? 'desktop' : 'web'} plat-${desk?.platform || 'web'}`}>
      <TopBar />
      <div className="body">
        {!settings.sidebarCollapsed && <Sidebar />}
        <main className="main card"><Page route={ui.route} /></main>
        {railVisible && <RightRail />}
      </div>
      {(ui.palette || ui.quick) && <Palette />}
      {!settings.onboarded && <Onboarding />}
      {settings.onboarded && !settings.tourDone && <Tour />}
      <Toasts />
    </div>
  );
}
