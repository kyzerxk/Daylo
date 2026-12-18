// Reconnaissance vocale locale (Whisper via sherpa-onnx) : l'audio ne quitte jamais le PC.
// Le modèle est téléchargé une seule fois dans %APPDATA%\Daylo\models.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');

const MODELS = {
  base: { label: 'Rapide', sizeMb: 160 },
  small: { label: 'Précis', sizeMb: 375 },
  turbo: { label: 'Très précis', sizeMb: 1035 },
  live: { label: 'Texte en direct', sizeMb: 128 }, // reconnaissance en continu (français) pour l'affichage mot à mot
};
const LIVE_REPO = 'sherpa-onnx-streaming-zipformer-fr-2023-04-14';
const LIVE_FILES = ['encoder-epoch-29-avg-9-with-averaged-model.int8.onnx', 'decoder-epoch-29-avg-9-with-averaged-model.int8.onnx', 'joiner-epoch-29-avg-9-with-averaged-model.int8.onnx', 'tokens.txt'];
const repoOf = (m) => (m === 'live' ? LIVE_REPO : `sherpa-onnx-whisper-${m}`);
const filesOf = (m) => (m === 'live' ? LIVE_FILES : [`${m}-encoder.int8.onnx`, `${m}-decoder.int8.onnx`, `${m}-tokens.txt`]);
const dirOf = (m) => path.join(app.getPath('userData'), 'models', m === 'live' ? 'live-fr' : `whisper-${m}`);
const isInstalled = (m) => filesOf(m).every((f) => fs.existsSync(path.join(dirOf(m), f)));

let job = null; // téléchargement en cours


function status(model) {
  return { model, installed: isInstalled(model), downloading: job ? { model: job.model, received: job.received, total: job.total, phase: job.phase } : null, models: Object.fromEntries(Object.entries(MODELS).map(([k, v]) => [k, { ...v, installed: isInstalled(k) }])) };
}

async function fetchOk(url) {
  const res = await net.fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} pour ${url}`);
  return res;
}

function counter(onBytes) {
  return new Transform({ transform(chunk, _enc, cb) { onBytes(chunk.length); cb(null, chunk); } });
}

// 1) Fichiers individuels (Hugging Face)
async function fromHuggingFace(model, tmp, progress) {
  const base = `https://huggingface.co/csukuangfj/${repoOf(model)}/resolve/main/`;
  const files = filesOf(model);
  const responses = [];
  for (const f of files) responses.push(await fetchOk(base + f));
  progress.total = responses.reduce((n, r) => n + Number(r.headers.get('content-length') || 0), 0) || MODELS[model].sizeMb * 1048576;
  for (let i = 0; i < files.length; i++) {
    await pipeline(Readable.fromWeb(responses[i].body), counter((n) => { progress.received += n; }), fs.createWriteStream(path.join(tmp, files[i])));
  }
}

// 2) Archive officielle sherpa-onnx (GitHub), dont on n'extrait que les fichiers int8
async function fromGitHub(model, tmp, progress) {
  const bz2 = require('unbzip2-stream');
  const tar = require('tar-stream');
  const res = await fetchOk(`https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${repoOf(model)}.tar.bz2`);
  progress.total = Number(res.headers.get('content-length') || 0);
  progress.received = 0;
  const wanted = new Set(filesOf(model));
  const extract = tar.extract();
  extract.on('entry', (header, stream, next) => {
    const name = path.basename(header.name);
    if (header.type === 'file' && wanted.has(name)) {
      stream.pipe(fs.createWriteStream(path.join(tmp, name))).on('finish', next).on('error', next);
    } else { stream.on('end', next); stream.resume(); }
  });
  await pipeline(Readable.fromWeb(res.body), counter((n) => { progress.received += n; }), bz2(), extract);
}

async function install(model, onProgress) {
  if (!MODELS[model]) throw new Error('Modèle inconnu');
  if (isInstalled(model)) return status(model);
  if (job) throw new Error('Un téléchargement est déjà en cours');
  const dir = dirOf(model);
  const tmp = dir + '.part';
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  job = { model, received: 0, total: MODELS[model].sizeMb * 1048576, phase: 'download' };
  const timer = setInterval(() => onProgress?.(status(model)), 400);
  try {
    try { await fromHuggingFace(model, tmp, job); }
    catch (e) {
      console.warn('[stt] Hugging Face indisponible, archive GitHub :', e.message);
      job.phase = 'archive';
      await fromGitHub(model, tmp, job);
    }
    for (const f of filesOf(model)) if (!fs.existsSync(path.join(tmp, f))) throw new Error('Fichier manquant : ' + f);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(tmp, dir);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  } finally {
    clearInterval(timer);
    job = null;
    onProgress?.(status(model));
  }
  return status(model);
}

function remove(model) {
  if (worker) { worker.kill(); worker = null; }
  if (model === 'live') liveDir = null;
  fs.rmSync(dirOf(model), { recursive: true, force: true });
  return status(model);
}

// La transcription tourne dans un processus séparé (utilityProcess) pour ne pas figer l'application.
let worker = null; let seq = 0; const pending = new Map();
function getWorker() {
  if (worker) return worker;
  const { utilityProcess } = require('electron');
  worker = utilityProcess.fork(path.join(__dirname, 'stt-worker.cjs'), [], { serviceName: 'Daylo — voix' });
  worker.on('message', (m) => { if (m.live !== undefined) { liveSink?.(m.live, m.final); return; } const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.error ? p.reject(new Error(m.error)) : p.resolve(m.text || ''); });
  worker.on('exit', () => { worker = null; for (const p of pending.values()) p.reject(new Error('La reconnaissance vocale s’est arrêtée.')); pending.clear(); });
  return worker;
}

/** samples : Float32Array mono 16 kHz */
function transcribe(model, samples) {
  if (!isInstalled(model)) return Promise.reject(new Error('Modèle vocal non installé'));
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, dir: dirOf(model), model, samples });
  });
}

/** Pré-charge le modèle (appelé dès qu'on appuie sur le micro) pour gagner du temps. */
function warm(model) {
  if (isInstalled(model)) getWorker().postMessage({ cmd: 'warm', dir: dirOf(model), model });
  if (isInstalled('live')) getWorker().postMessage({ cmd: 'warm-live', dir: dirOf('live') });
}

// ---------- Texte en direct (reconnaissance en continu) ----------
let liveSink = null; let liveDir = null;
function liveStart(sink) {
  if (!isInstalled('live')) return false;
  liveSink = sink; liveDir = dirOf('live');
  getWorker().postMessage({ cmd: 'live-start', dir: liveDir });
  return true;
}
function liveChunk(samples) { if (liveSink && worker) worker.postMessage({ cmd: 'live-chunk', samples }); }
function liveStop() { if (worker) worker.postMessage({ cmd: 'live-stop' }); liveSink = null; }

module.exports = { MODELS, status, install, remove, transcribe, warm, liveStart, liveChunk, liveStop };
