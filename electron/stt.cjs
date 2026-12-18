// Reconnaissance vocale locale (Whisper via sherpa-onnx) : l'audio ne quitte jamais le PC.
// Le modèle est téléchargé une seule fois dans %APPDATA%\Daylo\models.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');

const MODELS = {
  small: { label: 'Précis', sizeMb: 375 },
  base: { label: 'Rapide', sizeMb: 160 },
};
const filesOf = (m) => [`${m}-encoder.int8.onnx`, `${m}-decoder.int8.onnx`, `${m}-tokens.txt`];
const dirOf = (m) => path.join(app.getPath('userData'), 'models', `whisper-${m}`);
const isInstalled = (m) => filesOf(m).every((f) => fs.existsSync(path.join(dirOf(m), f)));

let sherpa = null;
let recognizers = {};
let job = null; // téléchargement en cours

function loadSherpa() {
  if (!sherpa) sherpa = require('sherpa-onnx-node');
  return sherpa;
}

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
  const base = `https://huggingface.co/csukuangfj/sherpa-onnx-whisper-${model}/resolve/main/`;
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
  const res = await fetchOk(`https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-${model}.tar.bz2`);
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
  delete recognizers[model];
  fs.rmSync(dirOf(model), { recursive: true, force: true });
  return status(model);
}

function recognizer(model) {
  if (recognizers[model]) return recognizers[model];
  const s = loadSherpa();
  const d = dirOf(model);
  const [enc, dec, tok] = filesOf(model).map((f) => path.join(d, f));
  recognizers = {
    [model]: new s.OfflineRecognizer({
      featConfig: { sampleRate: 16000, featureDim: 80 },
      modelConfig: {
        whisper: { encoder: enc, decoder: dec, language: 'fr', task: 'transcribe' },
        tokens: tok,
        numThreads: Math.max(2, Math.min(8, require('os').cpus().length - 1)),
        provider: 'cpu',
        debug: 0,
      },
    }),
  };
  return recognizers[model];
}

/** samples : Float32Array mono 16 kHz */
function transcribe(model, samples, language = 'fr') {
  if (!isInstalled(model)) throw new Error('Modèle vocal non installé');
  const rec = recognizer(model);
  const st = rec.createStream();
  try { st.setOption('max_tokens_per_second', '20'); st.setOption('max_context_tokens', '440'); } catch {}
  st.acceptWaveform({ sampleRate: 16000, samples });
  rec.decode(st);
  const text = (rec.getResult(st).text || '').trim();
  // Whisper « hallucine » parfois sur du silence
  if (/^(sous-titr|merci d'avoir regard|\[|\(|♪)/i.test(text)) return '';
  return text;
}

module.exports = { MODELS, status, install, remove, transcribe };
