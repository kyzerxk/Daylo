// Processus séparé (utilityProcess) pour la reconnaissance vocale : ne bloque jamais la fenêtre.
// - Whisper (hors ligne) pour le texte final, précis ;
// - modèle français en continu pour afficher les mots en direct pendant que l'on parle.
const path = require('path');
const os = require('os');
let sherpa = null;
const load = () => sherpa || (sherpa = require('sherpa-onnx-node'));
const threads = Math.max(2, Math.min(8, os.cpus().length - 1));

let offline = { key: null, rec: null };
function whisper(dir, model) {
  if (offline.key === dir) return offline.rec;
  offline = { key: dir, rec: null };
  offline.rec = new (load().OfflineRecognizer)({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      whisper: { encoder: path.join(dir, `${model}-encoder.int8.onnx`), decoder: path.join(dir, `${model}-decoder.int8.onnx`), language: 'fr', task: 'transcribe' },
      tokens: path.join(dir, `${model}-tokens.txt`), numThreads: threads, provider: 'cpu', debug: 0,
    },
  });
  return offline.rec;
}

let online = { key: null, rec: null }; let stream = null; let lastText = '';
function streaming(dir) {
  if (online.key === dir) return online.rec;
  const f = (n) => path.join(dir, n);
  online = { key: dir, rec: new (load().OnlineRecognizer)({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: { transducer: { encoder: f('encoder-epoch-29-avg-9-with-averaged-model.int8.onnx'), decoder: f('decoder-epoch-29-avg-9-with-averaged-model.int8.onnx'), joiner: f('joiner-epoch-29-avg-9-with-averaged-model.int8.onnx') }, tokens: f('tokens.txt'), numThreads: 2, provider: 'cpu', debug: 0 },
    decodingMethod: 'greedy_search', enableEndpoint: false,
  }) };
  return online.rec;
}
const tidy = (t) => { const s = (t || '').toLowerCase().replace(/\s+/g, ' ').trim(); return s ? s[0].toUpperCase() + s.slice(1) : ''; };

process.parentPort.on('message', (e) => {
  const m = e.data || {};
  try {
    if (m.cmd === 'warm') { whisper(m.dir, m.model); return; }
    if (m.cmd === 'warm-live') { streaming(m.dir); return; }
    if (m.cmd === 'live-start') { stream = streaming(m.dir).createStream(); lastText = ''; return; }
    if (m.cmd === 'live-chunk') {
      if (!stream) return;
      const rec = online.rec;
      stream.acceptWaveform({ sampleRate: 16000, samples: m.samples instanceof Float32Array ? m.samples : new Float32Array(m.samples) });
      while (rec.isReady(stream)) rec.decode(stream);
      const t = tidy(rec.getResult(stream).text);
      if (t !== lastText) { lastText = t; process.parentPort.postMessage({ live: t }); }
      return;
    }
    if (m.cmd === 'live-stop') { stream = null; return; }
    // transcription finale (Whisper)
    const rec = whisper(m.dir, m.model);
    const st = rec.createStream();
    try { st.setOption('max_tokens_per_second', '20'); st.setOption('max_context_tokens', '440'); } catch {}
    st.acceptWaveform({ sampleRate: 16000, samples: m.samples instanceof Float32Array ? m.samples : new Float32Array(m.samples) });
    rec.decode(st);
    let text = (rec.getResult(st).text || '').trim();
    if (/^(sous-titr|merci d'avoir regard|\[|\(|♪)/i.test(text)) text = '';
    process.parentPort.postMessage({ id: m.id, text });
  } catch (err) {
    if (m.id) process.parentPort.postMessage({ id: m.id, error: String(err?.message || err) });
    else console.error('[stt-worker]', err);
  }
});
