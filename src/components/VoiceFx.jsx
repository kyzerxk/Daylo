import React, { useEffect, useLayoutEffect, useRef } from 'react';

/** Petit « bus » de niveaux micro : listen() pousse, l'onde dessine. */
export function createLevelBus() {
  const subs = new Set();
  return { push: (l, voiced) => subs.forEach((f) => f(l, voiced)), sub: (f) => { subs.add(f); return () => subs.delete(f); } };
}

/** Onde vocale qui défile de droite à gauche : points pour le silence, barres pour la voix. */
export function VoiceWave({ bus, height = 28 }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const STEP = 6, BAR = 3;
    let samples = [];
    let lastPush = performance.now(), raf;
    const size = () => { const r = cv.getBoundingClientRect(); cv.width = Math.round(r.width * dpr); cv.height = Math.round(height * dpr); };
    size();
    const ro = new ResizeObserver(size); ro.observe(cv);
    const off = bus.sub((l, voiced) => {
      const prev = samples[samples.length - 1];
      const v = voiced ? Math.max(0.12, Math.min(1, prev && prev.v ? prev.l * 0.35 + l * 0.65 : l)) : 0;
      samples.push({ l: v, v: !!voiced, t: performance.now() });
      const max = Math.ceil(cv.width / dpr / STEP) + 2;
      if (samples.length > max) samples = samples.slice(-max);
      lastPush = performance.now();
    });
    const draw = () => {
      const W = cv.width / dpr, H = height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const color = getComputedStyle(cv).color;
      ctx.fillStyle = color;
      // léger glissement entre deux échantillons pour un défilement fluide
      const slide = Math.min(1, (performance.now() - lastPush) / 33) * STEP;
      for (let i = samples.length - 1, k = 0; i >= 0; i--, k++) {
        const x = W - 4 - k * STEP - slide + STEP;
        if (x < -STEP) break;
        const s = samples[i];
        const age = Math.min(1, (performance.now() - s.t) / 140);
        if (!s.v) { ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(x, H / 2, 1.3, 0, Math.PI * 2); ctx.fill(); continue; }
        const h = Math.max(6, (4 + s.l * (H - 4)) * (0.55 + 0.45 * age));
        ctx.globalAlpha = 0.95;
        const r = BAR / 2;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x - r, (H - h) / 2, BAR, h, r) : ctx.rect(x - r, (H - h) / 2, BAR, h);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { off(); ro.disconnect(); cancelAnimationFrame(raf); };
  }, [bus, height]);
  return <canvas ref={ref} className="voice-wave" style={{ height }} />;
}

/** Texte dicté : les nouveaux mots apparaissent en fondu, comme dans l'app Claude. */
export function LiveText({ text, placeholder }) {
  const prev = useRef([]);
  const words = (text || '').split(/\s+/).filter(Boolean);
  const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  let stable = 0;
  while (stable < words.length && stable < prev.current.length && norm(words[stable]) === norm(prev.current[stable])) stable++;
  useLayoutEffect(() => { prev.current = words; });
  if (!words.length) return <div className="live-text empty">{placeholder}</div>;
  return (
    <div className="live-text">
      {words.map((w, i) => (
        <span key={i >= stable ? i + ':' + w : i} className={i >= stable ? 'lw lw-new' : 'lw'} style={i >= stable ? { animationDelay: `${(i - stable) * 55}ms` } : undefined}>{w} </span>
      ))}
    </div>
  );
}

/** Ajoute un fondu mot à mot à du HTML (réponses de Lumi). */
export function animateWords(html) {
  let i = 0;
  return html.replace(/(^|>)([^<]+)/g, (m, a, txt) => a + txt.replace(/(\S+)/g, (w) => `<span class="aw" style="animation-delay:${Math.min(i++ * 22, 1800)}ms">${w}</span>`));
}
