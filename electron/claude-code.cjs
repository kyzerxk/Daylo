// Lumi via l'abonnement Claude : Daylo lance Claude Code (l'outil officiel d'Anthropic, non modifié)
// installé sur le PC, connecté avec le compte de l'utilisateur. Daylo ne lit ni ne stocke jamais
// les identifiants : la connexion se fait uniquement par le parcours officiel `claude auth login`.
const { app, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const isWin = process.platform === 'win32';
const exe = isWin ? 'claude.exe' : 'claude';

function candidates(custom) {
  const home = os.homedir();
  const list = [];
  if (custom) list.push(custom);
  if (isWin) {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    list.push(
      path.join(home, '.local', 'bin', exe),
      path.join(appData, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', exe),
      path.join(local, 'Programs', 'claude', exe),
      path.join(local, 'Microsoft', 'WinGet', 'Links', exe),
    );
  } else {
    list.push(path.join(home, '.local', 'bin', exe), path.join(home, '.claude', 'local', exe), '/usr/local/bin/claude', '/opt/homebrew/bin/claude');
  }
  return list;
}

function whereClaude() {
  return new Promise((resolve) => {
    execFile(isWin ? 'where.exe' : 'which', ['claude'], { timeout: 5000, windowsHide: true }, (err, out) => {
      if (err) return resolve([]);
      const found = String(out).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      // claude.cmd (installation npm) → exécutable réel à côté
      resolve(found.flatMap((p) => (/\.cmd$/i.test(p) ? [path.join(path.dirname(p), 'node_modules', '@anthropic-ai', 'claude-code', 'bin', exe)] : [p])));
    });
  });
}

async function findBinary(custom) {
  const all = [...candidates(custom), ...(await whereClaude())];
  return all.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}

function workDir() {
  const d = path.join(app.getPath('userData'), 'claude-code');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function run(bin, args, { input = '', timeoutMs = 120000 } = {}) {
  return new Promise((resolve) => {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    let out = '', err = '', done = false;
    const child = spawn(bin, args, { cwd: workDir(), env, windowsHide: true });
    const timer = setTimeout(() => { if (!done) { child.kill(); resolve({ code: -1, out, err: err + '\nDélai dépassé.' }); done = true; } }, timeoutMs);
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('error', (e) => { if (!done) { done = true; clearTimeout(timer); resolve({ code: -1, out, err: String(e.message || e) }); } });
    child.on('close', (code) => { if (!done) { done = true; clearTimeout(timer); resolve({ code, out, err }); } });
    if (input) child.stdin.end(input); else child.stdin.end();
  });
}

async function status(custom) {
  const bin = await findBinary(custom);
  if (!bin) return { installed: false };
  const v = await run(bin, ['--version'], { timeoutMs: 20000 });
  const a = await run(bin, ['auth', 'status', '--json'], { timeoutMs: 20000 });
  let auth = {};
  try { auth = JSON.parse(a.out); } catch {}
  return {
    installed: true,
    path: bin,
    version: (v.out.match(/\d+\.\d+\.\d+/) || [''])[0],
    loggedIn: !!auth.loggedIn,
    authMethod: auth.authMethod || null,
    subscription: auth.subscriptionType || auth.subscription || null,
    error: v.code !== 0 ? (v.err || v.out).trim().slice(0, 400) : undefined,
  };
}

/** Ouvre une fenêtre de terminal avec la connexion officielle de Claude Code. */
async function login(custom) {
  const bin = await findBinary(custom);
  if (!bin) return { ok: false, error: 'Claude Code est introuvable sur ce PC.' };
  if (isWin) {
    spawn('cmd.exe', ['/c', 'start', '"Connexion à Claude"', 'cmd.exe', '/k', `"${bin}" auth login --claudeai`], { detached: true, windowsHide: false, shell: false, windowsVerbatimArguments: true }).unref();
  } else if (process.platform === 'darwin') {
    spawn('osascript', ['-e', `tell application "Terminal" to do script "'${bin}' auth login --claudeai"`], { detached: true }).unref();
  } else {
    spawn('x-terminal-emulator', ['-e', bin, 'auth', 'login', '--claudeai'], { detached: true }).unref();
  }
  return { ok: true };
}

function openInstallPage() { shell.openExternal('https://code.claude.com/docs/en/setup'); }

const SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: "Réponse courte en français pour l'utilisateur (1 à 3 phrases)." },
    actions: {
      type: 'array',
      description: 'Modifications à appliquer dans Daylo, dans l’ordre. Tableau vide si aucune.',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['create_task', 'create_event', 'create_habit', 'create_note', 'update_item', 'complete_item', 'delete_item'] },
          id: { type: 'string', description: 'Pour update/complete/delete : id existant' },
          title: { type: 'string' },
          due: { type: 'string', description: 'AAAA-MM-JJ (tâche)' },
          time: { type: 'string', description: 'HH:MM' },
          start: { type: 'string', description: 'AAAA-MM-JJTHH:MM (événement)' },
          end: { type: 'string', description: 'AAAA-MM-JJTHH:MM (événement)' },
          all_day: { type: 'boolean' },
          location: { type: 'string' },
          priority: { type: 'integer', minimum: 0, maximum: 3 },
          subtasks: { type: 'array', items: { type: 'string' } },
          days: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 6 }, description: 'Habitude : 0=dimanche … 6=samedi' },
          markdown: { type: 'string', description: 'Contenu de note' },
          icon: { type: 'string' },
        },
        required: ['type'],
      },
    },
  },
  required: ['reply', 'actions'],
};

async function ask({ system, prompt, model, custom }) {
  const bin = await findBinary(custom);
  if (!bin) return { error: 'Claude Code est introuvable. Installez-le (Réglages ▸ Assistant IA).' };
  const args = ['-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--system-prompt', system, '--json-schema', JSON.stringify(SCHEMA)];
  if (model) args.push('--model', model);
  const r = await run(bin, args, { input: prompt });
  let data = null;
  try { data = JSON.parse(r.out.trim().split(/\r?\n/).filter(Boolean).pop()); } catch {}
  if (!data) {
    const msg = (r.err || r.out || '').trim();
    if (/git-bash|git bash/i.test(msg)) return { error: 'Claude Code a besoin de Git pour Windows : installez-le depuis git-scm.com puis réessayez.' };
    return { error: msg ? 'Claude Code : ' + msg.slice(0, 400) : 'Claude Code n’a pas répondu.' };
  }
  if (data.is_error) {
    const m = String(data.result || data.api_error_type || 'erreur');
    if (/log ?in|auth|401|unauthori/i.test(m)) return { error: 'Claude Code n’est pas connecté à votre compte. Cliquez sur « Se connecter » dans Réglages ▸ Assistant IA.', needsLogin: true };
    if (/limit|429|quota|usage/i.test(m)) return { error: 'Limite de votre abonnement Claude atteinte pour le moment : ' + m.slice(0, 200) };
    return { error: 'Claude Code : ' + m.slice(0, 400) };
  }
  let out = data.structured_output;
  if (!out && typeof data.result === 'string') { try { out = JSON.parse(data.result); } catch { out = { reply: data.result, actions: [] }; } }
  return { reply: out?.reply || '', actions: Array.isArray(out?.actions) ? out.actions : [] };
}

module.exports = { status, login, ask, openInstallPage };
