// Navigation & état d'interface (non persisté)
import { useSyncExternalStore } from 'react';

let ui = {
  route: { page: 'today' },
  back: [],
  fwd: [],
  openId: null,       // item ouvert dans le panneau de droite
  rail: 'inbox',      // inbox | assistant
  palette: false,
  quick: null,        // { kind, text } pour la fenêtre d'ajout rapide
  focusTopbar: 0,
};
const ls = new Set();
const emit = () => ls.forEach((l) => l());
const set = (p) => { ui = { ...ui, ...p }; emit(); };
export const useUI = () => useSyncExternalStore((l) => { ls.add(l); return () => ls.delete(l); }, () => ui);
export const getUI = () => ui;

export const nav = {
  go(route) {
    if (JSON.stringify(route) === JSON.stringify(ui.route)) return;
    set({ back: [...ui.back, ui.route].slice(-50), fwd: [], route, openId: route.page === 'note' ? null : ui.openId });
  },
  backward() { if (!ui.back.length) return; const b = [...ui.back]; const r = b.pop(); set({ back: b, fwd: [ui.route, ...ui.fwd], route: r }); },
  forward() { if (!ui.fwd.length) return; const f = [...ui.fwd]; const r = f.shift(); set({ fwd: f, back: [...ui.back, ui.route], route: r }); },
  open(id) { set({ openId: id }); },
  close() { set({ openId: null }); },
  closeIf(id) { if (ui.openId === id) set({ openId: null }); },
  rail(mode) { set({ rail: mode, openId: null }); },
  palette(v = true) { set({ palette: v }); },
  quick(q) { set({ quick: q }); },
  focusTop() { set({ focusTopbar: ui.focusTopbar + 1 }); },
};
