// Agents IA installés sur le PC (Claude Code, Codex, Antigravity, OpenCode).
// Daylo lance les outils officiels tels quels, avec le compte de l'utilisateur ; il ne lit ni ne stocke
// jamais leurs identifiants (la connexion passe par la commande de connexion de chaque outil).
const { app, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const isWin = process.platform === 'win32';
const home = os.homedir();
const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
const localApp = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
const x = (n) => (isWin ? n + '.exe' : n);

const AGENTS = {
  claude: {
    name: 'Claude', vendor: 'Anthropic', bin: 'claude', chat: true,
    paths: () => [path.join(home, '.local', 'bin', x('claude')), path.join(appData, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', x('claude')), path.join(localApp, 'Programs', 'claude', x('claude'))],
    login: ['auth', 'login', '--claudeai'], update: ['update'],
    install: isWin ? 'irm https://claude.ai/install.ps1 | iex' : 'curl -fsSL https://claude.ai/install.sh | bash',
    page: 'https://code.claude.com/docs/en/setup',
    models: [['sonnet', 'Sonnet (rapide)'], ['opus', 'Opus'], ['haiku', 'Haiku'], ['', 'Par défaut']],
  },
  codex: {
    name: 'Codex', vendor: 'OpenAI', bin: 'codex', chat: true,
    paths: () => [path.join(appData, 'npm', 'codex.cmd'), path.join(home, '.local', 'bin', x('codex'))],
    login: ['login'], update: ['update'],
    install: 'npm install -g @openai/codex',
    page: 'https://developers.openai.com/codex/cli',
    models: [['', 'Par défaut']],
  },
  antigravity: {
    name: 'Antigravity', vendor: 'Google', bin: 'agy', chat: true,
    paths: () => [path.join(home, '.local', 'bin', x('agy')), path.join(localApp, 'Programs', 'agy', x('agy'))],
    login: ['login'], update: ['update'],
    install: isWin ? null : 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    page: 'https://antigravity.google/cli',
    models: [['', 'Par défaut']],
  },
  opencode: {
    name: 'OpenCode', vendor: 'SST', bin: 'opencode', chat: true,
    paths: () => [path.join(appData, 'npm', 'opencode.cmd'), path.join(home, '.opencode', 'bin', x('opencode')), path.join(home, '.local', 'bin', x('opencode'))],
    login: ['auth', 'login'], update: ['upgrade'],
    install: 'npm install -g opencode-ai',
    page: 'https://opencode.ai/docs',
    models: [['', 'Par défaut']],
  },
};

// ---------- Localisation des exécutables ----------
function exists(p) { try { return fs.statSync(p).isFile(); } catch { return false; } }
function which(bin) {
  return new Promise((resolve) => {
    execFile(isWin ? 'where.exe' : 'which', [bin], { timeout: 5000, windowsHide: true }, (err, out) => resolve(err ? [] : String(out).split(/\r?\n/).map((s) => s.trim()).filter(Boolean)));
  });
}
/** Transforme un raccourci npm (.cmd) en commande lançable sans shell. */
function launcherFor(p) {
  if (!/\.(cmd|bat)$/i.test(p)) return { cmd: p, pre: [], node: false, path: p };
  try {
    const txt = fs.readFileSync(p, 'utf8');
    const m = txt.match(/"%~?dp0%?\\([^"]+\.(?:js|cjs|mjs|exe))"/i);
    if (m) {
      const target = path.join(path.dirname(p), m[1]);
      if (/\.exe$/i.test(target)) return { cmd: target, pre: [], node: false, path: p };
      return { cmd: process.execPath, pre: [target], node: true, path: p };
    }
  } catch {}
  return null;
}
async function locate(id, custom) {
  const a = AGENTS[id];
  const list = [custom, ...a.paths(), ...(await which(a.bin))].filter(Boolean);
  for (const p of list) {
    if (!exists(p)) continue;
    const l = launcherFor(p);
    if (l) return l;
  }
  return null;
}

function workDir() {
  const d = path.join(app.getPath('userData'), 'agents');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function run(l, args, { input = '', timeoutMs = 150000, cwd = workDir() } = {}) {
  return new Promise((resolve) => {
    const env = { ...process.env };
    if (l.node) env.ELECTRON_RUN_AS_NODE = '1'; else delete env.ELECTRON_RUN_AS_NODE;
    let out = '', err = '', done = false;
    let child;
    try { child = spawn(l.cmd, [...l.pre, ...args], { cwd, env, windowsHide: true }); }
    catch (e) { return resolve({ code: -1, out: '', err: String(e.message || e) }); }
    const finish = (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
    const timer = setTimeout(() => { try { child.kill(); } catch {} finish({ code: -1, out, err: err + '\nDélai dépassé.' }); }, timeoutMs);
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('error', (e) => finish({ code: -1, out, err: String(e.message || e) }));
    child.on('close', (code) => finish({ code, out, err }));
    child.stdin.on('error', () => {});
    child.stdin.end(input || '');
  });
}

const strip = (s) => String(s || '').replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').trim();

// ---------- État ----------
async function statusOne(id, custom) {
  const a = AGENTS[id];
  const base = { id, name: a.name, vendor: a.vendor, chat: a.chat, install: a.install, page: a.page, models: a.models, command: a.bin };
  const l = await locate(id, custom);
  if (!l) return { ...base, installed: false };
  const v = await run(l, ['--version'], { timeoutMs: 20000 });
  const version = (strip(v.out + ' ' + v.err).match(/\d+\.\d+\.\d+/) || [''])[0];
  let loggedIn = null, account = null;
  if (id === 'claude') {
    const r = await run(l, ['auth', 'status', '--json'], { timeoutMs: 20000 });
    try { const j = JSON.parse(r.out); loggedIn = !!j.loggedIn; account = /api/i.test(j.authMethod || '') ? 'Clé API' : j.loggedIn ? 'Compte Claude' : null; } catch {}
  } else if (id === 'codex') {
    const r = await run(l, ['login', 'status'], { timeoutMs: 20000 });
    const t = strip(r.out + '\n' + r.err);
    loggedIn = /logged in/i.test(t) && !/not logged in/i.test(t);
    account = /chatgpt/i.test(t) ? 'Compte ChatGPT' : /api key/i.test(t) ? 'Clé API' : null;
  } else if (id === 'opencode') {
    const r = await run(l, ['auth', 'list'], { timeoutMs: 20000 });
    const t = strip(r.out + '\n' + r.err);
    const n = (t.match(/(\d+)\s+credentials?/i) || [])[1];
    loggedIn = n ? Number(n) > 0 : null;
  }
  return { ...base, installed: true, path: l.path, version, loggedIn, account };
}
async function status(customs = {}) {
  const ids = Object.keys(AGENTS);
  const res = await Promise.all(ids.map((id) => statusOne(id, customs[id]).catch((e) => ({ id, name: AGENTS[id].name, installed: false, error: String(e.message || e) }))));
  return Object.fromEntries(res.map((r) => [r.id, r]));
}

// ---------- Terminal ----------
function quoteWin(a) { return /[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a; }
function openTerminal(title, l, args, cwd = home) {
  if (isWin) {
    const parts = [l.node ? l.path : l.cmd, ...args].map(quoteWin).join(' ');
    const p = spawn('cmd.exe', ['/c', 'start', `"${title}"`, '/D', quoteWin(cwd), 'cmd.exe', '/k', parts], { detached: true, windowsHide: false, windowsVerbatimArguments: true });
    p.unref();
  } else if (process.platform === 'darwin') {
    const cmd = [l.cmd, ...l.pre, ...args].map((s) => `'${s}'`).join(' ');
    spawn('osascript', ['-e', `tell application "Terminal" to do script "cd '${cwd}'; ${cmd.replace(/"/g, '\\"')}"`], { detached: true }).unref();
  } else {
    spawn('x-terminal-emulator', ['-e', l.cmd, ...l.pre, ...args], { cwd, detached: true }).unref();
  }
}
function splitArgs(s) { return (String(s || '').match(/"[^"]*"|\S+/g) || []).map((t) => t.replace(/^"|"$/g, '')); }

async function action(id, kind, { custom, command } = {}) {
  const a = AGENTS[id];
  if (kind === 'page') { shell.openExternal(a.page); return { ok: true }; }
  const l = await locate(id, custom);
  if (!l) return { ok: false, error: `${a.name} est introuvable sur ce PC.` };
  if (kind === 'login') openTerminal(`Connexion — ${a.name}`, l, a.login);
  else if (kind === 'update') openTerminal(`Mise à jour — ${a.name}`, l, a.update);
  else if (kind === 'open') openTerminal(a.name, l, splitArgs(command).slice(1));
  return { ok: true };
}

// ---------- Chat (Lumi) ----------
const ACTION_PROPS = {
  type: { type: 'string', enum: ['create_task', 'create_event', 'create_habit', 'create_note', 'update_item', 'complete_item', 'delete_item'] },
  id: { type: 'string' }, title: { type: 'string' }, due: { type: 'string' }, time: { type: 'string' }, start: { type: 'string' }, end: { type: 'string' },
  all_day: { type: 'boolean' }, location: { type: 'string' }, priority: { type: 'integer' }, subtasks: { type: 'array', items: { type: 'string' } },
  days: { type: 'array', items: { type: 'integer' } }, markdown: { type: 'string' }, icon: { type: 'string' },
};
const SCHEMA = { type: 'object', properties: { reply: { type: 'string' }, actions: { type: 'array', items: { type: 'object', properties: ACTION_PROPS, required: ['type'] } } }, required: ['reply', 'actions'] };
// Schéma strict (Codex) : tous les champs requis, valeurs nulles autorisées
const STRICT = {
  type: 'object', additionalProperties: false, required: ['reply', 'actions'],
  properties: {
    reply: { type: 'string' },
    actions: { type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(ACTION_PROPS), properties: Object.fromEntries(Object.entries(ACTION_PROPS).map(([k, v]) => [k, k === 'type' ? v : { anyOf: [v, { type: 'null' }] }])) } },
  },
};

function parseLoose(text) {
  const t = strip(text);
  for (let i = t.indexOf('{'); i !== -1; i = t.indexOf('{', i + 1)) {
    for (let j = t.lastIndexOf('}'); j > i; j = t.lastIndexOf('}', j - 1)) {
      try { const o = JSON.parse(t.slice(i, j + 1)); if (o && typeof o === 'object' && 'reply' in o) return o; } catch {}
    }
  }
  return t ? { reply: t, actions: [] } : null;
}
const clean = (o) => ({ reply: String(o?.reply || ''), actions: (Array.isArray(o?.actions) ? o.actions : []).map((a) => Object.fromEntries(Object.entries(a || {}).filter(([, v]) => v !== null && v !== undefined))) });

function errText(name, r) {
  const msg = strip(r.err || r.out);
  if (/git-bash|git bash/i.test(msg)) return 'Claude Code a besoin de Git pour Windows : installez-le depuis git-scm.com puis réessayez.';
  if (/not logged in|log ?in|unauthori|401|auth/i.test(msg)) return `${name} n’est pas connecté. Cliquez sur « Se connecter » dans Réglages ▸ Agents.`;
  if (/rate|limit|429|quota|usage/i.test(msg)) return `Limite de votre abonnement ${name} atteinte pour le moment.`;
  return `${name} : ${msg.slice(0, 400) || 'pas de réponse.'}`;
}

async function ask({ agent = 'claude', system, prompt, model, custom }) {
  const a = AGENTS[agent];
  if (!a) return { error: 'Agent inconnu' };
  const l = await locate(agent, custom);
  if (!l) return { error: `${a.name} est introuvable. Installez-le dans Réglages ▸ Agents.` };
  const wd = workDir();
  const full = `${system}\n\nRéponds UNIQUEMENT avec un objet JSON de la forme {"reply": "...", "actions": [...]}, sans texte autour, sans utiliser d'outils ni de fichiers.\n\n${prompt}`;

  if (agent === 'claude') {
    const args = ['-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--system-prompt', system, '--json-schema', JSON.stringify(SCHEMA)];
    if (model) args.push('--model', model);
    const r = await run(l, args, { input: prompt });
    let data = null;
    try { data = JSON.parse(strip(r.out).split(/\r?\n/).filter(Boolean).pop()); } catch {}
    if (!data) return { error: errText(a.name, r) };
    if (data.is_error) return { error: errText(a.name, { err: String(data.result || data.api_error_type || '') }), needsLogin: /log ?in|auth|401/i.test(String(data.result)) };
    return clean(data.structured_output || parseLoose(String(data.result || '')));
  }
  if (agent === 'codex') {
    const schemaFile = path.join(wd, 'codex-schema.json'); const outFile = path.join(wd, 'codex-out.txt');
    fs.writeFileSync(schemaFile, JSON.stringify(STRICT)); try { fs.unlinkSync(outFile); } catch {}
    const args = ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '--color', 'never', '-C', wd, '--output-schema', schemaFile, '-o', outFile];
    if (model) args.push('-m', model);
    args.push('-');
    const r = await run(l, args, { input: full });
    let txt = ''; try { txt = fs.readFileSync(outFile, 'utf8'); } catch {}
    if (!txt.trim()) return { error: errText(a.name, r) };
    return clean(parseLoose(txt));
  }
  if (agent === 'opencode') {
    const f = path.join(wd, 'demande.md'); fs.writeFileSync(f, full);
    const args = ['run', 'Réponds à la demande du fichier joint, uniquement avec le JSON demandé.', '--format', 'default'];
    if (model) args.push('-m', model);
    args.push('-f', f);
    const r = await run(l, args);
    const o = parseLoose(r.out);
    if (!o || (r.code !== 0 && !/\{/.test(r.out))) return { error: errText(a.name, r) };
    return clean(o);
  }
  if (agent === 'antigravity') {
    const p = full.length > 24000 ? full.slice(0, 24000) : full;
    const args = ['-p', p, '--output-format', 'json'];
    if (model) args.push('--model', model);
    const r = await run(l, args);
    let data = null; try { data = JSON.parse(strip(r.out)); } catch {}
    const text = data ? (data.structured_output ? JSON.stringify(data.structured_output) : data.result ?? data.response ?? data.text ?? data.output ?? '') : r.out;
    if (data?.is_error || (!text && r.code !== 0)) return { error: errText(a.name, data?.is_error ? { err: String(data.result || '') } : r) };
    const o = typeof text === 'string' ? parseLoose(text) : text;
    if (!o) return { error: errText(a.name, r) };
    return clean(o);
  }
  return { error: 'Agent non pris en charge' };
}

module.exports = { AGENTS, status, statusOne, action, ask };
