// Processus séparé (utilityProcess) pour la transcription : ne bloque jamais la fenêtre.
const path = require('path');
const os = require('os');
let sherpa = null;
const recognizers = {};

function recognizer(dir, model) {
  const key = dir;
  if (recognizers[key]) return recognizers[key];
  if (!sherpa) sherpa = require('sherpa-onnx-node');
  for (const k of Object.keys(recognizers)) delete recognizers[k];
  recognizers[key] = new sherpa.OfflineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      whisper: { encoder: path.join(dir, `${model}-encoder.int8.onnx`), decoder: path.join(dir, `${model}-decoder.int8.onnx`), language: 'fr', task: 'transcribe' },
      tokens: path.join(dir, `${model}-tokens.txt`),
      numThreads: Math.max(2, Math.min(8, os.cpus().length - 1)),
      provider: 'cpu',
      debug: 0,
    },
  });
  return recognizers[key];
}

process.parentPort.on('message', (e) => {
  const { id, dir, model, samples } = e.data || {};
  try {
    const rec = recognizer(dir, model);
    const st = rec.createStream();
    try { st.setOption('max_tokens_per_second', '20'); st.setOption('max_context_tokens', '440'); } catch {}
    st.acceptWaveform({ sampleRate: 16000, samples: samples instanceof Float32Array ? samples : new Float32Array(samples) });
    rec.decode(st);
    let text = (rec.getResult(st).text || '').trim();
    if (/^(sous-titr|merci d'avoir regard|\[|\(|♪)/i.test(text)) text = '';
    process.parentPort.postMessage({ id, text });
  } catch (err) {
    process.parentPort.postMessage({ id, error: String(err?.message || err) });
  }
});
