// Agents IA installés sur le PC : état, configuration et choix du moteur de Lumi.
import { useEffect, useSyncExternalStore } from 'react';
import { getState, setSettings } from './store.js';

const desk = typeof window !== 'undefined' ? window.daylo : null;
export const AGENT_IDS = ['claude', 'codex', 'antigravity', 'opencode'];
export const AGENT_META = {
  claude: { name: 'Claude', color: '#d97757', sub: 'Abonnement Claude (Pro, Max…)' },
  codex: { name: 'Codex', color: '#10a37f', sub: 'Abonnement ChatGPT' },
  antigravity: { name: 'Antigravity', color: '#4285f4', sub: 'Compte Google' },
  opencode: { name: 'OpenCode', color: '#6e56cf', sub: 'Vos fournisseurs OpenCode' },
};
const DEFAULTS = { claude: { model: 'sonnet' } };

export function agentCfg(id) {
  const all = getState().settings.agents || {};
  return { enabled: true, mode: 'chat', command: AGENT_META[id] ? { claude: 'claude', codex: 'codex', antigravity: 'agy', opencode: 'opencode' }[id] : id, model: '', path: '', ...(DEFAULTS[id] || {}), ...(all[id] || {}) };
}
export function setAgentCfg(id, patch) {
  const all = getState().settings.agents || {};
  setSettings({ agents: { ...all, [id]: { ...(all[id] || {}), ...patch } } });
}

// ---------- Cache d'état (détection) ----------
let cache = null; let loading = null; const subs = new Set();
const emit = () => subs.forEach((f) => f());
export function refreshAgents() {
  if (!desk?.agents) return Promise.resolve({});
  const customs = Object.fromEntries(AGENT_IDS.map((id) => [id, agentCfg(id).path || '']));
  loading = desk.agents.status(customs).then((r) => { cache = r; loading = null; emit(); return r; });
  emit();
  return loading;
}
export async function agentsStatus() { return cache || loading || refreshAgents(); }
export function useAgents() {
  const snap = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => cache);
  const busy = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => !!loading);
  useEffect(() => { if (!cache && !loading) refreshAgents(); }, []);
  return { agents: snap, busy, refresh: refreshAgents };
}

/** Moteur effectif : 'api' | 'offline' | 'agent:<id>' */
export async function pickEngine() {
  const pref = getState().settings.aiProvider || 'auto';
  if (pref === 'offline' || !desk) return 'offline';
  const key = desk.ai ? await desk.ai.hasKey() : false;
  if (pref === 'api') return key ? 'api' : 'offline';
  if (pref.startsWith('agent:')) return pref;
  if (pref === 'claude-code') return 'agent:claude';
  if (key) return 'api';
  const st = await agentsStatus();
  const ok = AGENT_IDS.find((id) => st?.[id]?.installed && st[id].loggedIn !== false && agentCfg(id).enabled && agentCfg(id).mode === 'chat');
  return ok ? 'agent:' + ok : 'offline';
}
export const engineLabel = (e) => (e === 'api' ? getState().settings.aiModel : e?.startsWith('agent:') ? AGENT_META[e.slice(6)]?.name : 'Hors ligne');
