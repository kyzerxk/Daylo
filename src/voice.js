// Voix : enregistrement micro avec détection de fin de phrase, transcription locale, lecture à voix haute.
import { getState } from './store.js';

const desk = typeof window !== 'undefined' ? window.daylo : null;
export const voiceSupported = () => !!(desk?.stt || window.SpeechRecognition || window.webkitSpeechRecognition);
export const localStt = () => !!desk?.stt;
export const voiceModel = () => getState().settings.voiceModel || 'small';

/**
 * Écoute le micro jusqu'à ce que l'utilisateur se taise (ou appelle stop()).
 * Retourne { stop, cancel, done: Promise<Float32Array|null> }.
 */
export function listen({ onLevel, onChunk, maxMs = 60000, silenceMs = 1800, waitMs = 8000 } = {}) {
  let ctx, stream, node, src, finished = false, resolveDone;
  const chunks = [];
  const done = new Promise((r) => (resolveDone = r));
  let started = false, lastVoice = 0, t0 = performance.now(), floor = 0.004, calib = [];

  const concat = () => {
    const len = chunks.reduce((n, c) => n + c.length, 0);
    const out = new Float32Array(len); let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  };
  const finish = (keep) => {
    if (finished) return; finished = true;
    try { node && (node.onaudioprocess = null); src?.disconnect(); node?.disconnect(); } catch {}
    stream?.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
    if (!keep || !started) return resolveDone(null);
    resolveDone(concat());
  };

  (async () => {
    try {
      await desk?.stt?.micAccess?.();
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (finished) { stream.getTracks().forEach((t) => t.stop()); return; }
      ctx = new AudioContext({ sampleRate: 16000 });
      src = ctx.createMediaStreamSource(stream);
      node = ctx.createScriptProcessor(1024, 1, 1);
      const mute = ctx.createGain(); mute.gain.value = 0;
      src.connect(node); node.connect(mute); mute.connect(ctx.destination);
      node.onaudioprocess = (e) => {
        if (finished) return;
        const d = new Float32Array(e.inputBuffer.getChannelData(0));
        let sum = 0; for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
        const rms = Math.sqrt(sum / d.length);
        const now = performance.now();
        if (now - t0 < 350) { calib.push(rms); floor = Math.max(0.003, calib.reduce((a, b) => a + b, 0) / calib.length); }
        const thr = Math.max(0.012, floor * 2.6);
        // deux niveaux par bloc (≈ 30 par seconde) pour une onde fluide
        for (let h = 0; h < 2; h++) {
          let s2 = 0; const a = h * 512; for (let i = a; i < a + 512; i++) s2 += d[i] * d[i];
          const r = Math.sqrt(s2 / 512);
          onLevel?.(Math.min(1, r / 0.1), r > thr);
        }
        chunks.push(d);
        onChunk?.(d);
        if (rms > thr) { if (!started) started = true; lastVoice = now; }
        // garde ~0,5 s avant la parole
        if (!started && chunks.length > 4) chunks.shift();
        if (started && now - lastVoice > silenceMs) finish(true);
        else if (!started && now - t0 > waitMs) finish(false);
        else if (now - t0 > maxMs) finish(true);
      };
    } catch (e) {
      finished = true;
      resolveDone(Promise.reject(new Error(e?.name === 'NotAllowedError' ? 'Accès au micro refusé. Autorisez-le dans Paramètres Windows ▸ Confidentialité ▸ Microphone.' : e?.name === 'NotFoundError' ? 'Aucun micro détecté.' : String(e?.message || e))));
    }
  })();

  return { stop: () => { started = true; finish(true); }, cancel: () => finish(false), done, snapshot: () => (started ? concat() : null), get speaking() { return started; } };
}

/** Transcrit les échantillons (16 kHz mono) en texte, localement. */
export async function transcribe(samples) {
  if (!samples || samples.length < 4000) return '';
  const r = await desk.stt.transcribe(voiceModel(), samples);
  if (r.error) throw new Error(r.error);
  return (r.text || '').trim();
}

/** Repli navigateur (version web) : reconnaissance du navigateur. */
export function browserRecognize({ onLevel } = {}) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new SR(); rec.lang = 'fr-FR'; rec.interimResults = false; rec.maxAlternatives = 1;
  let res, rej; const done = new Promise((a, b) => { res = a; rej = b; });
  rec.onresult = (e) => res(e.results[0][0].transcript);
  rec.onerror = (e) => (e.error === 'no-speech' ? res('') : rej(new Error(e.error)));
  rec.onend = () => res('');
  rec.start(); onLevel?.(0.4);
  return { stop: () => rec.stop(), cancel: () => { rec.abort(); res(''); }, done };
}

// ---------- Synthèse vocale ----------
let voicesCache = [];
function loadVoices() { voicesCache = window.speechSynthesis?.getVoices() || []; return voicesCache; }
if (typeof window !== 'undefined' && window.speechSynthesis) { loadVoices(); window.speechSynthesis.onvoiceschanged = loadVoices; }
export const frenchVoices = () => (voicesCache.length ? voicesCache : loadVoices()).filter((v) => /^fr/i.test(v.lang));

export function speakable(md) {
  return (md || '')
    .replace(/_Mode hors ligne[\s\S]*$/m, '')
    .replace(/\*\*|__|`|_/g, '')
    .replace(/[•☐🔁✓✔️🎉✨🔥⏳]/gu, '')
    .replace(/(\d{1,2}):00\b/g, '$1 heures')
    .replace(/(\d{1,2}):(\d{2})\b/g, '$1 heures $2')
    .replace(/\s—\s/g, ', ')
    .replace(/\n+/g, '. ')
    .replace(/\.\s*\./g, '.')
    .trim();
}

export function speak(text, { onEnd } = {}) {
  const synth = window.speechSynthesis;
  const t = speakable(text);
  if (!synth || !t) { onEnd?.(); return () => {}; }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(t.slice(0, 1200));
  const pref = getState().settings.voiceName;
  const fr = frenchVoices();
  u.voice = fr.find((v) => v.name === pref) || fr.find((v) => /natural|online/i.test(v.name)) || fr[0] || null;
  u.lang = u.voice?.lang || 'fr-FR';
  u.rate = 1.05;
  u.onend = () => onEnd?.(); u.onerror = () => onEnd?.();
  synth.speak(u);
  return () => { u.onend = null; synth.cancel(); };
}
export const stopSpeaking = () => window.speechSynthesis?.cancel();
