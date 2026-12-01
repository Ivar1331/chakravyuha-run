// Chakravyuha Run — built 2026-12-01 from c2parts. three.js r149 (MIT).
import * as THREE from "three";
import { GLTFLoader } from "./vendor/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/jsm/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "./vendor/jsm/utils/SkeletonUtils.js";
const BUILD = "1796121738";
/* =====================================================================
   Chakravyuha Run — game engine (KiddyMaitri)
   A 3D runner through the seven rings of the Chakravyuha. The hero runs by himself;
   swipe to change lanes and jump, pick a path at forks, and answer a guardian's puzzle
   at every gate. One clock for the whole game: right answers add time, wrong ones take it.
   Uses three.js (js/vendor/three.min.js, MIT licence). Words and puzzles live in js/i18n.js.
   ===================================================================== */
"use strict";
(() => {
const LANGS = ["en", "hi", "or"];
const LANG_GLYPH = { en: "A", hi: "अ", or: "ଅ" };
const STORE_KEY = "chakravyuha-v2";
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
const TEST = /test/.test(location.search);
// ------------------------------------------------------------ helpers
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => toHex(a.map((v, i) => v + (b[i] - v) * t));
const darker = (h, f = .72) => toHex(hex(h).map((v) => v * f));
const SVGNS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};
const icon = (id, color) => `<svg viewBox="0 0 24 24" aria-hidden="true"${color ? ` style="color:${color};fill:${color}"` : ""}><use href="#${id}"/></svg>`;
const segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const graphemes = (s) => (segmenter ? [...segmenter.segment(s)].map((x) => x.segment) : Array.from(s));

// fair random numbers from the browser's crypto source (no bias: values that would skew the result are thrown away)
function fairInt(n) {
  const c = window.crypto || window.msCrypto;
  if (!c || !c.getRandomValues) return Math.floor(Math.random() * n);
  const buf = new Uint32Array(1), lim = Math.floor(0x100000000 / n) * n;
  do c.getRandomValues(buf); while (buf[0] >= lim);
  return buf[0] % n;
}
const fairShuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = fairInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sleepRaw = (ms) => new Promise((r) => setTimeout(r, ms));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const lerp = (a, b, k) => a + (b - a) * k;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
// ------------------------------------------------------------ storage and settings
const store = {
  load() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } },
  save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ lang: S.lang, sound: audio.on, hero: S.hero, level: S.level, seen: S.seen, scores: S.scores, name: S.name, hd: typeof R !== "undefined" && R.hd })); }
    catch { /* private mode */ }
  },
};
const saved = store.load();
const browserLang = (navigator.language || "en").slice(0, 2);
const S = {
  lang: LANGS.includes(saved.lang) ? saved.lang : (browserLang === "hi" || browserLang === "or" ? browserLang : "en"),
  hero: HEROES.some((h) => h.key === saved.hero) ? saved.hero : "abhimanyu",
  level: LEVELS.some((l) => l.key === saved.level) ? saved.level : "easy",
  seen: !!saved.seen,
  name: typeof saved.name === "string" ? saved.name.slice(0, 14) : "",
  scores: Array.isArray(saved.scores) ? saved.scores.filter((s) => s && typeof s.score === "number").slice(0, 20) : [],
  mode: "loading",
};
const t = (key, vars) => {
  let s = UI[S.lang][key] ?? UI.en[key] ?? key;
  if (typeof s === "string" && vars) s = s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
  return s;
};
const li = () => LANGS.indexOf(S.lang);
const L3 = (arr, vars) => { let s = (Array.isArray(arr) ? arr[li()] || arr[0] : String(arr)); if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ""); return s; };
const nm = (o) => L3(o.name);
const HERO = () => HEROES.find((h) => h.key === S.hero);
const LEVEL = () => LEVELS.find((l) => l.key === S.level);
const nf = (n) => Math.round(n).toLocaleString("en-IN");
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* not supported */ } };

const audio = {
  ctx: null, out: null, noiseBuf: null, on: saved.sound !== false, lastTick: 0, music: null,
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      this.out = this.ctx.createGain(); this.out.gain.value = .9;
      this.out.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, len);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  },
  // one note: optional pitch slide and vibrato
  tone(f, at, dur, o = {}) {
    const c = this.ctx, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(f, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + dur);
    if (o.vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib; lg.gain.value = f * .04; l.connect(lg).connect(osc.frequency); l.start(at); l.stop(at + dur + .05);
    }
    const v = o.vol ?? .18;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + (o.atk ?? .01));
    g.gain.exponentialRampToValueAtTime(.0008, at + dur);
    osc.connect(g).connect(this.out); osc.start(at); osc.stop(at + dur + .05);
  },
  // filtered noise: whooshes, splashes, swishes
  noise(at, dur, o = {}) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noiseBuf;
    f.type = o.type || "bandpass"; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.f || 1200, at);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, at + dur);
    const v = o.vol ?? .15;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + (o.atk ?? .02));
    g.gain.exponentialRampToValueAtTime(.0008, at + dur);
    src.connect(f).connect(g).connect(this.out); src.start(at, Math.random() * .5); src.stop(at + dur + .05);
  },
  seq(notes, step, o = {}) {
    const t0 = this.ctx.currentTime + .01;
    notes.forEach((f, i) => f && this.tone(f, t0 + i * step, o.len || step * 1.7, o));
  },
  // a drum hit: a pitched thump plus a slap of noise
  drum(at, f = 110, vol = .3, slap = .08) {
    this.tone(f * 1.6, at, .22, { to: f * .6, vol });
    this.noise(at, .07, { f: 1800, vol: slap, q: .9 });
  },
  // a conch shell (shankh): a long, swelling horn
  conch(at, dur = 1.6, f = 233) {
    const c = this.ctx;
    [1, 2, 3, 4].forEach((h, i) => {
      const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
      o.type = i ? "sine" : "sawtooth"; o.frequency.setValueAtTime(f * h * .97, at); o.frequency.linearRampToValueAtTime(f * h, at + .35);
      fl.type = "lowpass"; fl.frequency.value = 1800;
      const v = [.07, .08, .04, .02][i];
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + .45); g.gain.setValueAtTime(v, at + dur - .5); g.gain.exponentialRampToValueAtTime(.0008, at + dur);
      o.connect(fl).connect(g).connect(this.out); o.start(at); o.stop(at + dur + .05);
    });
    this.noise(at, dur, { f: 900, q: 4, vol: .02, atk: .4 });
  },
  // a short human voice: a buzzy throat sound shaped by mouth formants (hup! hah! oof!)
  vox(at, dur, f0, f1, forms, vol = .12, breath = .3) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), mix = c.createGain();
    o.type = "sawtooth"; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const jit = c.createOscillator(), jg = c.createGain(); jit.frequency.value = 23; jg.gain.value = f0 * .015; jit.connect(jg).connect(o.frequency);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .025); g.gain.setValueAtTime(vol, at + dur * .55); g.gain.exponentialRampToValueAtTime(.0008, at + dur);
    o.connect(g);
    forms.forEach(([F, q, a]) => { const bp = c.createBiquadFilter(), fg = c.createGain(); bp.type = "bandpass"; bp.frequency.value = F; bp.Q.value = q; fg.gain.value = a; g.connect(bp).connect(fg).connect(mix); });
    mix.connect(this.out);
    o.start(at); o.stop(at + dur + .05); jit.start(at); jit.stop(at + dur + .05);
    // breath: an "h" before the vowel and air through it
    this.noise(at - .03, .07, { f: forms[1][0], q: 1.2, vol: breath * vol * 1.4, atk: .02 });
    this.noise(at, dur, { f: forms[0][0] * 2, q: .8, vol: breath * vol * .5 });
  },
  // footsteps that sound like the ground of each world
  step(at, surf, o = {}) {
    const v = (o.heavy ? 1.9 : 1) * (o.fast ? .8 : 1), r = Math.random();
    this.tone(o.heavy ? 95 : 120 + r * 30, at, o.heavy ? .16 : .07, { to: 45, vol: .11 * v });          // the body weight
    if (o.wall) { this.noise(at, .04, { f: 1600 + r * 500, q: 1.4, vol: .09 * v }); return; }
    switch (surf) {
      case "desert": this.noise(at, .11, { f: 3800 + r * 800, type: "highpass", vol: .05 * v, atk: .01 }); this.noise(at, .07, { f: 600, vol: .05 * v }); break;  // sand crunch
      case "river": this.noise(at, .05, { f: 1900 + r * 600, q: 2, vol: .06 * v }); if (r < .35) this.noise(at + .02, .14, { f: 2600, to: 900, q: 3, vol: .035 * v }); break;  // wet stone, small splash
      case "gold": case "celestial": this.noise(at, .03, { f: 3200 + r * 600, q: 2.5, vol: .07 * v }); this.tone(surf === "gold" ? 1760 + r * 200 : 2637 + r * 300, at, .12, { vol: .012 * v }); break;  // polished marble
      case "fire": this.noise(at, .04, { f: 2300 + r * 400, q: 2, vol: .07 * v }); if (r < .3) this.noise(at + .03, .25, { f: 5000, type: "highpass", vol: .025 * v }); break;  // hot rock, sizzle
      default: this.noise(at, .06, { f: 450 + r * 250, q: 1.1, vol: .1 * v }); this.noise(at + .01, .05, { f: 2200 + r * 800, q: 1.5, vol: .03 * v }); break;  // soft earth and leaves
    }
  },
  play(name, arg = 0) {
    if (!this.on) return;
    this.ensure(); if (!this.ctx) return;
    const now = this.ctx.currentTime + .01;
    switch (name) {
      case "click": this.tone(620, now, .05, { vol: .09 }); this.noise(now, .03, { f: 4000, vol: .04 }); break;
      case "select": this.seq([700, 1050], .06, { vol: .12 }); break;
      case "lang": this.seq([784, 988, 1175, 1568], .06, { vol: .09 }); break;
      case "page": this.noise(now, .16, { f: 1800, to: 5000, vol: .08, type: "highpass" }); break;
      case "lane": this.noise(now, .12, { f: 900, to: 2600, vol: .07, q: 1 }); break;
      case "jump": this.noise(now, .25, { f: 500, to: 2500, vol: .09 }); this.tone(330, now, .2, { to: 660, vol: .05, type: "triangle" }); break;
      case "land": this.noise(now, .1, { f: 300, vol: .12 }); this.tone(80, now, .2, { to: 40, vol: .18 }); break;
      case "coin": this.tone(1568 + arg * 40, now, .09, { type: "square", vol: .035 }); this.tone(2093 + arg * 50, now + .06, .18, { type: "triangle", vol: .08 }); break;
      case "lotus": this.seq([1047, 1319, 1568, 2093], .05, { type: "triangle", vol: .09 }); this.tone(2637, now + .2, .5, { vol: .03, vib: 6 }); break;
      case "gem": this.seq([1319, 1760, 2349, 2637], .045, { type: "sine", vol: .1 }); break;
      case "step": this.step(now, arg && arg.surf, arg || {}); break;
      case "swish": this.noise(now, .16, { f: 700, to: 2400, vol: .06, q: .9 }); this.noise(now + .02, .1, { f: 4000, type: "highpass", vol: .02 }); break;
      case "breath": { const a = arg || {}, v = a.hard ? .045 : .028; this.noise(now, a.k ? .2 : .13, { f: a.k ? 1300 : 1700, q: 1.3, vol: v, atk: .04 }); break; }
      case "draw": this.noise(now, .3, { f: 900, to: 1600, q: 6, vol: .04, atk: .2 }); this.tone(160, now, .3, { to: 210, type: "sawtooth", vol: .012, atk: .25 }); break;  // bowstring creak
      case "twang": this.tone(196, now, .35, { to: 180, type: "triangle", vol: .12 }); this.tone(392, now, .2, { vol: .05 }); this.noise(now, .03, { f: 3000, vol: .08 }); this.noise(now + .03, .3, { f: 3200, to: 800, vol: .07, q: 2 }); break;
      case "voice": {
        const V = {
          hup: [.13, 250, 300, [[650, 6, 1], [1200, 8, .7], [2600, 9, .25]]],
          hah: [.17, 270, 220, [[750, 6, 1], [1150, 8, .7], [2550, 9, .25]]],
          haa: [.5, 230, 290, [[760, 6, 1], [1100, 8, .8], [2500, 9, .3]], .16],
          oof: [.2, 210, 150, [[330, 6, 1], [800, 8, .5], [2300, 9, .1]], .14],
          aah: [.6, 330, 210, [[780, 5, 1], [1250, 7, .8], [2600, 9, .35]], .12, .5],
          yes: [.16, 240, 300, [[520, 6, 1], [1850, 8, .7], [2550, 9, .3]], .08],
        }[arg]; if (!V) break;
        this.vox(now, V[0], V[1] * (.95 + Math.random() * .1), V[2], V[3], V[4] ?? .12, V[5] ?? .3); break;
      }
      case "hit":
        this.tone(140, now, .3, { to: 50, vol: .4 }); this.noise(now, .25, { f: 500, to: 150, vol: .3, q: .6 });
        this.tone(400, now + .05, .25, { to: 200, type: "triangle", vol: .08, vib: 10 });
        break;
      case "drum": this.drum(now, arg || 110, .3); break;
      case "dhol": [0, .18, .27, .45].forEach((d, i) => this.drum(now + d, i % 2 ? 160 : 75, i % 2 ? .18 : .35)); break;
      case "conch": this.conch(now, arg || 1.8); break;
      case "talk": this.tone(arg || 300, now, .05, { type: "triangle", vol: .035 }); break;
      case "gong": this.tone(110, now, 2.2, { vol: .3 }); this.tone(167, now, 1.8, { vol: .12 }); this.tone(277, now, 1.2, { vol: .06, vib: 4 }); break;
      case "correct": // a temple bell and a rising veena run
        this.tone(1760, now, 1.4, { vol: .09 }); this.tone(2637, now, 1, { vol: .04 });
        this.seq([587, 740, 880, 1175, 1480], .06, { type: "triangle", vol: .12 });
        break;
      case "wrong": this.tone(196, now, .5, { type: "sawtooth", vol: .06, to: 150 }); this.tone(98, now, .7, { vol: .25 }); this.noise(now, .2, { f: 300, vol: .08 }); break;
      case "door":
        this.noise(now, 1.2, { f: 180, to: 90, vol: .25, q: .5, type: "lowpass", atk: .2 });
        this.tone(80, now, 1.1, { to: 55, vol: .18, atk: .2 });
        this.tone(520, now + .1, .5, { to: 380, type: "sawtooth", vol: .015, vib: 20 }); // creak
        break;
      case "tick": this.tone(arg ? 1300 : 900, now, .05, { type: "square", vol: .05 }); break;
      case "fork": this.noise(now, .6, { f: 2000, to: 300, vol: .08, q: 3 }); this.tone(880, now, .4, { to: 440, vol: .05 }); break;
      case "power": this.tone(300, now, .6, { to: 1200, vol: .1, type: "triangle" }); this.seq([0, 0, 0, 1319, 1760, 2349], .06, { vol: .1 }); this.noise(now, .6, { f: 1000, to: 6000, vol: .05 }); break;
      case "freeze": this.seq([2637, 2349, 2093, 1760, 2093, 2637], .05, { vol: .06 }); this.noise(now, .8, { f: 6000, vol: .04, type: "highpass" }); break;
      case "whoosh": this.noise(now, .5, { f: 300, to: 3000, vol: .12, q: .8 }); break;
      case "timeup": this.tone(110, now, 2, { vol: .3 }); [523, 466, 415, 349].forEach((f, i) => this.tone(f, now + .2 + i * .25, .35, { type: "triangle", vol: .1 })); break;
      case "victory":
        this.conch(now, 1.6);
        [0, .2, .4, .5, .7, .9, 1, 1.1].forEach((d, i) => this.drum(now + 1.4 + d, i % 3 ? 160 : 80, .3));
        this.seq([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 523, 659, 784, 1047, 0, 784, 1047, 1319], .12, { type: "triangle", vol: .14, len: .3 });
        break;
      case "ring": this.conch(now, 1.3, 262); [0, .15, .3, .38, .45].forEach((d, i) => this.drum(now + .9 + d, i === 4 ? 70 : 140, .25)); break;
      case "count": this.drum(now, arg ? 70 : 130, .35); break;
      case "slide": this.noise(now, .45, { f: 1200, to: 300, vol: .1, q: .7 }); break;
      case "vault": this.noise(now, .2, { f: 600, to: 2200, vol: .08 }); this.drum(now + .12, 140, .15); break;
      case "arrow": this.noise(now, .18, { f: 2500, to: 600, vol: .1, q: 2 }); this.tone(900, now, .08, { to: 300, type: "triangle", vol: .05 }); break;
      case "totem": this.tone(90, now, .5, { to: 40, vol: .3 }); this.noise(now, .5, { f: 800, to: 120, vol: .22, q: .6 }); this.seq([0, 0, 1319, 1760], .05, { vol: .06 }); break;
      case "smash": this.noise(now, .35, { f: 700, to: 150, vol: .25, q: .5 }); this.tone(110, now, .3, { to: 60, vol: .2 }); break;
      case "wallrun": this.noise(now, .6, { f: 400, to: 1600, vol: .08, q: 1.5 }); this.seq([523, 659, 784], .07, { type: "triangle", vol: .07 }); break;
      case "ready": this.seq([784, 1175, 1568, 2349], .07, { type: "triangle", vol: .09 }); this.tone(3136, now + .28, .6, { vol: .03, vib: 6 }); break;
      case "question": this.tone(220, now, 1, { vol: .14 }); this.tone(330, now, .9, { vol: .06 }); this.noise(now, .8, { f: 3000, to: 800, vol: .03 }); break;
      case "portal": this.seq([523, 659, 784, 1047, 1319, 1568, 2093], .07, { type: "triangle", vol: .09 }); this.noise(now, 1.6, { f: 2000, to: 8000, vol: .04, type: "highpass" }); break;
      case "fall": this.tone(600, now, 1.1, { to: 80, type: "triangle", vol: .12 }); this.noise(now, 1, { f: 1500, to: 200, vol: .08 }); break;
      case "caught": this.tone(70, now, 1.2, { to: 40, vol: .35, type: "sawtooth" }); this.noise(now, 1.2, { f: 300, to: 80, vol: .25, q: .4 }); break;
      case "revive": this.tone(300, now, .8, { to: 1200, vol: .1, type: "triangle" }); this.seq([0, 0, 784, 1047, 1568], .07, { vol: .09 }); break;
      case "growl": this.tone(65, now, .9, { to: 45, vol: .3, type: "sawtooth", vib: 9 }); this.noise(now, .9, { f: 260, to: 120, vol: .22, q: .8 }); break;
    }
  },
  // background music while running: a tanpura drone and a tabla-like beat that speeds up every ring
  startMusic(ring = 1) {
    if (!this.on) return;
    this.ensure(); if (!this.ctx) return;
    this.stopMusic();
    const c = this.ctx, m = { nodes: [], bpm: 92 + ring * 8, next: c.currentTime + .1, beat: 0, gain: c.createGain() };
    m.gain.gain.value = 0; m.gain.gain.linearRampToValueAtTime(1, c.currentTime + 1.2);
    m.gain.connect(this.out);
    const root = 130.8;                       // Sa (C3)
    [[root, .025], [root * 1.5, .018], [root * 2, .014], [root * .5, .03]].forEach(([f, v]) => {
      const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
      o.type = "sawtooth"; o.frequency.value = f; fl.type = "lowpass"; fl.frequency.value = 700; fl.Q.value = 3;
      lfo.frequency.value = .2 + Math.random() * .3; lg.gain.value = 300; lfo.connect(lg).connect(fl.frequency);
      g.gain.value = v; o.connect(fl).connect(g).connect(m.gain); o.start(); lfo.start();
      m.nodes.push(o, lfo);
    });
    const PAT = [[1, 70, .22], [0], [1, 180, .1], [1, 180, .08], [1, 90, .18], [0], [1, 200, .1], [0]];
    m.timer = setInterval(() => {
      if (!this.ctx) return;
      const spb = 60 / m.bpm / 2;
      while (m.next < this.ctx.currentTime + .25) {
        const p = PAT[m.beat % PAT.length];
        if (p[0]) { const at = m.next; this.tone(p[1] * 1.6, at, .18, { to: p[1] * .6, vol: p[2] }); this.noise(at, .05, { f: p[1] > 150 ? 3500 : 1500, vol: p[2] * .35, q: 1.5 }); }
        m.next += spb; m.beat++;
      }
    }, 80);
    this.music = m;
  },
  stopMusic() {
    const m = this.music; if (!m) return;
    clearInterval(m.timer);
    try { m.gain.gain.cancelScheduledValues(this.ctx.currentTime); m.gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + .4); } catch { /* closed */ }
    setTimeout(() => m.nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } }), 500);
    this.music = null;
  },
};

// ================================================================ TOLO THE SUNFLOWER
let toloUid = 0;
function toloSVG() {
  const u = "t" + (++toloUid);
  const petals = (n, r, rx, ry, fill, off) => Array.from({ length: n }, (_, i) =>
    `<ellipse cx="0" cy="${-r}" rx="${rx}" ry="${ry}" fill="${fill}" transform="rotate(${(i * 360) / n + off})"/>`).join("");
  const eye = (sx) => `
    <g transform="translate(${sx * 10.5},-5)">
      <g class="eye-open">
        <ellipse class="eye-white" rx="7.2" ry="8.4" fill="#fff"/>
        <g class="pupil"><circle r="4.4" fill="#22130A"/><circle cx="-1.5" cy="-1.9" r="1.6" fill="#fff"/></g>
        <ellipse class="lid" rx="7.8" ry="9" fill="#8B5631" style="transform-origin:0px -9px"/>
        <path d="M${sx * 4.6} -7.4 l${sx * 3.4} -3 M${sx * 6.6} -4.6 l${sx * 3.6} -1.6" stroke="#22130A" stroke-width="1.8" stroke-linecap="round"/>
      </g>
      <path class="eye-happy" d="M-6.5 1.5 Q0 -7 6.5 1.5" stroke="#22130A" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path class="brow" d="${sx < 0 ? "M-6 -13 L5 -16.5" : "M-5 -16.5 L6 -13"}" stroke="#22130A" stroke-width="2.4" stroke-linecap="round"/>
    </g>`;
  const spark = (x, y, s) => `<path class="spark" transform="translate(${x},${y}) scale(${s})" d="M0 -10 L2.6 -2.6 L10 0 L2.6 2.6 L0 10 L-2.6 2.6 L-10 0 L-2.6 -2.6Z" fill="#FFC23A" stroke="#E69A0E" stroke-width="1.2"/>`;
  return `<svg class="tolo" viewBox="-66 -72 132 196" aria-hidden="true">
  <defs>
    <radialGradient id="pg${u}" cx="50%" cy="90%" r="85%"><stop offset="0" stop-color="#FFE68A"/><stop offset="1" stop-color="#FFB524"/></radialGradient>
    <radialGradient id="fg${u}" cx="42%" cy="34%" r="72%"><stop offset="0" stop-color="#B07240"/><stop offset="1" stop-color="#6C3D1D"/></radialGradient>
    <pattern id="sd${u}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="1.5" cy="1.5" r="1" fill="#4E2A12" opacity=".45"/><circle cx="4.5" cy="4.5" r=".9" fill="#D69A5E" opacity=".35"/></pattern>
  </defs>
  <ellipse cx="0" cy="116" rx="30" ry="5.5" fill="rgba(28,51,38,.16)"/>
  <g transform="translate(0,114)"><g class="t-body"><g transform="translate(0,-114)">
    <path d="M0 26 C 3 58, -4 86, 0 114" stroke="#3E8A4F" stroke-width="7" fill="none" stroke-linecap="round"/>
    <g transform="translate(-1,76)"><g class="leaf-l"><path d="M0 0 C -9 -15, -32 -14, -40 -3 C -29 7, -10 8, 0 0Z" fill="#4FA35F"/><path d="M-2 -1 C -14 -5, -26 -5, -36 -3" stroke="#3A7E48" stroke-width="1.6" fill="none" stroke-linecap="round"/></g></g>
    <g transform="translate(1,94)"><g class="leaf-r"><path d="M0 0 C 9 -15, 32 -14, 40 -3 C 29 7, 10 8, 0 0Z" fill="#5DB36B"/><path d="M2 -1 C 14 -5, 26 -5, 36 -3" stroke="#3A7E48" stroke-width="1.6" fill="none" stroke-linecap="round"/></g></g>
    <g class="t-head">
      <g class="t-petals">
        ${petals(14, 41, 10.5, 21, "#EE9A10", 360 / 28)}
        ${petals(14, 39, 9.5, 20, `url(#pg${u})`, 0)}
      </g>
      <circle r="30.5" fill="url(#fg${u})"/>
      <circle r="30.5" fill="url(#sd${u})"/>
      <circle r="30.5" fill="none" stroke="#4E2A12" stroke-width="1.4" opacity=".55"/>
      <ellipse cx="-18.5" cy="8.5" rx="6" ry="3.8" fill="#FF8FA3" opacity=".85"/>
      <ellipse cx="18.5" cy="8.5" rx="6" ry="3.8" fill="#FF8FA3" opacity=".85"/>
      ${eye(-1)}${eye(1)}
      <path class="m-smile" d="M-8.5 11 Q0 20 8.5 11" stroke="#22130A" stroke-width="3" fill="none" stroke-linecap="round"/>
      <g class="m-open"><path d="M-9.5 9.5 Q0 25 9.5 9.5Z" fill="#3A170A"/><path d="M-5 16 Q0 21.5 5 16 Q0 13.5 -5 16Z" fill="#FF7E8E"/></g>
      <ellipse class="m-o" cx="0" cy="14.5" rx="3.8" ry="4.6" fill="#3A170A"/>
      <g transform="translate(25,-31) rotate(24)"><path d="M0 0 L-12 -7.5 Q-14 0 -12 7.5Z" fill="#FF7FA6"/><path d="M0 0 L12 -7.5 Q14 0 12 7.5Z" fill="#FF7FA6"/><circle r="3.6" fill="#F2537F"/></g>
      ${spark(-50, -44, .9)}${spark(52, -18, .7)}${spark(42, -60, .6)}
    </g>
  </g></g></g>
</svg>`;
}

class Tolo {
  constructor(host) {
    host.innerHTML = toloSVG();
    this.svg = host.firstElementChild;
    this.eyes = $$(".eye-white", this.svg);
    this.pupils = $$(".pupil", this.svg);
    this.mood = "idle"; this.until = 0; this.cls = "";
  }
  react(mood, ms = 1600) { this.mood = mood; this.until = ms === Infinity ? Infinity : performance.now() + ms; }
  update(now, look, talking) {
    if (this.mood !== "idle" && now > this.until) this.mood = "idle";
    const cls = `tolo ${this.mood}${talking && this.mood !== "cheer" ? " talk" : ""}`;
    if (cls !== this.cls) { this.svg.setAttribute("class", cls); this.cls = cls; }
    if (!this.svg.isConnected || !this.svg.getClientRects().length) return;
    this.eyes.forEach((e, i) => {
      let px = 0, py = 0;
      if (this.mood === "think") { px = 1.8; py = -2.4; }
      else if (look) {
        const r = e.getBoundingClientRect();
        const dx = look[0] - (r.left + r.width / 2), dy = look[1] - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) * 2.6;
        px = (dx / d) * k; py = (dy / d) * k;
      }
      this.pupils[i].setAttribute("transform", `translate(${px.toFixed(2)},${py.toFixed(2)})`);
    });
  }
}

class Speech {
  constructor(el) { this.el = el; this.full = ""; this.g = []; this.n = 0; }
  say(s, force) {
    if (s === this.full && !force) return;
    this.full = s; this.g = graphemes(s); this.n = 0; this.el.textContent = "";
    live.textContent = s;
  }
  tick(dt) {
    if (this.n >= this.g.length) return;
    const before = Math.floor(this.n);
    this.n = Math.min(this.g.length, this.n + dt * .07);
    if (Math.floor(this.n) !== before) this.el.textContent = this.g.slice(0, Math.floor(this.n)).join("");
  }
  get talking() { return this.n < this.g.length; }
  finish() { this.n = this.g.length; this.el.textContent = this.full; }
}

// ================================================================ FX (confetti, petals, fireworks)
const FX = {
  cv: $("#fx"), parts: [], running: false, last: 0,
  resize() {
    const d = Math.min(2, devicePixelRatio || 1);
    this.dpr = d; this.cv.width = innerWidth * d; this.cv.height = innerHeight * d;
    this.ctx = this.cv.getContext("2d");
  },
  add(p) { if (this.parts.length < 900) this.parts.push(p); if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame((t) => this.loop(t)); } },
  loop(now) {
    const dt = Math.min(3, (now - this.last) / 16.67); this.last = now;
    const c = this.ctx, d = this.dpr;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of this.parts) {
      p.vy += p.g * dt; p.vx *= Math.pow(p.drag, dt); p.vy *= Math.pow(p.drag, dt);
      if (p.sway) p.vx += Math.sin((p.age + p.seed) * .06) * p.sway * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.age += dt;
      const a = p.age > p.life - 20 ? Math.max(0, (p.life - p.age) / 20) : 1;
      c.save(); c.globalAlpha = a; c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.color;
      const s = p.size;
      if (p.shape === "rect") { c.scale(Math.cos(p.age * .2 + p.seed), 1); c.fillRect(-s / 2, -s * .3, s, s * .6); }
      else if (p.shape === "circle") { c.beginPath(); c.arc(0, 0, s * .4, 0, 7); c.fill(); }
      else if (p.shape === "star") { starPath(c, s * .7); c.fill(); }
      else if (p.shape === "petal") {
        c.scale(1, Math.abs(Math.cos(p.age * .12 + p.seed)) * .6 + .4);
        c.beginPath(); c.ellipse(0, 0, s * .45, s * 1.05, 0, 0, 7); c.fill();
        c.fillStyle = "rgba(230,140,10,.55)"; c.fillRect(-.8, -s * .8, 1.6, s * 1.6);
      } else if (p.shape === "spark") { c.beginPath(); c.arc(0, 0, s * .35 * a + .5, 0, 7); c.fill(); }
      c.restore();
    }
    this.parts = this.parts.filter((p) => p.age < p.life && p.y < innerHeight + 60);
    if (this.parts.length) requestAnimationFrame((t) => this.loop(t));
    else { this.running = false; c.clearRect(0, 0, innerWidth, innerHeight); }
  },
};
function starPath(c, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * .46 : r, a = -Math.PI / 2 + i * Math.PI / 5;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
}
const CONFETTI = ["#FFC23A", "#FF8DB2", "#A796FF", "#3CC3A3", "#5FAEFF", "#FF7A59", "#1F5A40"];
const PETALS = ["#FFC23A", "#FFD45C", "#FFB524", "#FFE07A"];
const scaleN = (n) => Math.round(n * (reduceMotion ? .25 : 1));
function particle(x, y, vx, vy, o = {}) {
  return { x, y, vx, vy, g: o.g ?? .3, drag: o.drag ?? .985, rot: rand(0, 6), vr: rand(-.25, .25), size: o.size ?? rand(7, 13),
    color: o.color ?? pick(CONFETTI), shape: o.shape ?? pick(["rect", "rect", "circle", "star", "petal"]),
    life: o.life ?? rand(70, 120), age: 0, seed: rand(0, 100), sway: o.sway || 0 };
}
function burst(x, y, n = 70, power = 11) {
  for (let i = 0; i < scaleN(n); i++) {
    const a = rand(0, Math.PI * 2), sp = rand(power * .35, power);
    FX.add(particle(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 4));
  }
  for (let i = 0; i < scaleN(14); i++) {
    const a = rand(0, Math.PI * 2), sp = rand(2, 6);
    FX.add(particle(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 3, { shape: "petal", color: pick(PETALS), size: rand(9, 14), g: .14, sway: .08 }));
  }
}
function cannons() {
  for (const side of [0, 1]) {
    const x = side ? innerWidth + 10 : -10, y = innerHeight * .9;
    for (let i = 0; i < scaleN(60); i++) {
      const a = (side ? -1 : 1) * rand(.35, .95), sp = rand(16, 27);
      FX.add(particle(x, y, Math.sin(a) * sp, -Math.cos(a) * sp, { g: .38, life: rand(90, 150) }));
    }
  }
}
function petalShower(n = 90) {
  for (let i = 0; i < scaleN(n); i++) {
    FX.add(particle(rand(0, innerWidth), rand(-200, -10), rand(-1, 1), rand(1.5, 3.5),
      { shape: pick(["petal", "petal", "petal", "star"]), color: pick(PETALS), size: rand(10, 18), g: .03, drag: .995, sway: .05, life: rand(260, 380) }));
  }
}
function rain(n) {
  for (let i = 0; i < scaleN(n); i++) {
    FX.add(particle(rand(0, innerWidth), rand(-300, -10), rand(-1.5, 1.5), rand(1, 4),
      { g: .045, drag: .995, life: 420, sway: .04, shape: pick(["rect", "rect", "petal", "star", "circle"]) }));
  }
}
function firework(x, y) {
  const col = pick(CONFETTI), n = scaleN(46);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, sp = rand(5.5, 7.5);
    FX.add(particle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, { shape: "spark", color: col, g: .07, drag: .965, size: rand(6, 9), life: rand(55, 75) }));
  }
}
function popup(text, x, y, color) {
  const e = document.createElement("div");
  e.className = "popup"; e.style.left = x + "px"; e.style.top = y + "px"; if (color) e.style.color = color;
  e.textContent = text;
  document.body.appendChild(e);
  setTimeout(() => e.remove(), 1250);
}
function praise(word, sub, isStreak) {
  $$(".praise").forEach((e) => e.remove());
  const e = document.createElement("div");
  e.className = "praise";
  const r = { left: 0, top: 0, width: innerWidth, height: innerHeight * .8 };
  e.style.left = r.left + r.width / 2 + "px"; e.style.top = r.top + r.height * .42 + "px";
  e.innerHTML = `<span class="word${isStreak ? " streak" : ""}">${esc(word)}</span>${sub ? `<span class="sub">${esc(sub)}</span>` : ""}`;
  document.body.appendChild(e);
  setTimeout(() => e.remove(), 1600);
}
function flash(x, y) {
  const e = document.createElement("div");
  e.className = "flash"; e.style.setProperty("--x", x + "px"); e.style.setProperty("--y", y + "px");
  document.body.appendChild(e);
  setTimeout(() => e.remove(), 750);
}


// ================================================================ PUZZLES
// Every puzzle keeps its words in all three languages, so the language can change mid-game.
// tier: 1 (easiest) … 9 (hardest). It grows with the ring and the chosen level.
const CAT_INFO = { maths: { emoji: "🧮", key: "maths" }, riddles: { emoji: "🧩", key: "riddles" }, stories: { emoji: "📜", key: "stories" } };
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const same3 = (s) => [String(s), String(s), String(s)];
// four different number choices around the answer
function numberChoices(ans, spread = 3) {
  const set = new Set([ans]);
  const cands = shuffle([ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10, ans + spread, ans - spread, ans * 2, Math.round(ans / 2), ans + 5, ans - 5]);
  for (const c of cands) { if (set.size >= 4) break; if (c >= 0 && c !== ans && Number.isInteger(c)) set.add(c); }
  let k = 3; while (set.size < 4) set.add(ans + k++);
  return [...set];
}
function finish(cat, text, display, answer, choices) {
  // choices: list of [en,hi,or] (or strings); answer: index 0 before shuffling
  const items = choices.map((c, i) => ({ c: Array.isArray(c) ? c : same3(c), right: i === 0 }));
  shuffle(items);
  return { cat, text, display, options: items.map((x) => x.c), answer: items.findIndex((x) => x.right), hidden: [] };
}
const PZ = {
  used: new Set(),
  reset() { this.used.clear(); },
  maths(tier, heroName) {
    const T = (k) => [UI.en[k], UI.hi[k], UI.or[k]];
    const word = (op, a, b, ans) => {
      const list = WORD_PROBLEMS.filter((w) => w.op === op);
      const w = pick(list);
      const text = w.q.map((s, i) => s.replace("{a}", a).replace("{b}", b).replace("{hero}", heroName[i]));
      return finish("maths", text, "", ans, numberChoices(ans));
    };
    const eq = (shown, ans) => finish("maths", T("solve"), shown, ans, numberChoices(ans));
    const r = Math.random();
    switch (Math.min(9, tier)) {
      case 1: { const a = ri(1, 6), b = ri(1, 4); return eq(`${a} + ${b} = ?`, a + b); }
      case 2: { if (r < .5) { const a = ri(4, 12), b = ri(2, 8); return eq(`${a} + ${b} = ?`, a + b); } const a = ri(6, 15), b = ri(1, 5); return eq(`${a} − ${b} = ?`, a - b); }
      case 3: {
        if (r < .35) { const a = ri(5, 15), b = ri(2, 9); return word(r < .17 ? "+" : "-", a + (r < .17 ? 0 : b), b, r < .17 ? a + b : a); }
        if (r < .7) { const a = ri(11, 40), b = ri(3, 9); return eq(`${a} + ${b} = ?`, a + b); }
        const a = ri(15, 40), b = ri(3, 12); return eq(`${a} − ${b} = ?`, a - b);
      }
      case 4: {
        const a = ri(2, 5), b = ri(2, 10);
        if (r < .35) return word("×", a, b, a * b);
        if (r < .6) { const x = ri(20, 60), y = ri(10, 30); return eq(`${x} + ${y} = ?`, x + y); }
        return eq(`${a} × ${b} = ?`, a * b);
      }
      case 5: {
        const a = ri(3, 10), b = ri(3, 10);
        if (r < .3) return word("÷", a * b, b, a);
        if (r < .55) return eq(`${a * b} ÷ ${b} = ?`, a);
        return eq(`${a} × ${b} = ?`, a * b);
      }
      case 6: {
        const T2 = [UI.en.missing, UI.hi.missing, UI.or.missing];
        if (r < .5) { const a = ri(5, 30), b = ri(3, 25); return finish("maths", T2, `□ + ${b} = ${a + b}`, a, numberChoices(a)); }
        if (r < .8) { const a = ri(2, 9), b = ri(3, 10); return finish("maths", T2, `${a} × □ = ${a * b}`, b, numberChoices(b)); }
        const a = ri(30, 80), b = ri(5, 25); return finish("maths", T2, `${a} − □ = ${a - b}`, b, numberChoices(b));
      }
      case 7: {
        if (r < .35) { const a = ri(3, 9), b = ri(3, 9), c = ri(2, 20); return eq(`${a} × ${b} + ${c} = ?`, a * b + c); }
        if (r < .6) { const a = ri(4, 12), b = ri(6, 12); return word("×", a, b, a * b); }
        const a = ri(2, 6), b = ri(2, 6), c = ri(2, 4); return eq(`(${a} + ${b}) × ${c} = ?`, (a + b) * c);
      }
      case 8: {
        if (r < .35) { const a = ri(11, 25), b = ri(3, 6); return eq(`${a} × ${b} = ?`, a * b); }
        if (r < .65) { const n = ri(4, 13); return eq(`${n} × ${n} = ?`, n * n); }
        const a = ri(120, 480), b = ri(30, 150); return eq(`${a} + ${b} = ?`, a + b);
      }
      default: {
        if (r < .3) { const n = ri(4, 20) * 2; return finish("maths", [`Half of ${n * 2} is?`, `${n * 2} का आधा कितना है?`, `${n * 2}ର ଅଧା କେତେ?`], "", n, numberChoices(n)); }
        if (r < .55) { const n = ri(3, 12) * 4; return finish("maths", [`What is a quarter of ${n}?`, `${n} का एक चौथाई कितना है?`, `${n}ର ଏକ ଚତୁର୍ଥାଂଶ କେତେ?`], "", n / 4, numberChoices(n / 4)); }
        if (r < .8) { const a = ri(6, 12), b = ri(6, 12), c = ri(5, 30); return eq(`${a} × ${b} − ${c} = ?`, a * b - c); }
        const a = ri(300, 900), b = ri(100, 290); return eq(`${a} − ${b} = ?`, a - b);
      }
    }
  },
  riddles(tier) {
    const T = (k) => [UI.en[k], UI.hi[k], UI.or[k]];
    const band = tier <= 3 ? 1 : tier <= 6 ? 2 : 3;
    const r = Math.random();
    // number sequences
    if (r < .3) {
      let seq, ans;
      if (band === 1) { const s = ri(1, 10), d = pick([1, 2, 2, 5, 10]); seq = [0, 1, 2, 3].map((k) => s + k * d); ans = s + 4 * d; }
      else if (band === 2) {
        if (Math.random() < .5) { const s = ri(1, 4); seq = [s, s * 2, s * 4, s * 8]; ans = s * 16; }
        else { const s = ri(40, 60), d = pick([3, 4, 5, 6]); seq = [0, 1, 2, 3].map((k) => s - k * d); ans = s - 4 * d; }
      } else {
        const kind = ri(0, 2);
        if (kind === 0) { seq = [1, 4, 9, 16]; const o = ri(0, 2); seq = [1 + o, 2 + o, 3 + o, 4 + o].map((n) => n * n); ans = (5 + o) * (5 + o); }
        else if (kind === 1) { const a = ri(1, 3); seq = [a, a, a * 2, a * 3]; ans = a * 5; }
        else { const s = ri(1, 5); seq = [s, s + 1, s + 3, s + 6]; ans = s + 10; }
      }
      return finish("riddles", T("next"), seq.join(", ") + ", ?", ans, numberChoices(ans));
    }
    // emoji patterns
    if (r < .5 && band < 3) {
      const sets = [["🔺", "🔵", "⭐"], ["🌞", "🌙", "⭐"], ["🐘", "🦚", "🐅"], ["🪔", "🌸", "🥥"], ["🏹", "🛡️", "🔱"]];
      const [a, b, c] = shuffle(pick(sets).slice());
      const pats = band === 1 ? [[a, b, a, b, a, b], [a, a, b, a, a, b]] : [[a, b, c, a, b, c], [a, b, b, a, b, b], [a, a, b, b, a, a]];
      const p = pick(pats), n = p.length - 1;
      return finish("riddles", T("next"), p.slice(0, n).join(" ") + " ❓", p[n], [p[n], ...[a, b, c].filter((x) => x !== p[n]), "🍉"].slice(0, 4));
    }
    // odd one out
    if (r < .7) {
      const pool = ODD_ONES.filter((o) => o.t <= band);
      const o = pick(pool);
      const shown = shuffle([o.odd, ...shuffle(o.same.slice()).slice(0, 3)]);
      return finish("riddles", T("odd"), shown.join("  "), o.odd, [o.odd, ...shown.filter((x) => x !== o.odd)]);
    }
    return this.fromBank("riddles", RIDDLES, band);
  },
  stories(tier) { return this.fromBank("stories", HISTORY, tier <= 3 ? 1 : tier <= 6 ? 2 : 3); },
  fromBank(cat, bank, band) {
    let pool = bank.filter((q, i) => q.t === band && !this.used.has(cat + i));
    if (!pool.length) pool = bank.filter((q, i) => q.t <= band && !this.used.has(cat + i));
    if (!pool.length) { [...this.used].filter((k) => k.startsWith(cat)).forEach((k) => this.used.delete(k)); pool = bank.filter((q) => q.t <= band); }
    const q = pick(pool);
    this.used.add(cat + bank.indexOf(q));
    return finish(cat, q.q, "", 0, q.a);
  },
  make(cat, tier, heroName) {
    const p = cat === "maths" ? this.maths(tier, heroName) : cat === "riddles" ? this.riddles(tier) : this.stories(tier);
    p.tier = tier;
    return p;
  },
};

// ================================================================ THE 3D ENGINE: renderer, camera, light, sky, assets, sparks
const canvas3d = $("#view");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: (devicePixelRatio || 1) < 2, powerPreference: "high-performance" });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
} catch (e) { renderer = null; }
const MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 1100);
// quality: "auto" adapts to the device, "hd" keeps full sharpness and shadows always
const R = { hd: saved.hd === true, w: 1, h: 1, frames: 0, acc: 0, low: false, slow: 0, fast: 0, grace: 5 };
function setQuality(hd, init) {
  R.hd = hd; const dpr = devicePixelRatio || 1;
  R.maxPr = hd ? Math.min(dpr, 2) : Math.min(dpr, MOBILE ? 1.5 : 1.75);
  R.minPr = hd ? R.maxPr : Math.min(R.maxPr, MOBILE ? .85 : 1);
  R.pr = R.maxPr; R.low = false; R.slow = R.fast = 0; R.grace = 4;
  if (init) return;
  sun.castShadow = true; resize3d();
}
const camera = new THREE.PerspectiveCamera(60, 1, .1, 240);
setQuality(R.hd, true);
if (/lite/.test(location.search)) { R.pr = R.maxPr = R.minPr = .5; }
const scene = new THREE.Scene();
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function resize3d() {
  if (!renderer) return;
  R.w = innerWidth; R.h = innerHeight;
  renderer.setPixelRatio(R.pr);
  renderer.setSize(R.w, R.h, false);
  camera.aspect = R.w / R.h;
  camera.userData.baseFov = camera.aspect < .8 ? 72 : camera.aspect < 1.2 ? 64 : 56;
  camera.fov = camera.userData.baseFov;
  camera.updateProjectionMatrix();
}
// keep it smooth on slow devices: lower the resolution, then drop soft shadows
function perfWatch(dt) {
  if (R.hd) return;
  if (R.grace > 0 || dt > .2) { R.grace -= Math.min(dt, .1); R.frames = 0; R.acc = 0; return; }   // ignore loading, shader warm-up and tab switches
  R.frames++; R.acc += dt;
  if (R.acc < 2) return;
  const avg = R.acc / R.frames; R.frames = 0; R.acc = 0;
  if (avg > 1 / 34) {                         // really struggling, twice in a row: step down gently
    R.fast = 0; if (++R.slow < 2) return; R.slow = 0;
    if (R.pr > R.minPr + .01) { R.pr = Math.max(R.minPr, R.pr - .15); resize3d(); }
    else if (!R.low) { R.low = true; sun.castShadow = false; }
  } else if (avg < 1 / 50) {                  // smooth again: win the quality back
    R.slow = 0; if (++R.fast < 2) return; R.fast = 0;
    if (R.low) { R.low = false; sun.castShadow = true; }
    else if (R.pr < R.maxPr - .01) { R.pr = Math.min(R.maxPr, R.pr + .15); resize3d(); }
  } else R.slow = R.fast = 0;
}

// ------------------------------------------------------------ small painted textures
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding;
  return tx;
}
const TEX = {
  glow: canvasTex(64, 64, (x) => {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.4, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  }),
  smoke: canvasTex(128, 128, (x) => {
    for (let i = 0; i < 14; i++) {
      const cx = 64 + rand(-26, 26), cy = 64 + rand(-26, 26), r = rand(18, 40);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }
  }),
  flame: canvasTex(64, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h * .62, 2, w / 2, h * .62, w / 2);
    g.addColorStop(0, "rgba(255,255,220,1)"); g.addColorStop(.35, "rgba(255,200,60,.95)"); g.addColorStop(.7, "rgba(255,90,20,.6)"); g.addColorStop(1, "rgba(255,60,0,0)");
    x.fillStyle = g; x.beginPath(); x.moveTo(w / 2, 4); x.quadraticCurveTo(w, h * .6, w / 2, h - 4); x.quadraticCurveTo(0, h * .6, w / 2, 4); x.fill();
  }),
  ring: canvasTex(128, 128, (x) => {
    x.strokeStyle = "rgba(255,255,255,1)"; x.lineWidth = 6; x.shadowColor = "#fff"; x.shadowBlur = 14;
    x.beginPath(); x.arc(64, 64, 48, 0, TAU); x.stroke();
  }),
};
const addMat = (color, opacity = 1, map = TEX.glow) => new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity });

// ------------------------------------------------------------ sky, fog and light (colours come from the world)
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sunDir: { value: V3(.25, .55, -1).normalize() }, sunCol: { value: new THREE.Color("#ffd9a0") }, stars: { value: 0 }, t: { value: 0 } },
  vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
  fragmentShader: `uniform vec3 top,mid,bot,sunCol,sunDir; uniform float stars,t; varying vec3 p;
    float h(vec3 q){ return fract(sin(dot(q, vec3(12.9898,78.233,37.719)))*43758.5453); }
    void main(){ float k=p.y; vec3 c = k<0.12? mix(bot,mid,smoothstep(-0.08,0.12,k)) : mix(mid,top,smoothstep(0.12,0.85,k));
      float s = max(0., dot(p, normalize(sunDir))); c += sunCol*(pow(s, 24.)*0.9 + pow(s, 4.)*0.18);
      if (stars > 0.) { vec3 q = floor(p*260.); float r = h(q); float tw = 0.6+0.4*sin(t*2.+r*50.); c += vec3(1.,.95,.85) * step(0.9975, r) * stars * tw * smoothstep(0.05, 0.3, k); }
      gl_FragColor = vec4(c,1.); }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 16), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
const hemi = new THREE.HemisphereLight("#bfe0d2", "#2b2a18", .85); scene.add(hemi);
const sun = new THREE.DirectionalLight("#ffd393", 2.5);
sun.castShadow = !MOBILE || (devicePixelRatio || 1) <= 3;
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 });
if (/lite/.test(location.search)) sun.castShadow = false;
scene.add(sun); scene.add(sun.target);
const fillL = new THREE.DirectionalLight("#7fb6c8", .5); scene.add(fillL);
const heroLight = new THREE.PointLight("#ffd27a", 0, 9, 1.6); scene.add(heroLight);   // aura glow, torches at night
scene.fog = new THREE.FogExp2("#41625a", .02);
function placeSun(at, dir) {         // keep the shadow box around the hero
  sun.position.copy(at).addScaledVector(dir, 40); sun.target.position.copy(at);
  sky.position.set(camera.position.x, 0, camera.position.z);
}

// ------------------------------------------------------------ loading the models and textures
const KIT = {}, TXR = {};
const ASSET_LIST = ["hero", "cliffs", "statue", "props", "plants"];
const TEX_LIST = ["g_jungle", "g_river", "g_desert", "g_fire", "g_fire_e", "g_gold", "g_celestial", "g_celestial_e", "g_soil_n", "g_tile_n", "rock_lava_e"];
let HERO_GLTF = null;
async function loadAssets(onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const total = ASSET_LIST.length + TEX_LIST.length; let done = 0;
  const tick = () => onProgress(++done / total);
  const tl = new THREE.TextureLoader();
  const texJobs = TEX_LIST.map((n) => new Promise((res) => tl.load(`assets/tex/${n}.jpg`, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    if (!/_n$/.test(n)) t.encoding = THREE.sRGBEncoding;
    TXR[n] = t; tick(); res();
  }, undefined, () => { tick(); res(); })));
  // models: .glb files; a base64 copy (.glb.b64.txt) is used where .glb files cannot be served
  const getModel = async (n) => {
    let r = await fetch(`assets/models/${n}.glb?v=${BUILD}`).catch(() => null);
    if (r && r.ok && !/text\/html/.test(r.headers.get("content-type") || "")) return r.arrayBuffer();
    r = await fetch(`assets/models/${n}.glb.b64.txt?v=${BUILD}`);
    const s = atob((await r.text()).trim()), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u.buffer;
  };
  const glbJobs = ASSET_LIST.map(async (n) => {
    const buf = await getModel(n);
    const g = await new Promise((res, rej) => loader.parse(buf, "", res, rej));
    if (n === "hero") HERO_GLTF = g;
    else g.scene.traverse((o) => { if (o.name && o.parent === g.scene) KIT[o.name] = o; });
    tick();
  });
  await Promise.all([...texJobs, ...glbJobs]);
  // leaves and grass: cut-out cards, lit the same on both faces (the back faces are real geometry)
  Object.values(KIT).forEach((root) => root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    o.castShadow = !/Leaves|Grass|Fern|Bush/.test(o.name); o.receiveShadow = true;
    if (/Foliage|Vine/.test(m.name)) { m.alphaTest = .45; m.transparent = false; m.side = THREE.FrontSide; m.vertexColors = true; }
    if (m.map) m.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    m.envMapIntensity = 0;
  }));
}
// each kit piece is wrapped in a group: the node's own transform carries the mesh compression
const wrapKit = (o) => { const g = new THREE.Group(); g.add(o.clone(true)); return g; };

// ------------------------------------------------------------ sparks, dust, smoke (pooled sprites)
const sparks = [];
const SPARK_POOL = [];
function spriteFrom(mat) { const s = SPARK_POOL.pop() || new THREE.Sprite(); s.material = mat; s.visible = true; return s; }
const matCache = {};
const sparkMat = (color, blend = true, map = TEX.glow) => {
  const k = color + blend + map.uuid;
  return (matCache[k] = matCache[k] || new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: blend ? THREE.AdditiveBlending : THREE.NormalBlending }));
};
function sparkle(pos, color, n = 10, power = 3, life = .7, size = .35) {
  for (let i = 0; i < n && sparks.length < 420; i++) {
    const s = spriteFrom(sparkMat(color).clone()); s.position.copy(pos); s.scale.setScalar(size);
    s.userData = { v: V3(rand(-1, 1) * power, rand(.4, 1.5) * power, rand(-1, 1) * power), life, max: life, g: 6, size };
    scene.add(s); sparks.push(s);
  }
}
function dust(pos, color = "#E8D4B0", n = 1, big = 1) {
  for (let i = 0; i < n && sparks.length < 420; i++) {
    const s = spriteFrom(sparkMat(color, false, TEX.smoke).clone()); s.position.copy(pos); s.position.y = .15; s.scale.setScalar(.5 * big);
    s.userData = { v: V3(rand(-.5, .5), rand(.3, .8), rand(.4, 1.6)), life: .6, max: .6, dust: true, op: .5, size: .5 * big };
    scene.add(s); sparks.push(s);
  }
}
function smoke(pos, color = "#120a18", n = 6, size = 1.2, life = 1, up = 1) {
  for (let i = 0; i < n && sparks.length < 420; i++) {
    const s = spriteFrom(sparkMat(color, false, TEX.smoke).clone()); s.position.copy(pos).add(V3(rand(-.4, .4), rand(-.3, .3), rand(-.4, .4)));
    s.scale.setScalar(size * rand(.6, 1)); s.material.rotation = rand(0, TAU);
    s.userData = { v: V3(rand(-.6, .6), rand(.2, 1) * up, rand(-.6, .6)), life, max: life, dust: true, op: .8, size: size * 1.4 };
    scene.add(s); sparks.push(s);
  }
}
function stepSparks(dt) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i], u = s.userData;
    u.life -= dt;
    if (u.life <= 0) { scene.remove(s); s.material.dispose(); SPARK_POOL.push(s); sparks.splice(i, 1); continue; }
    s.position.addScaledVector(u.v, dt);
    if (!u.dust) u.v.y -= u.g * dt;
    const k = u.life / u.max;
    s.material.opacity = (u.dust ? u.op : 1) * k;
    if (u.dust) s.scale.setScalar(u.size * (1 + (1 - k) * 1.4));
  }
}
const group = (pos = [0, 0, 0], parent) => { const g = new THREE.Group(); g.position.set(...pos); if (parent) parent.add(g); return g; };

// ================================================================ THE SEVEN WORLDS of the Chakravyuha
// Every ring re-dresses the same stone kit: rock colours, ground, light, sky, weather and a few special pieces.
const WORLDS = [
  { key: "jungle", ground: "g_jungle", gN: "g_soil_n", fog: "#41625a", dens: .02, sky: ["#2f6b72", "#7fb0a0", "#41625a"], sun: ["#ffd393", 2.5], sunDir: [.3, .62, -1],
    hemi: ["#bfe0d2", "#2b2a18", .85], fill: ["#7fb6c8", .5], rock: null, leaf: "#7f9670", leafOn: 1, parts: "motes", shafts: ["#ffe2a6", .16],
    deco: { rock: .6, bush: .7, pillar: .18, tree: .5, grass: 46, fern: 12 }, music: 1, statue: { t: null, eyes: "#ffd36a" } },
  { key: "river", ground: "g_river", gN: "g_tile_n", fog: "#4f7480", dens: .022, sky: ["#3d6f8a", "#a5cad0", "#4f7480"], sun: ["#eaf4ff", 2.2], sunDir: [-.35, .7, -1],
    hemi: ["#d2e8f2", "#20303a", .95], fill: ["#9ad0e0", .55], rock: { t: [.58, .64, .68], moss: [.14, .3, .22], k: .9 }, leaf: "#6f9a80", leafOn: 1, parts: "spray", shafts: ["#dff4ff", .14],
    deco: { rock: .9, bush: .5, pillar: .12, tree: .35, grass: 28, fern: 22 }, water: "#2f7f8f", falls: true, music: 2, statue: { t: [.55, .68, .72], eyes: "#7ff0ff" } },
  { key: "desert", ground: "g_desert", gN: "g_tile_n", fog: "#d4ae80", dens: .016, sky: ["#5d8fd2", "#f4d6a4", "#d4ae80"], sun: ["#fff0d0", 3.0], sunDir: [.5, .55, -1],
    hemi: ["#ffe9c8", "#7a5a38", .9], fill: ["#ffd9a0", .4], rock: { t: [1.0, .66, .42], moss: [.92, .7, .44], k: 1.25 }, leaf: "#a49a5a", leafOn: .35, parts: "sand", shafts: ["#fff0c8", .1],
    deco: { rock: .5, bush: .25, pillar: .5, tree: .1, grass: 12, fern: 0 }, banners: ["#c8323c", "#f2b134", "#2f6fd6"], merlons: true, music: 3, statue: { t: [1.0, .72, .5], eyes: "#ffb03a" } },
  { key: "fire", ground: "g_fire", gE: "g_fire_e", gN: "g_soil_n", fog: "#3a1a12", dens: .024, sky: ["#140504", "#6a2412", "#3a1a12"], sun: ["#ff9a50", 1.8], sunDir: [-.2, .45, -1],
    hemi: ["#ff8a50", "#1a0806", .75], fill: ["#ff5a20", .5], rock: { t: [.3, .25, .23], moss: [.26, .17, .13], k: .85 }, rockE: "lava", leafOn: 0, parts: "embers", shafts: ["#ff7a3a", .1],
    deco: { rock: .9, bush: 0, pillar: .25, tree: 0, grass: 0, fern: 0 }, lava: true, music: 4, statue: { t: [.28, .22, .2], eyes: "#ff4a1a", lava: true } },
  { key: "gold", ground: "g_gold", gN: "g_tile_n", fog: "#c99a52", dens: .015, sky: ["#6a8fd8", "#ffd99a", "#c99a52"], sun: ["#fff1c8", 2.2], sunDir: [.2, .6, -1],
    hemi: ["#fff0d0", "#6a4a20", .7], fill: ["#ffd27a", .5], rock: { t: [.95, .72, .45], moss: [.55, .52, .2], k: 1.0 }, leaf: "#c89a40", leafOn: 1, parts: "petals", shafts: ["#fff0b8", .2],
    deco: { rock: .3, bush: .6, pillar: .8, tree: .3, grass: 20, fern: 6 }, banners: ["#e2574a", "#ffd45c", "#ffffff"], lamps: true, music: 5, statue: { t: [1.25, .9, .45], eyes: "#ffffff", gold: true } },
  { key: "night", ground: "g_jungle", gN: "g_soil_n", fog: "#0d1a2c", dens: .03, sky: ["#02040e", "#162c4c", "#0d1a2c"], sun: ["#9fb6ff", .9], sunDir: [-.4, .7, -1],
    hemi: ["#6f86c0", "#0a0c12", .6], fill: ["#3050a0", .4], rock: { t: [.52, .6, .74], moss: [.18, .3, .32], k: .8 }, leaf: "#4a6a78", leafOn: 1, parts: "fireflies", shafts: ["#9fc0ff", .08],
    deco: { rock: .6, bush: .6, pillar: .35, tree: .45, grass: 30, fern: 10 }, torches: true, stars: 1, music: 6, statue: { t: [.5, .58, .72], eyes: "#7fd0ff" } },
  { key: "celestial", ground: "g_celestial", gE: "g_celestial_e", gN: "g_tile_n", fog: "#2a2450", dens: .014, sky: ["#07051e", "#5a3f9a", "#2a2450"], sun: ["#efe6ff", 1.5], sunDir: [0, .6, -1],
    hemi: ["#c8c0ff", "#1a1640", .65], fill: ["#a08cff", .6], rock: { t: [.62, .6, .82], moss: [.5, .55, .85], k: 1.0 }, rockE: "cel", leaf: "#d8a0c8", leafOn: .6, parts: "stars", shafts: ["#d8c8ff", .2],
    deco: { rock: .2, bush: .4, pillar: .7, tree: .2, grass: 10, fern: 0 }, floating: true, stars: 1, music: 7, statue: { t: [1.1, 1.08, 1.2], eyes: "#a8f0ff", glow: true } },
];
const SEG = 14, HALFW = 5.0;
const LANE_X = [-2.2, 0, 2.2];
let W = WORLDS[0], WI = 0;
const worldG = new THREE.Group(); scene.add(worldG);
const segs = new Map();
const KW = {};      // the kit re-coloured for the current world

// ------------------------------------------------------------ re-colouring the kit's painted stone for a world
function recolor(geo, R) {
  const c = geo.attributes.color; if (!c || !R) return geo.clone();
  const g = geo.clone(), n = c.count, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = c.getX(i), gg = c.getY(i), b = c.getZ(i);
    const L = .3 * r + .6 * gg + .1 * b;
    const m = clamp((gg - Math.max(r, b)) * 9, 0, 1);                     // how mossy this spot was
    for (let k = 0; k < 3; k++) out[i * 3 + k] = lerp(R.t[k], R.moss[k], m) * L * 1.7 * R.k;
  }
  g.setAttribute("color", new THREE.BufferAttribute(out, 3));
  return g;
}
const geoCache = new Map(), leafCache = new Map();
function kitFor(name, opt = {}) {
  const src = KIT[name]; if (!src) return null;
  const w = wrapKit(src);
  w.traverse((o) => {
    if (!o.isMesh) return;
    const isLeaf = /Foliage|Vine/.test(o.material.name);
    if (isLeaf) {
      const k = o.material.uuid;
      if (!leafCache.has(k)) { const m = o.material.clone(); m.color.set(W.leaf || "#b8b8b8"); leafCache.set(k, m); }
      o.material = leafCache.get(k);
      o.visible = W.leafOn !== 0;
    } else {
      const R = opt.rock !== undefined ? opt.rock : W.rock;
      if (R) { const k = o.geometry.uuid + (opt.rock ? JSON.stringify(opt.rock) : ""); if (!geoCache.has(k)) geoCache.set(k, recolor(o.geometry, R)); o.geometry = geoCache.get(k); }
      if (opt.mat) o.material = opt.mat(o.material); else if (W.rockE || W.key === "gold") o.material = rockMatFor(o.material);
    }
  });
  return w;
}
const rockMats = new Map();
function rockMatFor(m) {
  const key = m.uuid + W.key;
  if (rockMats.has(key)) return rockMats.get(key);
  const n = m.clone();
  if (W.rockE === "lava") { n.emissive.set("#ff5a1a"); n.emissiveMap = TXR.rock_lava_e; n.emissiveIntensity = 1.8; }
  else if (W.rockE === "cel") { n.emissive.set("#3a2c8a"); n.emissiveIntensity = .35; }
  if (W.key === "gold") { n.roughness = .55; n.metalness = .15; }
  rockMats.set(key, n); return n;
}

// ------------------------------------------------------------ ground, water, lava, light shafts, particles
let ground = null, floorM = null, sideStrips = [];
const shaftMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
  uniforms: { c: { value: new THREE.Color("#ffe2a6") }, o: { value: .16 } },
  vertexShader: "varying vec2 u; varying float d; void main(){ u=uv; vec4 mv=modelViewMatrix*vec4(position,1.); d=-mv.z; gl_Position=projectionMatrix*mv; }",
  fragmentShader: "uniform vec3 c; uniform float o; varying vec2 u; varying float d; void main(){ float e = smoothstep(0.,.35,u.x)*smoothstep(1.,.65,u.x); float v = smoothstep(0.,.5,u.y)*(1.-u.y*.35); float near = smoothstep(3.,12.,d)*smoothstep(170.,60.,d); gl_FragColor=vec4(c*e*v*o*near,1.); }",
});
const shaftGeo = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
// flowing liquid for the river and the lava channels
const flowMat = (lava) => new THREE.ShaderMaterial({
  fog: true, transparent: !lava, depthWrite: !!lava,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, c1: { value: new THREE.Color(lava ? "#ff4a10" : "#1f6f80") }, c2: { value: new THREE.Color(lava ? "#ffd060" : "#bfefff") }, lava: { value: lava ? 1 : 0 } }]),
  vertexShader: "#include <fog_pars_vertex>\nvarying vec2 u; varying vec3 wp; void main(){ u=uv; vec4 w = modelMatrix*vec4(position,1.); wp=w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}",
  fragmentShader: `#include <fog_pars_fragment>
    uniform float t, lava; uniform vec3 c1, c2; varying vec2 u; varying vec3 wp;
    float n2(vec2 p){ return sin(p.x)*sin(p.y); }
    void main(){ vec2 p = wp.xz*vec2(1.2,.6) + vec2(0., t*(lava>0.5?.4:2.2));
      float w = n2(p*1.3)+.5*n2(p*2.7+3.)+.25*n2(p*5.1+7.);
      float foam = smoothstep(.85,1.4,w);
      vec3 col = mix(c1, c2, lava>0.5 ? smoothstep(-.2,1.2,w) : foam*.8+.1);
      gl_FragColor = vec4(col*(lava>0.5?1.6:1.), lava>0.5?1.:.82);
      #include <fog_fragment>
    }`,
});
let flowMats = [];
const PART_N = 600;
const partGeo = new THREE.BufferGeometry(); partGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PART_N * 3), 3));
const partMat = new THREE.PointsMaterial({ map: TEX.glow, size: .12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffd28a" });
const parts = new THREE.Points(partGeo, partMat); parts.frustumCulled = false; scene.add(parts);
const partV = []; for (let i = 0; i < PART_N; i++) partV.push([0, 0, 0, Math.random() * TAU]);
const PART_KIND = {
  motes: { color: "#ffd28a", size: .12, v: [.15, .1, .1], blend: 1, area: [7, 14] },
  spray: { color: "#e8fbff", size: .09, v: [.3, .25, .3], blend: 1, area: [7, 6] },
  sand: { color: "#f2d6a8", size: .1, v: [2.4, .1, .4], blend: 0, area: [9, 6] },
  embers: { color: "#ff8a30", size: .14, v: [.3, 1.4, .3], blend: 1, area: [8, 12] },
  petals: { color: "#ff9ac0", size: .2, v: [.4, -.6, .3], blend: 0, area: [7, 10] },
  fireflies: { color: "#d8ff7a", size: .16, v: [.3, .2, .3], blend: 1, area: [7, 6] },
  stars: { color: "#e8e0ff", size: .14, v: [.1, .25, .1], blend: 1, area: [9, 16] },
};
function resetParticles(zc) {
  const P = PART_KIND[W.parts], a = partGeo.attributes.position.array;
  partMat.color.set(P.color); partMat.size = P.size; partMat.blending = P.blend ? THREE.AdditiveBlending : THREE.NormalBlending; partMat.needsUpdate = true;
  for (let i = 0; i < PART_N; i++) { a[i * 3] = rand(-P.area[0], P.area[0]); a[i * 3 + 1] = rand(.2, P.area[1]); a[i * 3 + 2] = zc + rand(-70, 12); }
  partGeo.attributes.position.needsUpdate = true;
}
function stepParticles(dt, t, zc) {
  const P = PART_KIND[W.parts], a = partGeo.attributes.position.array;
  for (let i = 0; i < PART_N; i++) {
    const v = partV[i], j = i * 3;
    a[j] += (Math.sin(t * .7 + v[3]) * P.v[0] + (W.parts === "sand" ? P.v[0] : 0)) * dt;
    a[j + 1] += (W.parts === "embers" ? P.v[1] * (.6 + .4 * Math.sin(v[3])) : W.parts === "petals" ? P.v[1] : Math.cos(t * .5 + v[3]) * P.v[1]) * dt;
    a[j + 2] += Math.sin(t * .4 + v[3] * 2) * P.v[2] * dt;
    if (a[j + 2] > zc + 14 || a[j + 2] < zc - 75 || a[j + 1] < .05 || a[j + 1] > P.area[1] + 2 || Math.abs(a[j]) > P.area[0] + 3) {
      a[j] = rand(-P.area[0], P.area[0]); a[j + 1] = W.parts === "embers" ? rand(0, 2) : W.parts === "petals" ? rand(P.area[1] * .6, P.area[1]) : rand(.3, P.area[1]); a[j + 2] = zc - rand(5, 72);
    }
  }
  partGeo.attributes.position.needsUpdate = true;
  if (W.parts === "fireflies") partMat.opacity = .7 + .3 * Math.sin(t * 6);
}

// ------------------------------------------------------------ building a world
let flames = [];
const FLAME_MAT = new THREE.SpriteMaterial({ map: TEX.flame, color: "#fff", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const GLOW_MAT = addMat("#ff9a40", .5);
function torch(parent, x, y, z, s = 1) {
  const g = group([x, y, z], parent);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05 * s, .07 * s, 2.2 * s, 6), new THREE.MeshStandardMaterial({ color: "#3a2618", roughness: .9 }));
  pole.position.y = 1.1 * s; g.add(pole);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.18 * s, .1 * s, .22 * s, 8), new THREE.MeshStandardMaterial({ color: "#6a4a20", metalness: .6, roughness: .5 }));
  cup.position.y = 2.25 * s; g.add(cup);
  const f = new THREE.Sprite(FLAME_MAT); f.scale.set(.42 * s, .7 * s, 1); f.position.y = 2.6 * s; g.add(f); f.userData.ph = Math.random() * 10;
  const gl = new THREE.Sprite(GLOW_MAT); gl.scale.set(2.4 * s, 2.4 * s, 1); gl.position.y = 2.6 * s; g.add(gl); gl.userData.glow = true;
  flames.push(f, gl);
  return g;
}
function diya(parent, x, z) {
  const g = group([x, 0, z], parent);
  const d = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 6, 0, TAU, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#b5542b", roughness: .8 }));
  d.rotation.x = Math.PI; d.position.y = .12; g.add(d);
  const f = new THREE.Sprite(FLAME_MAT); f.scale.set(.14, .24, 1); f.position.y = .26; g.add(f); f.userData.ph = Math.random() * 10; flames.push(f);
  const gl = new THREE.Sprite(GLOW_MAT); gl.scale.set(.9, .9, 1); gl.position.y = .26; g.add(gl); gl.userData.glow = true; flames.push(gl);
  return g;
}
const BANNER_TEX = canvasTex(64, 128, (x, w, h) => {
  x.fillStyle = "#fff"; x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, h - 20); x.lineTo(w / 2, h); x.lineTo(0, h - 20); x.fill();
  x.strokeStyle = "rgba(0,0,0,.35)"; x.lineWidth = 3; x.beginPath(); x.arc(w / 2, 48, 18, 0, TAU); x.stroke();
  for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(w / 2, 48); x.lineTo(w / 2 + Math.cos(i * TAU / 8) * 18, 48 + Math.sin(i * TAU / 8) * 18); x.stroke(); }
  x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(0, 6, w, 5); x.fillRect(0, 88, w, 5);
});
const bannerGeo = new THREE.PlaneGeometry(1, 2.2, 1, 6).translate(.5, -1.1, 0);
const waving = [];
function banner(parent, x, y, z, color, side) {
  const m = new THREE.Mesh(bannerGeo, new THREE.MeshStandardMaterial({ color, map: BANNER_TEX, alphaTest: .5, side: THREE.DoubleSide, roughness: .9 }));
  m.position.set(x, y, z); m.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; m.userData.ph = Math.random() * 10; m.castShadow = true;
  parent.add(m); waving.push(m); return m;
}
let floaters = [];

function applyWorld(i, ringLen) {
  WI = i; W = WORLDS[i];
  clearSegs();
  rockMats.forEach((m) => m.dispose()); rockMats.clear();
  geoCache.forEach((g) => g.dispose()); geoCache.clear(); leafCache.forEach((m) => m.dispose()); leafCache.clear();
  // sky, fog and light
  skyMat.uniforms.top.value.set(W.sky[0]); skyMat.uniforms.mid.value.set(W.sky[1]); skyMat.uniforms.bot.value.set(W.sky[2]);
  skyMat.uniforms.sunCol.value.set(W.sun[0]).multiplyScalar(W.key === "night" ? .35 : 1);
  skyMat.uniforms.sunDir.value.set(...W.sunDir).normalize(); skyMat.uniforms.stars.value = W.stars || 0;
  scene.fog.color.set(W.fog); scene.fog.density = W.dens;
  if (renderer) renderer.setClearColor(W.fog);
  hemi.color.set(W.hemi[0]); hemi.groundColor.set(W.hemi[1]); hemi.intensity = W.hemi[2];
  sun.color.set(W.sun[0]); sun.intensity = W.sun[1]; W.sunV = V3(...W.sunDir).normalize();
  fillL.color.set(W.fill[0]); fillL.intensity = W.fill[1];
  shaftMat.uniforms.c.value.set(W.shafts[0]); shaftMat.uniforms.o.value = W.shafts[1];
  // the path for the whole ring
  if (ground) { worldG.remove(ground); ground.geometry.dispose(); ground.material.dispose(); }
  const L = ringLen + 260;
  const gt = TXR[W.ground].clone(); gt.needsUpdate = true; gt.repeat.set(1, L / 12);
  const gn = TXR[W.gN].clone(); gn.needsUpdate = true; gn.repeat.set(1, L / 12);
  const gm = new THREE.MeshStandardMaterial({ map: gt, normalMap: gn, roughness: W.key === "gold" || W.key === "celestial" ? .55 : W.key === "river" ? .35 : 1 });
  if (W.key === "gold" || W.key === "celestial") gm.color.set(W.key === "gold" ? "#a08868" : "#77759a");
  if (W.gE) { const ge = TXR[W.gE].clone(); ge.needsUpdate = true; ge.repeat.set(1, L / 12); gm.emissiveMap = ge; gm.emissive.set("#ffffff"); gm.emissiveIntensity = W.key === "fire" ? 1.4 : .7; }
  ground = new THREE.Mesh(new THREE.PlaneGeometry(12, L), gm);
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -L / 2 + 60); ground.receiveShadow = true; worldG.add(ground);
  if (!floorM) { floorM = new THREE.Mesh(new THREE.PlaneGeometry(120, 900), new THREE.MeshStandardMaterial({ roughness: 1 })); floorM.rotation.x = -Math.PI / 2; floorM.position.y = -.03; floorM.receiveShadow = true; scene.add(floorM); }
  floorM.material.color.set(W.key === "desert" ? "#b08a5a" : W.key === "fire" ? "#1a0c08" : W.key === "gold" ? "#7a5a30" : W.key === "celestial" ? "#1c1840" : W.key === "night" ? "#0c1410" : W.key === "river" ? "#1c2c24" : "#2f3d1f");
  floorM.position.z = -L / 2 + 60;
  // river water or lava along both sides of the path
  sideStrips.forEach((s) => worldG.remove(s)); sideStrips = []; flowMats = [];
  if (W.water || W.lava) {
    const fm = flowMat(!!W.lava); flowMats.push(fm);
    [-1, 1].forEach((sx) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(2.6, L), fm); s.rotation.x = -Math.PI / 2; s.position.set(sx * 5.0, .04, -L / 2 + 60); worldG.add(s); sideStrips.push(s); });
  }
  heroLight.color.set(W.key === "fire" ? "#ff7a30" : W.key === "night" ? "#ffb060" : "#ffd27a");
  resetParticles(0);
  floaters.forEach((f) => scene.remove(f)); floaters = [];
}
function clearSegs() {
  for (const [, g] of segs) { worldG.remove(g); disposeTree(g); }
  segs.clear(); flames = []; waving.length = 0;
}
function disposeTree(g) {
  g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
}

// one 14 m piece of the canyon: cliffs, plants, ruins, light, world specials
const rnd = (a, b) => a + Math.random() * (b - a);
const CLIFFS = ["CliffA", "CliffB", "CliffC"];
function buildSeg(i, opt) {
  const zc = -i * SEG - SEG / 2;
  const g = group([0, 0, zc], worldG);
  const wide = opt.wide ? 3.6 : 0;
  const D = W.deco;
  [-1, 1].forEach((sx) => {
    if (opt.noWall && opt.noWall === sx) return;
    const c = kitFor(pick(CLIFFS)); if (!c) return;
    c.position.x = sx * (HALFW + wide); c.scale.x = sx;
    g.add(c);
    const deco = [];
    if (Math.random() < D.rock) deco.push([pick(["RockA", "RockB", "RockC"]), rnd(4.3, 5.2) + wide, rnd(.5, 1.2)]);
    if (Math.random() < D.bush && W.leafOn) deco.push([pick(["BushA", "BushB"]), rnd(4.5, 5.3) + wide, rnd(.8, 1.4)]);
    if (Math.random() < D.pillar) deco.push([pick(["PillarA", "PillarB"]), rnd(4.0, 4.5) + wide, rnd(.85, 1.05)]);
    deco.forEach(([n, x, s]) => { const o = kitFor(n); if (!o) return; o.position.set(sx * x, 0, rnd(-SEG / 2, SEG / 2)); o.rotation.y = rnd(0, TAU); o.scale.setScalar(s); g.add(o); });
    if (W.leafOn && Math.random() < D.tree) { const t = kitFor("TreeA"); if (t) { t.position.set(sx * rnd(7.8, 9.5), rnd(12.5, 15), rnd(-SEG / 2, SEG / 2)); t.rotation.set(0, rnd(0, TAU), sx * -.2); t.scale.setScalar(rnd(.55, .8)); g.add(t); } }
    // world specials on this side
    if (W.torches && i % 2 === 0) torch(g, sx * (3.9 + wide), 0, rnd(-4, 4));
    if (W.lamps && i % 1 === 0) for (let k = 0; k < 3; k++) diya(g, sx * (3.6 + wide), -SEG / 2 + (k + .5) * SEG / 3);
    if (W.banners && i % 2 === 1) { const p = group([sx * (4.2 + wide), 0, rnd(-3, 3)], g); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 6, 6), new THREE.MeshStandardMaterial({ color: "#4a2a12" })); pole.position.y = 3; p.add(pole); banner(p, 0, 5.8, 0, pick(W.banners), -sx); }
    if (W.falls && Math.random() < .25) waterfall(g, sx * (HALFW + .2 + wide), rnd(-4, 4), rnd(10, 16));
  });
  // grass and ferns along the path edges (instanced: one draw call each)
  [["Grass", D.grass, 3.1, 4.9 + wide, .8, 1.5], ["Fern", D.fern, 3.6, 4.9 + wide, .9, 1.6]].forEach(([n, count, x0, x1, s0, s1]) => {
    const src = KIT[n]; if (!src || !count) return;
    let m = null; src.traverse((o) => { if (o.isMesh && !m) m = o; });
    if (!leafCache.has(n)) { const mm = m.material.clone(); mm.color.set(W.leaf || "#b8b8b8"); leafCache.set(n, mm); }
    const mat = leafCache.get(n);
    const im = new THREE.InstancedMesh(m.geometry, mat, count);
    m.updateMatrix(); const base = m.matrix.clone();
    const M = new THREE.Matrix4(), Qq = new THREE.Quaternion(), E = new THREE.Euler(), Pp = V3(), S = V3();
    for (let k = 0; k < count; k++) {
      const sx = Math.random() < .5 ? -1 : 1, sc = rnd(s0, s1);
      Pp.set(sx * rnd(x0, x1), 0, rnd(-SEG / 2, SEG / 2)); Qq.setFromEuler(E.set(0, rnd(0, TAU), 0)); S.set(sc, sc * rnd(.8, 1.2), sc);
      im.setMatrixAt(k, M.compose(Pp, Qq, S).multiply(base));
    }
    im.receiveShadow = true; g.add(im);
  });
  if (i % 3 === 1 && W.shafts[1] > 0) {
    const s = new THREE.Mesh(shaftGeo, shaftMat); s.scale.set(rnd(2.5, 6), 34, 1); s.position.set(rnd(-3.5, 3.5), -2, rnd(-6, 6)); s.rotation.z = rnd(-.38, -.2); g.add(s);
  }
  if (W.floating && Math.random() < .5) {
    const r = kitFor(pick(["RockA", "RockB", "RockC"])); if (r) { r.position.set(pick([-1, 1]) * rnd(9, 16), rnd(10, 22), rnd(-6, 6)); r.scale.setScalar(rnd(1, 2.4)); r.rotation.set(Math.PI, rnd(0, TAU), 0); r.userData.float = rnd(0, TAU); g.add(r); g.userData.float = (g.userData.float || []).concat(r); }
  }
  return g;
}
const fallTex = canvasTex(64, 256, (x, w, h) => {
  for (let i = 0; i < 40; i++) { const xx = rand(0, w), ww = rand(2, 7); const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(.2, `rgba(220,245,255,${rand(.3, .8)})`); gr.addColorStop(1, `rgba(220,245,255,${rand(.2, .6)})`); x.fillStyle = gr; x.fillRect(xx, 0, ww, h); }
});
fallTex.wrapT = THREE.RepeatWrapping;
const fallMat = new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .8 });
function waterfall(parent, x, z, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, h), fallMat); m.position.set(x - Math.sign(x) * .6, h / 2, z); m.rotation.y = Math.PI / 2; parent.add(m);
  const mist = new THREE.Sprite(addMat("#dff6ff", .35, TEX.smoke)); mist.scale.set(4, 2.5, 1); mist.position.set(x - Math.sign(x) * 1.2, .8, z); parent.add(mist);
}
function updateSegs(z, plan) {
  const a = Math.floor(-(z + 30) / SEG), b = Math.floor(-(z - 165) / SEG);
  for (let i = Math.max(-2, a); i <= b; i++) if (!segs.has(i)) segs.set(i, buildSeg(i, plan ? plan(i) : {}));
  for (const [i, g] of segs) if (i < a || i > b) { worldG.remove(g); disposeTree(g); segs.delete(i); }
}
function stepWorld(dt, t, z) {
  for (const f of flames) {
    if (!f.parent) continue;
    if (f.userData.glow) { f.material.opacity = .42 + Math.sin(t * 9 + f.id) * .08; continue; }
    f.scale.y = f.scale.x * (1.6 + Math.sin(t * 13 + f.userData.ph) * .18 + Math.sin(t * 7.3 + f.userData.ph) * .1);
  }
  for (const b of waving) b.rotation.y += Math.sin(t * 2.2 + b.userData.ph) * .004;
  flowMats.forEach((m) => { m.uniforms.t.value = t; });
  fallTex.offset.y = -t * 1.6;
  for (const [, g] of segs) if (g.userData.float) g.userData.float.forEach((r) => { r.position.y += Math.sin(t * .6 + r.userData.float) * .004; r.rotation.y += dt * .05; });
  stepParticles(dt, t, z);
}

// ================================================================ THE HERO: model, animation moves, bow, arrows, divine aura
// Extra moves are posed here with a small solver: every bone is aimed in world space (forward = +Z,
// up = +Y, the hero's left = +X), then turned into local rotations and keyframes.
const HB = {};          // short bone name -> THREE.Bone
const REST = {};        // rest pose: world quaternion, world position and aim direction of each bone
let hero = null;        // { root, model, mixer, actions, clips }
const AIM_CHILD = { Hips: "Spine", Spine: "Spine1", Spine1: "Spine2", Spine2: "Neck", Neck: "Head", LeftShoulder: "LeftArm", RightShoulder: "RightArm",
  LeftArm: "LeftForeArm", RightArm: "RightForeArm", LeftForeArm: "LeftHand", RightForeArm: "RightHand", LeftHand: "LeftHandMiddle1", RightHand: "RightHandMiddle1",
  LeftUpLeg: "LeftLeg", RightUpLeg: "RightLeg", LeftLeg: "LeftFoot", RightLeg: "RightFoot", LeftFoot: "LeftToeBase", RightFoot: "RightToeBase" };
const Q = (ax, deg) => new THREE.Quaternion().setFromAxisAngle(ax, deg * Math.PI / 180);
const AX = { x: V3(1, 0, 0), y: V3(0, 1, 0), z: V3(0, 0, 1) };
// lean forward (+pitch), turn (+yaw = towards the hero's left), tip sideways (+roll = towards the hero's right)
const eul = (pitch = 0, yaw = 0, roll = 0) => Q(AX.y, yaw).multiply(Q(AX.x, pitch)).multiply(Q(AX.z, roll));
// a direction at angle a (degrees) from straight down, swung forward; lat moves it to the hero's left
const sag = (a, lat = 0) => { const r = a * Math.PI / 180; return V3(lat, -Math.cos(r), Math.sin(r)).normalize(); };
const dirv = (x, y, z) => V3(x, y, z).normalize();

function captureRest(root) {
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isBone) HB[o.name.replace(/^mixamorig:?/, "")] = o; });
  for (const n in HB) {
    const b = HB[n], q = new THREE.Quaternion(), p = V3();
    b.getWorldQuaternion(q); b.getWorldPosition(p);
    let d = V3(0, 1, 0).applyQuaternion(q);
    if (AIM_CHILD[n] && HB[AIM_CHILD[n]]) d = HB[AIM_CHILD[n]].getWorldPosition(V3()).sub(p).normalize();
    REST[n] = { q, p, d, lq: b.quaternion.clone(), lp: b.position.clone() };
  }
  const par = HB.Hips.parent; par.updateMatrixWorld(true);
  REST.hipsParentInv = new THREE.Matrix4().copy(par.matrixWorld).invert();
}
// world-space pose -> local quaternions (+ hips position)
function solvePose(P) {
  const Rw = {};
  const order = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "RightShoulder", "LeftArm", "RightArm", "LeftForeArm", "RightForeArm",
    "LeftHand", "RightHand", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase"];
  const out = {};
  for (const n of order) {
    const spec = P[n], par = HB[n].parent.isBone ? HB[n].parent.name.replace(/^mixamorig:?/, "") : null;
    const Rp = par && Rw[par] ? Rw[par] : new THREE.Quaternion();
    let r;
    if (!spec) r = Rp.clone();                                       // follow the parent
    else if (spec.isVector3) { const aimQ = new THREE.Quaternion().setFromUnitVectors(REST[n].d, spec.clone().normalize()); r = aimQ; }
    else r = spec.clone();                                            // a world rotation
    if (spec && spec.isVector3 && P.twist && P.twist[n]) r = Q(spec.clone().normalize(), P.twist[n]).multiply(r);
    Rw[n] = r;
    const Wb = r.clone().multiply(REST[n].q);
    const Wp = par ? Rp.clone().multiply(REST[par].q) : HB[n].parent.getWorldQuaternion(new THREE.Quaternion());
    out[n] = Wp.invert().multiply(Wb);
  }
  const off = P.hips || V3();
  out.hipsPos = REST.Hips.p.clone().add(off).applyMatrix4(REST.hipsParentInv);
  return out;
}
// build a clip from timed poses; bones not posed keep the values of the base clip's first frame (fists etc.)
function makeClip(name, keys, base, bonesOnly) {
  const times = keys.map((k) => k[0]);
  const solved = keys.map((k) => solvePose(k[1]));
  const tracks = [];
  const names = Object.keys(solved[0]).filter((n) => n !== "hipsPos" && (!bonesOnly || bonesOnly.includes(n)));
  for (const n of names) {
    const v = []; let prev = null;
    solved.forEach((s) => { const q = s[n].clone(); if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); prev = q; v.push(q.x, q.y, q.z, q.w); });
    tracks.push(new THREE.QuaternionKeyframeTrack(`${HB[n].name}.quaternion`, times, v));
  }
  if (!bonesOnly || bonesOnly.includes("Hips")) {
    const v = []; solved.forEach((s) => v.push(s.hipsPos.x, s.hipsPos.y, s.hipsPos.z));
    tracks.push(new THREE.VectorKeyframeTrack(`${HB.Hips.name}.position`, times, v));
  }
  if (base) {
    const have = new Set(tracks.map((t) => t.name));
    for (const tr of base.tracks) {
      const bn = tr.name.split(".")[0].replace(/^mixamorig:?/, "");
      if (have.has(tr.name) || (bonesOnly && !bonesOnly.includes(bn) && !/Hand(Index|Middle|Ring|Pinky|Thumb)/.test(bn))) continue;
      if (bonesOnly && /Hand(Index|Middle|Ring|Pinky|Thumb)/.test(bn) && !bonesOnly.includes(bn.startsWith("Left") ? "LeftHand" : "RightHand")) continue;
      const sz = tr.getValueSize(), v0 = Array.from(tr.values.slice(0, sz));
      tracks.push(new (tr.constructor)(tr.name, [0, times[times.length - 1]], [...v0, ...v0]));
    }
  }
  return new THREE.AnimationClip(name, times[times.length - 1], tracks);
}
// shared pieces of poses
const ARMS_UPPER = ["Spine", "Spine1", "Spine2", "Neck", "Head", "LeftShoulder", "RightShoulder", "LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftHand", "RightHand"];
function legs(side, thigh, knee, foot, lat = 0) {      // side "Left"/"Right"; angles in degrees; foot = pitch of the foot (0 = flat forward)
  const sx = side === "Left" ? 1 : -1;
  const f = foot * Math.PI / 180;
  return { [side + "UpLeg"]: sag(thigh, lat * sx), [side + "Leg"]: sag(thigh - knee, lat * sx * .6), [side + "Foot"]: dirv(0, -Math.sin(f), Math.cos(f)) };
}
const pose = (...parts) => Object.assign({}, ...parts);

// smooth looping curve through key values (Catmull-Rom); keys: [[phase 0..1, value], ...]
function loopCurve(keys) {
  const k = keys.slice().sort((a, b) => a[0] - b[0]), n = k.length;
  return (ph) => {
    ph = ((ph % 1) + 1) % 1;
    let i = n - 1; for (let j = 0; j < n; j++) if (k[j][0] <= ph) i = j;
    const a = k[(i - 1 + n) % n][1], b = k[i][1], c = k[(i + 1) % n][1], d = k[(i + 2) % n][1];
    const x0 = k[i][0], x1 = i + 1 < n ? k[i + 1][0] : k[0][0] + 1;
    const t = ((ph < x0 ? ph + 1 : ph) - x0) / (x1 - x0);
    return .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  };
}
// An arcade sprint with flair (Subway-Surfers style): fast cadence, chest forward, high knees, heels kicked up
// to the hips, big pumping arms that cross the body a little, a springy bounce with a real flight phase,
// shoulders rolling against the hips and a cocky little head bob.
function buildRun(base, dur = .5) {
  const THIGH = loopCurve([[0, 34], [.12, 12], [.26, -16], [.36, -30], [.5, -6], [.64, 34], [.78, 64], [.9, 52]]);
  const KNEE = loopCurve([[0, 22], [.1, 44], [.26, 22], [.36, 30], [.48, 112], [.58, 132], [.7, 118], [.8, 96], [.92, 40]]);
  const FOOT = loopCurve([[0, 8], [.12, 22], [.26, 32], [.36, 62], [.46, 74], [.6, 52], [.78, 26], [.92, 8]]);
  const N = 24, keys = [];
  const H = {}; for (const n of ["Hips", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase"]) H[n] = REST[n].p;
  const Lth = H.LeftLeg.distanceTo(H.LeftUpLeg), Lsh = H.LeftFoot.distanceTo(H.LeftLeg), Lft = H.LeftToeBase.distanceTo(H.LeftFoot);
  const lean = 14 * Math.PI / 180;
  const footLow = (ph, hipY) => {
    const th = THIGH(ph) * Math.PI / 180 + lean * .3, kn = KNEE(ph) * Math.PI / 180, fp = FOOT(ph) * Math.PI / 180;
    const ank = hipY - Lth * Math.cos(th) - Lsh * Math.cos(th - kn);
    return Math.min(ank - .08, ank - Lft * Math.sin(fp));
  };
  const raw = [];
  for (let i = 0; i < N; i++) { const ph = i / N; raw.push(Math.min(footLow(ph, H.LeftUpLeg.y), footLow(ph + .5, H.LeftUpLeg.y))); }
  const lift = raw.map((r) => .01 - r);
  const sm = lift.map((v, i) => (lift[(i - 1 + N) % N] + 2 * v + lift[(i + 1) % N]) / 4);
  const D = Math.PI / 180;
  for (let i = 0; i <= N; i++) {
    const ph = (i % N) / N, s = Math.sin(ph * TAU), s2 = Math.sin(ph * 2 * TAU), c2 = Math.cos(ph * 2 * TAU);
    const fly = .045 * Math.max(0, Math.cos((ph - .28) * 2 * TAU));       // airborne between steps: the spring in the stride
    const P = { hips: V3(.022 * Math.cos(ph * TAU), sm[i % N] + fly - .03, .02),
      Hips: eul(16, 11 * s, 4 * s2), Spine: eul(17, -3 * s), Spine1: eul(19, -7 * s), Spine2: eul(18, -14 * s, -3 * s2),
      Neck: eul(4 + 2 * c2, 7 * s), Head: eul(-6 + 3 * c2, 3 * s, 2.5 * s2), twist: {} };     // head bobs on each step, chin up
    P.LeftShoulder = eul(-3 * c2, 0, 0).premultiply(P.Spine2); P.RightShoulder = P.LeftShoulder;
    for (const [side, sx, off] of [["Left", 1, 0], ["Right", -1, .5]]) {
      const lp = ph + off;
      Object.assign(P, legs(side, THIGH(lp) + 4, KNEE(lp), FOOT(lp), .04));
      const tf = (((lp % 1) + 1) % 1);
      if (tf > .22 && tf < .4) P[side + "ToeBase"] = dirv(0, -.15, 1);
      // arms pump hard: forward and up across the chest while the same-side leg drives back, elbows stay tight
      const c = Math.cos(TAU * (lp - .36)), a = 14 + 52 * c, e = 92 + 22 * Math.max(0, c) - 12 * Math.max(0, -c);
      const cross = .04 + .09 * Math.max(0, c);
      const chest = P.Spine2;
      P[side + "Arm"] = sag(a, (.24 - cross * .6) * sx).applyQuaternion(chest);
      P[side + "ForeArm"] = sag(a + e, (-.12 - cross) * sx).applyQuaternion(chest);
      P[side + "Hand"] = sag(a + e + 6, (-.05 - cross * .6) * sx).applyQuaternion(chest);
    }
    keys.push([dur * i / N, P]);
  }
  return makeClip("Run", keys, base.Run);
}
function buildMoves(base) {
  const run = base.Run = buildRun(base);
  const C = {};
  // ---- slide: drop low, lead leg out in front, trailing leg folded, lean back, one hand trailing near the ground
  const slideP = (k) => pose(
    { hips: V3(0, -.56 - .03 * k, -.05), Hips: eul(-12), Spine: eul(-16), Spine1: eul(-8), Spine2: eul(-4), Neck: eul(10), Head: eul(16) },
    legs("Left", 72, -8, 20, .08), legs("Right", 22, 118, -30, .12),
    { LeftArm: dirv(.55, .15, .8), LeftForeArm: dirv(.25, .35, .9), LeftHand: dirv(.2, .3, .9),
      RightArm: dirv(-.35, -.8, -.45), RightForeArm: dirv(-.15, -.95, -.2), RightHand: dirv(-.1, -.95, .1) });
  C.Slide = makeClip("Slide", [[0, slideP(0)], [.45, slideP(1)], [.9, slideP(0)]], run);
  // ---- running jump: knees tucked, arms swinging up, then legs reach for the ground
  const jumpP = (lead, tuck, arms, reach) => pose(
    { hips: V3(0, -.04 * tuck, 0), Hips: eul(6), Spine: eul(6), Spine1: eul(4), Spine2: eul(2), Head: eul(-6) },
    legs("Left", lead, lerp(40, 115, tuck), 25 + 25 * tuck), legs("Right", lerp(-28, 55, tuck), lerp(95, 120, tuck), 40),
    { LeftArm: sag(lerp(40, 150, arms), .35), LeftForeArm: sag(lerp(110, 175, arms), .2), RightArm: sag(lerp(-20, 140, arms), -.35), RightForeArm: sag(lerp(70, 170, arms), -.2) },
    reach ? legs("Left", 30, 25, 5) : {}, reach ? legs("Right", 18, 35, 10) : {});
  C.RunJump = makeClip("RunJump", [[0, jumpP(70, .2, .4)], [.18, jumpP(78, .8, 1)], [.42, jumpP(70, 1, .9)], [.62, jumpP(40, .5, .5, true)], [.78, jumpP(30, .2, .3, true)]], run);
  // ---- vault: both hands plant on the wall, legs swing through to the side, land running
  const vaultP = (k) => {
    const plant = Math.sin(Math.min(1, k * 1.6) * Math.PI);           // hands down in the first half
    return pose(
      { hips: V3(.12 * Math.sin(k * Math.PI), .1 * plant, 0), Hips: eul(20 * plant, 0, -18 * Math.sin(k * Math.PI)), Spine: eul(18 * plant), Spine1: eul(10 * plant), Spine2: eul(6 * plant), Head: eul(-15 * plant) },
      legs("Left", lerp(-10, 85, Math.sin(k * Math.PI)), lerp(60, 115, Math.sin(k * Math.PI)), 30, .55 * Math.sin(k * Math.PI)),
      legs("Right", lerp(10, 78, Math.sin(k * Math.PI)), lerp(40, 120, Math.sin(k * Math.PI)), 30, -.2 + .75 * Math.sin(k * Math.PI)),
      { LeftArm: sag(lerp(110, 25, plant), .15), LeftForeArm: sag(lerp(120, 8, plant), .05), LeftHand: dirv(0, -1, .3 + (1 - plant)),
        RightArm: sag(lerp(110, 25, plant), -.15), RightForeArm: sag(lerp(120, 8, plant), -.05), RightHand: dirv(0, -1, .3 + (1 - plant)) });
  };
  C.Vault = makeClip("Vault", [0, .2, .4, .6, .8, 1].map((k) => [k * .7, vaultP(k)]), run);
  // ---- bow shot (upper body only, layered on the running legs)
  const shootP = (draw, release) => {
    const chest = eul(6, 28 * draw, 0);
    const aim = dirv(.06, .1, 1);
    const pull = V3(-.92, .05, -.35 + .25 * release).normalize();
    return pose(
      { Spine: eul(4, 10 * draw), Spine1: eul(4, 18 * draw), Spine2: chest, Neck: eul(0, -14 * draw), Head: eul(-4, -12 * draw) },
      { LeftArm: draw > .3 ? aim : sag(lerp(20, 90, draw / .3), .2), LeftForeArm: draw > .3 ? aim : sag(lerp(80, 95, draw / .3), .1), LeftHand: dirv(.05, .25, 1),
        RightArm: draw > .3 ? pull : sag(lerp(20, 80, draw / .3), -.3), RightForeArm: draw > .3 ? dirv(.85 - .9 * release, .05, .55 - .3 * release) : sag(120, -.2), RightHand: dirv(.6 - .9 * release, 0, .5) });
  };
  C.Shoot = makeClip("Shoot", [[0, shootP(0, 0)], [.14, shootP(.6, 0)], [.26, shootP(1, 0)], [.36, shootP(1, 0)], [.42, shootP(1, 1)], [.62, shootP(.2, .4)]], run, ARMS_UPPER);
  // ---- divine power: gather low, then burst open with arms raised to the sky
  const powerP = (open) => pose(
    { hips: V3(0, lerp(-.28, .02, open), 0), Hips: eul(lerp(14, -4, open)), Spine: eul(lerp(16, -8, open)), Spine1: eul(lerp(14, -8, open)), Spine2: eul(lerp(10, -10, open)), Neck: eul(lerp(14, -8, open)), Head: eul(lerp(20, -22, open)) },
    legs("Left", lerp(28, 4, open), lerp(60, 6, open), 5, lerp(.1, .22, open)), legs("Right", lerp(28, 4, open), lerp(60, 6, open), 5, lerp(.1, .22, open)),
    open < .5 ? { LeftArm: dirv(-.4, -.3, .85), LeftForeArm: dirv(-.9, .3, .2), RightArm: dirv(.4, -.3, .85), RightForeArm: dirv(.9, .3, .2) }
      : { LeftArm: dirv(.8, lerp(.2, .9, open), .25), LeftForeArm: dirv(.55, 1, .15), LeftHand: dirv(.4, 1, 0), RightArm: dirv(-.8, lerp(.2, .9, open), .25), RightForeArm: dirv(-.55, 1, .15), RightHand: dirv(-.4, 1, 0) });
  C.Power = makeClip("Power", [[0, powerP(0)], [.32, powerP(0)], [.5, powerP(1)], [1.1, powerP(1)]], run);
  // ---- caught: stagger, fall to the knees, hands on the ground
  const caughtP = (k) => pose(
    { hips: V3(0, -.5 * k, .1 * k), Hips: eul(lerp(10, 22, k)), Spine: eul(lerp(14, 26, k)), Spine1: eul(16 * k), Spine2: eul(10 * k), Neck: eul(20 * k), Head: eul(25 * k) },
    legs("Left", lerp(30, 12, k), lerp(40, 100, k), lerp(20, -60, k), .1), legs("Right", lerp(-10, 2, k), lerp(70, 102, k), lerp(30, -60, k), .1),
    { LeftArm: sag(lerp(70, 35, k), .3), LeftForeArm: sag(lerp(60, 15, k), .15), LeftHand: dirv(.1, -1, .6), RightArm: sag(lerp(70, 35, k), -.3), RightForeArm: sag(lerp(60, 15, k), -.15), RightHand: dirv(-.1, -1, .6) });
  C.Caught = makeClip("Caught", [[0, caughtP(0)], [.35, caughtP(.55)], [.7, caughtP(1)], [1.4, caughtP(1)]], run);
  // the running and sprinting legs alone (for shooting while running)
  const LEGS = /(Hips|UpLeg|Leg|Foot|ToeBase)\./;
  C.RunLegs = new THREE.AnimationClip("RunLegs", run.duration, run.tracks.filter((t) => LEGS.test(t.name)));
  C.SprintLegs = new THREE.AnimationClip("SprintLegs", base.Sprint.duration, base.Sprint.tracks.filter((t) => LEGS.test(t.name)));
  return C;
}

// ------------------------------------------------------------ the bow, the quiver and the arrows
function makeBow() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#5a3416", roughness: .6 });
  const gold = new THREE.MeshStandardMaterial({ color: "#ffc24a", metalness: 1, roughness: .3, emissive: "#3a2200" });
  const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 - 1; pts.push(V3(-.13 * (1 - t * t) + .035 * Math.pow(Math.abs(t), 3), t * .62, 0)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .016, 6), wood));
  [-1, 1].forEach((s) => { const tip = new THREE.Mesh(new THREE.ConeGeometry(.022, .1, 6), gold); tip.position.set(.035, s * .64, 0); tip.rotation.z = s > 0 ? 0 : Math.PI; g.add(tip); });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .14, 8), gold); grip.position.x = -.13; g.add(grip);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, 1, 4), new THREE.MeshBasicMaterial({ color: "#f3e7c4" }));
  g.add(string); g.userData.string = string; g.userData.pull = 0;
  g.userData.setPull = (k) => { string.scale.y = 1.24; string.position.set(.035 + k * .22, 0, 0); };
  g.userData.setPull(0);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function makeArrowMesh() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .8, 5).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#c9a46a" })));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.02, .09, 6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#ffd45c", metalness: 1, roughness: .3, emissive: "#ff9a20", emissiveIntensity: .6 }));
  tip.position.z = -.44; g.add(tip);
  const fl = new THREE.MeshBasicMaterial({ color: "#e2574a", side: THREE.DoubleSide });
  [0, 1].forEach((k) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(.05, .12), fl); f.position.z = .36; f.rotation.set(Math.PI / 2, k * Math.PI / 2, 0); g.add(f); });
  return g;
}
function makeQuiver() {
  const g = new THREE.Group();
  const q = new THREE.Mesh(new THREE.CylinderGeometry(.07, .055, .55, 10), new THREE.MeshStandardMaterial({ color: "#4a2a12", roughness: .8 }));
  g.add(q);
  const band = new THREE.MeshStandardMaterial({ color: "#ffc24a", metalness: 1, roughness: .35 });
  [-.2, .2].forEach((y) => { const b = new THREE.Mesh(new THREE.TorusGeometry(.072, .012, 6, 16).rotateX(Math.PI / 2), band); b.position.y = y; g.add(b); });
  for (let i = 0; i < 5; i++) { const a = makeArrowMesh(); a.rotation.x = -Math.PI / 2; a.position.set(rand(-.03, .03), .42, rand(-.03, .03)); a.scale.setScalar(.75); g.add(a); }
  return g;
}

// ------------------------------------------------------------ building the hero
function buildHero() {
  const g = HERO_GLTF;
  const root = new THREE.Group();
  const model = g.scene;
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; o.material.envMapIntensity = o.material.metalness > .5 ? 1 : .3; } });
  root.add(model);
  captureRest(model);
  const base = {}; g.animations.forEach((a) => { base[a.name] = a; });
  const moves = buildMoves(base);      // (also replaces base.Run with the new stride)
  const clips = Object.assign({}, base, moves);
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const k in clips) actions[k] = mixer.clipAction(clips[k]);
  ["Jump", "RunJump", "Slide", "Vault", "Power", "Caught", "Stumble", "Bow", "Shoot"].forEach((k) => { if (actions[k]) { actions[k].setLoop(THREE.LoopOnce); actions[k].clampWhenFinished = true; } });
  // bow in the left hand, set so it stands upright when he aims
  const bow = makeBow();
  const tmp = new THREE.AnimationMixer(model); const a = tmp.clipAction(clips.Shoot); a.play(); tmp.update(.3);
  const legsA = tmp.clipAction(clips.RunLegs); legsA.play(); tmp.update(0);
  model.updateMatrixWorld(true);
  const hand = HB.LeftHand, hq = hand.getWorldQuaternion(new THREE.Quaternion()), hp = hand.getWorldPosition(V3());
  const handDir = HB.LeftHandMiddle1.getWorldPosition(V3()).sub(hp).normalize();
  // bow axes in the aiming pose: +Y up, its back (-X) towards the target (+Z), the string (+X) towards the archer
  const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(0, 1, 0), V3(1, 0, 0)));
  bow.quaternion.copy(hq.clone().invert().multiply(want));
  const grip = hp.clone().addScaledVector(handDir, .06).add(V3(0, 0, -.13));
  bow.position.copy(hand.worldToLocal(grip));
  const ws = hand.getWorldScale(V3()); bow.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z);
  hand.add(bow);
  tmp.stopAllAction(); tmp.uncacheRoot(model);
  model.traverse((o) => { if (o.isBone && REST[o.name.replace(/^mixamorig:?/, "")]) { const r = REST[o.name.replace(/^mixamorig:?/, "")]; o.quaternion.copy(r.lq); o.position.copy(r.lp); } });
  // quiver on the back
  const quiver = makeQuiver();
  const sp = HB.Spine2, spp = sp.getWorldPosition(V3());
  quiver.position.copy(sp.worldToLocal(spp.clone().add(V3(-.1, .08, -.17))));
  quiver.quaternion.copy(sp.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(eul(0, 0, -25)));
  const ss = sp.getWorldScale(V3()); quiver.scale.set(1 / ss.x, 1 / ss.y, 1 / ss.z);
  sp.add(quiver);
  // the divine aura: glow, spinning rings of light and a shield bubble
  const aura = new THREE.Group(); root.add(aura); aura.visible = false;
  const glowS = new THREE.Sprite(addMat("#ffcf6a", .7)); glowS.scale.set(3.2, 3.8, 1); glowS.position.y = 1.1; aura.add(glowS);
  const rings = [0, 1, 2].map((i) => { const r = new THREE.Mesh(new THREE.RingGeometry(.75 + i * .12, .8 + i * .12, 48), new THREE.MeshBasicMaterial({ color: "#ffd77a", transparent: true, opacity: .55, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.y = .1 + i * .6; aura.add(r); return r; });
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.25, 32, 16), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Color("#ffd27a") } },
    vertexShader: "varying vec3 n; varying vec3 v; varying vec3 p; void main(){ n = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); v = normalize(-mv.xyz); p = position; gl_Position = projectionMatrix*mv; }",
    fragmentShader: "uniform float t; uniform vec3 c; varying vec3 n; varying vec3 v; varying vec3 p; void main(){ float f = pow(1.-abs(dot(n,v)), 2.5); float hex = .5+.5*sin(p.y*22.+t*4.)*sin(atan(p.x,p.z)*12.); gl_FragColor = vec4(c*(f*1.2 + hex*f*.6), 1.); }",
  }));
  shield.position.y = 1.0; shield.scale.set(1, 1.3, 1); aura.add(shield);
  hero = { root, model, mixer, actions, clips, bow, quiver, aura, glowS, rings, shield, cur: null, upper: null, roll: 0, ghosts: [] };
  // golden after-images for the divine sprint
  [.05, .1, .15].forEach((lag, i) => {
    const gm = SkeletonUtils.clone(model);
    const mat = new THREE.MeshBasicMaterial({ color: "#d07a1a", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    gm.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.frustumCulled = false; } });
    gm.visible = false; scene.add(gm);
    const mx = new THREE.AnimationMixer(gm); const act = mx.clipAction(clips.Sprint); act.play();
    hero.ghosts.push({ gm, mx, act, lag, mat, base: [.16, .1, .06][i] });
  });
  hero.contacts = { Run: footContacts(model, clips.Run), Sprint: footContacts(model, clips.Sprint) };
  heroPlay("Idle", 0);
  return hero;
}
// when each foot touches down in a run clip (as 0..1 of the cycle): footsteps land exactly then
function footContacts(model, clip) {
  const m = SkeletonUtils.clone(model), mx = new THREE.AnimationMixer(m), act = mx.clipAction(clip); act.play();
  const bones = ["LeftFoot", "RightFoot"].map((n) => { let b = null; m.traverse((o) => { if (o.isBone && o.name.endsWith(n) && !b) b = o; }); return b; });
  const N = 60, ys = bones.map(() => []), p = V3();
  for (let i = 0; i < N; i++) { act.time = clip.duration * i / N; mx.update(0); m.updateMatrixWorld(true); bones.forEach((b, k) => ys[k].push(b ? b.getWorldPosition(p).y : 0)); }
  return ys.map((y) => {
    const lo = Math.min(...y), hi = Math.max(...y), th = lo + (hi - lo) * .12;
    for (let i = 0; i < N; i++) if (y[i] <= th && y[(i - 1 + N) % N] > th) return i / N;
    return 0;
  });
}
// play a move with a smooth hand-over
function heroPlay(name, fade = .18, speed = 1) {
  const h = hero; if (!h) return;
  const a = h.actions[name]; if (!a) return;
  if (h.cur === a) { a.timeScale = speed; return; }
  a.reset(); a.timeScale = speed; a.setEffectiveWeight(1); a.play();
  if (h.cur && fade > 0) a.crossFadeFrom(h.cur, fade, false); else if (h.cur) h.cur.stop();
  h.cur = a; h.curName = name;
}
// the bow shot plays on the upper body while the legs keep running
function heroShoot() {
  const h = hero; if (!h || h.shooting) return;
  const legsName = h.curName === "Sprint" ? "SprintLegs" : "RunLegs";
  const run = h.cur, legsA = h.actions[legsName], sh = h.actions.Shoot;
  legsA.reset(); legsA.time = run ? run.time % legsA.getClip().duration : 0; legsA.timeScale = run ? run.timeScale : 1; legsA.play();
  sh.reset(); sh.play();
  if (run) run.crossFadeTo(legsA, .08, false);
  h.shooting = { t: 0, legs: legsA, back: run };
}
function heroUpdate(dt, worldPos, fwdSpeed) {
  const h = hero; if (!h) return;
  h.mixer.update(dt);
  if (h.shooting) {
    const s = h.shooting; s.t += dt;
    const k = s.t < .14 ? s.t / .14 : s.t < .42 ? 1 : Math.max(0, 1 - (s.t - .42) / .08);
    h.bow.userData.setPull(k * .95);
    if (s.t > .6) {
      h.actions.Shoot.stop();
      if (s.back) { s.back.reset(); s.back.time = s.legs.time; s.back.play(); s.legs.crossFadeTo(s.back, .1, false); h.cur = s.back; }
      h.shooting = null; h.bow.userData.setPull(0);
    }
  }
  // ghosts copy the sprint, a little behind in time and space
  const showG = h.ghostOn > .02;
  h.ghosts.forEach((g) => {
    g.gm.visible = showG; if (!showG) return;
    const ref = h.actions.Sprint;
    g.act.time = Math.max(0, ref.time - g.lag * ref.timeScale); g.act.timeScale = 0; g.mx.update(0);
    g.gm.position.copy(worldPos).add(V3(0, 0, g.lag * fwdSpeed * .35)); g.gm.rotation.copy(h.root.rotation);
    g.mat.opacity = g.base * h.ghostOn;
  });
}

// ================================================================ THE SHADOW DEMON that chases the hero
// A rakshasa of dark smoke with burning eyes and reaching claws. It closes in as the danger grows.
const demon = (() => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const body = new THREE.Group(); g.add(body);
  const puffs = [];
  const smokeM = (o) => { const m = new THREE.SpriteMaterial({ map: TEX.smoke, color: "#0c0612", transparent: true, depthWrite: false, opacity: o }); return m; };
  // the hunched shape: shoulders, head and a long trailing body of smoke
  const shape = [[0, 2.6, 0, 2.6], [-.9, 2.2, .3, 2.1], [.9, 2.2, .3, 2.1], [0, 1.6, .8, 2.6], [0, 3.3, -.2, 1.8], [-.4, 1.0, 1.4, 2.2], [.5, .8, 1.8, 2.0], [0, .5, 2.6, 2.4], [0, 2.1, 1.6, 2.4]];
  shape.forEach(([x, y, z, s], i) => { const sp = new THREE.Sprite(smokeM(.85)); sp.position.set(x, y, z); sp.scale.setScalar(s); sp.userData = { b: V3(x, y, z), s, ph: i * 1.7 }; body.add(sp); puffs.push(sp); });
  // burning eyes and a glowing mouth
  const eyes = [-.32, .32].map((x) => { const e = new THREE.Sprite(addMat("#ff3a1a", 1)); e.scale.set(.55, .38, 1); e.position.set(x, 3.15, -.75); e.renderOrder = 20; e.material.depthTest = false; body.add(e); return e; });
  const eyeCore = [-.32, .32].map((x) => { const e = new THREE.Sprite(addMat("#ffe08a", 1)); e.scale.set(.18, .12, 1); e.position.set(x, 3.15, -.8); e.renderOrder = 21; e.material.depthTest = false; body.add(e); return e; });
  const mouth = new THREE.Sprite(addMat("#ff5a1a", .5)); mouth.scale.set(.9, .3, 1); mouth.position.set(0, 2.65, -.75); body.add(mouth);
  // two long arms with claws, made of dark tubes
  const armMat = new THREE.MeshBasicMaterial({ color: "#060308", transparent: true, opacity: .85, fog: true });
  const arms = [-1, 1].map((s) => {
    const a = new THREE.Group(); a.position.set(s * 1.0, 2.3, -.2); body.add(a);
    const curve = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(s * .5, -.2, -.8), V3(s * .3, -.5, -1.7), V3(0, -.6, -2.4)]);
    a.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .11, 6), armMat));
    for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.05, .5, 5), armMat); c.position.set((k - 1.5) * .12, -.6, -2.55); c.rotation.x = -Math.PI / 2 - .5; a.add(c); }
    [.2, .45, .7, .9].forEach((k) => { const sp = new THREE.Sprite(smokeM(.7)); sp.position.copy(curve.getPoint(k)); sp.scale.setScalar(.9 - k * .4); a.add(sp); puffs.push(sp); sp.userData = { b: sp.position.clone(), s: .9 - k * .4, ph: k * 9, arm: true }; });
    return a;
  });
  const glow = new THREE.PointLight("#ff3a1a", 0, 7, 2); glow.position.set(0, 2.8, -1); body.add(glow);
  let t = 0, dist = 30, roar = 0, side = 1;
  return {
    g, eyes,
    roar() { roar = 1.2; audio.play("growl"); },
    // danger 0..1 sets how close it runs behind the hero
    update(dt, hx, hz, danger, speed, caught) {
      t += dt;
      const want = caught ? .8 : lerp(5.6, 1.3, clamp(danger, 0, 1));
      dist = damp(dist, want, caught ? 6 : 2.2, dt);
      g.visible = dist < 5.2;
      if (!g.visible) return;
      // it glides along the canyon wall beside the hero (so it never hides him), and lunges in when it catches him
      side = hx > .5 ? -1 : hx < -.5 ? 1 : side;
      g.position.set(damp(g.position.x, caught ? hx : hx * .4 + side * 1.7, caught ? 5 : 2, dt), 1.3 + Math.sin(t * 2.2) * .18 + (caught ? -.6 : 0), hz + dist);
      g.rotation.y = damp(g.rotation.y, caught ? 0 : side * .45, 3, dt);
      body.scale.setScalar(caught ? 1.05 : .72);
      const op = clamp((5.2 - dist) / 1.8, 0, 1);
      puffs.forEach((p) => {
        const u = p.userData;
        p.position.set(u.b.x + Math.sin(t * 1.3 + u.ph) * .2, u.b.y + Math.sin(t * 1.7 + u.ph) * .15, u.b.z + Math.cos(t * 1.1 + u.ph) * .2);
        p.scale.setScalar(u.s * (1 + .12 * Math.sin(t * 2 + u.ph)));
        p.material.rotation += dt * .3; p.material.opacity = (u.arm ? .6 : .85) * op;
      });
      roar = Math.max(0, roar - dt);
      const flare = 1 + roar * 1.5 + .15 * Math.sin(t * 17);
      eyes.forEach((e) => { e.scale.set(.55 * flare, .38 * flare, 1); e.material.opacity = op; });
      eyeCore.forEach((e) => { e.material.opacity = op; });
      mouth.material.opacity = (.35 + roar * .5) * op; mouth.scale.y = .3 + roar * .5;
      arms.forEach((a) => { a.visible = caught || danger > .7; });
      arms.forEach((a, i) => { const reach = caught ? 1 : clamp(1 - (dist - 1.3) / 2.5, 0, 1); a.rotation.x = -.6 + reach * .9 + Math.sin(t * 6 + i * 2) * .15 * (1 + reach); a.rotation.y = (i ? -1 : 1) * (.3 - reach * .3); });
      glow.intensity = op * (1.2 + roar * 2);
      // a trail of smoke behind it
      if (Math.random() < dt * 14 * op) smoke(V3(g.position.x + rand(-1, 1), rand(.3, 2.5), g.position.z + rand(.5, 2.5)), "#0c0612", 1, 1.4, 1, .6);
    },
  };
})();

// ================================================================ THE TRACK of one ring: obstacles, treasures and answer gates
// The hero runs towards -Z. Lanes are x = -2.2 (left), 0, 2.2 (right).
const props = new THREE.Group(); scene.add(props);
let track = null;
const OB_INTRO = { log: 1, block: 1, arch: 1, totem: 1, wall: 2, gap: 3, wallrun: 4 };   // first ring each obstacle appears in
function makeTrack(ring) {
  const lv = LEVEL();
  const len = 520 + ring * 60;
  const showD = lv.speed * (1 + .07 * (ring - 1)) * ({ easy: .62, medium: .7, hard: .78 })[S.level] * 7 + 22;
  const tr = { ring, len, end: -len, obst: [], picks: [], gates: [], seen: {} };
  const nGates = ring <= 3 ? 2 : 3;
  for (let k = 0; k < nGates; k++) tr.gates.push({ z: -Math.round(len * (k + 1) / (nGates + 1)) + 10, final: false });
  tr.gates.push({ z: tr.end + 30, final: true });
  tr.statueZ = tr.end - 27; tr.portalZ = tr.end + 2;
  const busy = (z, pad = 0) => tr.gates.some((g) => z < g.z + showD + pad && z > g.z - 10) || z < tr.end + 50;
  const allowed = Object.keys(OB_INTRO).filter((k) => OB_INTRO[k] <= ring);
  const W8 = { log: 3, block: 3, arch: 2.4, totem: 2, wall: 1.6, gap: 1.6, wallrun: 1 };
  const spacing = clamp(19 - ring * 1.1, 11, 19) / (.75 + lv.obst * .4);
  let z = -34, lotusNext = -70, wallrunLast = 0;
  while (z > tr.end + 50) {
    if (busy(z)) { z -= 4; continue; }
    let type = pickWeighted(allowed.filter((k) => k !== "wallrun" || z < wallrunLast - 90), W8);
    if (type === "wallrun" && busy(z - 16)) type = "log";
    let row = [];
    if (type === "block") {
      const two = ring >= 2 && Math.random() < .4;
      row = shuffle([0, 1, 2]).slice(0, two ? 2 : 1).map((ln) => ({ type, lane: ln, z }));
      if (ring >= 3 && Math.random() < .3) row.push({ type: "log", span: 1, lane: [0, 1, 2].find((l) => !row.some((o) => o.lane === l)), z: z - 7 });
    } else if (type === "log") {
      const span = ring >= 2 && Math.random() < .5 ? 3 : Math.random() < .5 ? 2 : 1;
      row = [{ type, span, lane: span === 3 ? 0 : ri(0, 3 - span), z }];
    } else if (type === "totem") {
      const n = ring >= 4 && Math.random() < .5 ? 2 : 1;
      row = shuffle([0, 1, 2]).slice(0, n).map((ln) => ({ type, lane: ln, z }));
    } else if (type === "wallrun") { row = [{ type, side: Math.random() < .5 ? -1 : 1, z, len: 14 }]; wallrunLast = z; }
    else row = [{ type, z, len: type === "gap" ? 3.2 : 0 }];
    row.forEach((o) => tr.obst.push(o));
    // coins: a line in a lane that is safe here
    const blocked = row.filter((o) => o.type === "block" || o.type === "totem").map((o) => o.lane);
    const free = [0, 1, 2].filter((l) => !blocked.includes(l));
    const zone = row[0].len || 0;
    let cl = pick(free);
    if (type === "wallrun") cl = row[0].side < 0 ? 0 : 2;
    const air = ["log", "wall", "gap"].includes(type), low = type === "arch";
    for (let k = 0; k < 6; k++) {
      const cz = z + 6 - k * 1.6 - (type === "wallrun" ? 4 : 0);
      if (busy(cz)) continue;
      const near = Math.abs(cz - z) < 2.4;
      const y = type === "wallrun" && cz < z && cz > z - zone ? 1.6 : air && near ? 1.8 - Math.abs(cz - z) * .3 : low && near ? .5 : .9;
      const x = type === "wallrun" && cz < z && cz > z - zone ? row[0].side * 3.0 : LANE_X[cl];
      tr.picks.push({ type: "coin", x, y, z: cz });
    }
    if (z < lotusNext && !busy(z - spacing * .5)) { tr.picks.push({ type: "lotus", x: LANE_X[pick(free)], y: .9, z: z - spacing * .5 }); lotusNext = z - rand(55, 80); }
    if (Math.random() < .16 && !busy(z - spacing * .45)) tr.picks.push({ type: "gem", x: LANE_X[pick(free)], y: 1, z: z - spacing * .45 });
    z -= (spacing + zone) * rand(.85, 1.2);
  }
  // a run of coins up to every gate
  tr.gates.forEach((g) => { for (let k = 0; k < 10; k++) tr.picks.push({ type: "coin", x: LANE_X[k % 3], y: .9, z: g.z + showD - 6 - k * 3 }); });
  return tr;
}
function pickWeighted(keys, w) {
  const tot = keys.reduce((a, k) => a + w[k], 0); let r = Math.random() * tot;
  for (const k of keys) { r -= w[k]; if (r <= 0) return k; }
  return keys[0];
}

// ------------------------------------------------------------ materials that follow the world
const OBM = {};
function obstacleMats() {
  let carved = null; if (KIT.PillarA) KIT.PillarA.traverse((o) => { if (o.isMesh && !carved) carved = o.material; });
  const stone = carved ? carved.clone() : new THREE.MeshStandardMaterial();
  stone.vertexColors = false; stone.roughness = .9;
  stone.color.set(W.key === "fire" ? "#4a3a34" : W.key === "gold" ? "#d8b070" : W.key === "celestial" ? "#a8a4cc" : W.key === "desert" ? "#c8945a" : W.key === "night" ? "#5a6478" : W.key === "river" ? "#7f8a88" : "#8f8a7a");
  const _unused = ({ color: W.key === "fire" ? "#2a1e1a" : W.key === "gold" ? "#d8b070" : W.key === "celestial" ? "#c8c4ec" : W.key === "desert" ? "#c8945a" : W.key === "night" ? "#5a6478" : "#8a867a" });
  Object.assign(OBM, {
    stone, trim: new THREE.MeshStandardMaterial({ color: W.key === "gold" ? "#ffc24a" : W.key === "celestial" ? "#9fd0ff" : "#5a4a38", metalness: W.key === "gold" ? .8 : 0, roughness: .5 }),
    log: new THREE.MeshStandardMaterial({ color: W.key === "fire" ? "#241612" : "#5a3a20", roughness: .95, emissive: W.key === "fire" ? "#ff4a10" : "#000000", emissiveIntensity: W.key === "fire" ? .25 : 0 }),
    moss: new THREE.MeshStandardMaterial({ color: W.key === "desert" ? "#c8a060" : "#3a6a20", roughness: 1 }),
    rune: new THREE.MeshStandardMaterial({ color: "#2a2a30", emissive: W.key === "fire" ? "#ff7a2a" : "#ffcf5a", emissiveIntensity: 1.6, roughness: .6 }),
    void: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(W.key === "fire" ? "#ff3a08" : "#000000") } },
      vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform vec3 c; varying vec2 u; void main(){ float e = smoothstep(0.,.12,u.y)*smoothstep(1.,.88,u.y); gl_FragColor=vec4(c, e*.97); }" }),
    totem: new THREE.MeshStandardMaterial({ color: "#1a1020", roughness: .5, metalness: .2, emissive: "#3a0a2a", emissiveIntensity: .6 }),
  });
}
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 12), cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  coin: new THREE.CylinderGeometry(.3, .3, .07, 20).rotateX(Math.PI / 2), gem: new THREE.OctahedronGeometry(.3), sph: new THREE.SphereGeometry(1, 12, 8),
};
const mesh = (geo, mat, s, p, r, parent) => { const m = new THREE.Mesh(geo, mat); m.scale.set(...s); m.position.set(...p); if (r) m.rotation.set(...r); m.castShadow = true; m.receiveShadow = true; if (parent) parent.add(m); return m; };
const COIN_MAT = new THREE.MeshStandardMaterial({ color: "#ffc93a", metalness: .9, roughness: .25, emissive: "#6a4000", emissiveIntensity: .6 });
const GEM_MAT = new THREE.MeshStandardMaterial({ color: "#4fe0ff", metalness: .2, roughness: .1, emissive: "#0a6a9a", emissiveIntensity: 1.2, transparent: true, opacity: .92 });

// ------------------------------------------------------------ building each obstacle
function buildObstacle(o) {
  const g = group([o.lane !== undefined ? LANE_X[o.lane] : 0, 0, o.z], props);
  o.obj = g;
  if (o.type === "block") {
    const k = kitFor(pick(["RockB", "Blocks"]));
    if (k) { k.scale.set(.75, 1.25, .75); g.add(k); }
    mesh(GEO.box, OBM.stone, [1.6, 1.7, 1.1], [0, .85, 0], [0, rand(-.2, .2), 0], g);
    mesh(GEO.box, OBM.trim, [1.75, .18, 1.25], [0, 1.72, 0], null, g);
  } else if (o.type === "log") {
    const w = o.span * 2.2 + .3;
    g.position.x = o.span === 3 ? 0 : LANE_X[o.lane] + (o.span === 2 ? 1.1 : 0);
    const stoneCol = ["desert", "gold", "celestial"].includes(W.key);
    mesh(GEO.cyl, stoneCol ? OBM.stone : OBM.log, [.32, w, .32], [0, .32, 0], [0, 0, Math.PI / 2], g);
    if (stoneCol) for (let k = -1; k <= 1; k += 2) mesh(GEO.cyl, OBM.trim, [.36, .12, .36], [k * w * .3, .32, 0], [0, 0, Math.PI / 2], g);
    else for (let k = 0; k < 2; k++) mesh(GEO.sph, OBM.moss, [.35, .1, .22], [rand(-w / 2, w / 2), .6, rand(-.1, .1)], null, g);
  } else if (o.type === "arch") {
    [-1, 1].forEach((sx) => { mesh(GEO.cyl8, OBM.stone, [.38, 3.4, .38], [sx * 3.6, 1.7, 0], null, g); mesh(GEO.box, OBM.trim, [1, .3, 1], [sx * 3.6, .15, 0], null, g); });
    mesh(GEO.box, OBM.stone, [8.2, .7, .8], [0, 1.95, 0], [0, 0, rand(-.04, .04)], g);
    mesh(GEO.box, OBM.trim, [8.4, .14, .95], [0, 1.58, 0], null, g);
    if (W.leafOn && KIT.Grass) for (let k = 0; k < 7; k++) { const v = mesh(GEO.box, OBM.moss, [.06, rand(.4, .8), .06], [rand(-3.2, 3.2), 1.3, .3], null, g); v.castShadow = false; }
  } else if (o.type === "wall") {
    for (let k = 0; k < 3; k++) mesh(GEO.box, OBM.stone, [2.6, .45, .7], [-2.7 + k * 2.7, .23, rand(-.05, .05)], [0, rand(-.04, .04), 0], g);
    for (let k = 0; k < 3; k++) mesh(GEO.box, OBM.stone, [2.5, .42, .66], [-2.5 + k * 2.6, .66, rand(-.05, .05)], [0, rand(-.04, .04), 0], g);
    mesh(GEO.box, OBM.trim, [8, .1, .78], [0, .9, 0], null, g);
  } else if (o.type === "gap" || o.type === "wallrun") {
    const L = o.type === "gap" ? o.len : o.len;
    const pit = new THREE.Mesh(new THREE.PlaneGeometry(o.type === "gap" ? 9 : 9, L), OBM.void);
    pit.rotation.x = -Math.PI / 2; pit.position.set(0, .03, -L / 2); pit.renderOrder = 2; g.add(pit);
    [0, -L].forEach((ez) => { for (let k = 0; k < 4; k++) mesh(GEO.box, OBM.stone, [rand(1.8, 2.3), rand(.15, .3), rand(.4, .7)], [-3.4 + k * 2.25, .05, ez + rand(-.15, .15)], [rand(-.1, .1), rand(-.15, .15), rand(-.1, .1)], g); });
    const mist = new THREE.Sprite(sparkMat(W.key === "fire" ? "#ff7a30" : "#9aa8b8", W.key === "fire", TEX.smoke)); mist.scale.set(9, 2.6, 1); mist.position.set(0, .4, -L / 2); mist.material.opacity = .35; g.add(mist);
    if (o.type === "wallrun") {
      // a carved wall with glowing runes on one side: run along it!
      const wx = o.side * 3.55;
      mesh(GEO.box, OBM.stone, [.6, 4.4, L + 3], [wx, 2.0, -L / 2], null, g);
      for (let k = 0; k < 6; k++) mesh(GEO.box, OBM.rune, [.08, .5, .5], [wx - o.side * .32, 1.6 + (k % 2) * .6, -1.5 - k * (L - 1) / 6], [0, 0, Math.PI / 4], g).castShadow = false;
      const arrow = new THREE.Sprite(addMat("#ffd27a", .8)); arrow.scale.set(2, 2, 1); arrow.position.set(wx - o.side * .6, 2.2, 1); g.add(arrow); o.glow = arrow;
    }
  } else if (o.type === "totem") {
    const t = group([0, 0, 0], g);
    mesh(GEO.cyl8, OBM.totem, [.42, 2.2, .42], [0, 1.1, 0], null, t);
    mesh(GEO.cyl8, OBM.totem, [.6, .3, .6], [0, .15, 0], null, t);
    mesh(new THREE.ConeGeometry(.45, .8, 8), OBM.totem, [1, 1, 1], [0, 2.6, 0], null, t);
    const eye = new THREE.Sprite(addMat("#ff3a2a", .95)); eye.scale.set(.6, .6, 1); eye.position.set(0, 1.8, .45); t.add(eye);
    const aura = new THREE.Sprite(sparkMat("#2a0a3a", false, TEX.smoke)); aura.material = aura.material.clone(); aura.material.opacity = .6; aura.scale.set(2.4, 3.4, 1); aura.position.y = 1.4; t.add(aura);
    o.totem = t; o.eye = eye;
  }
}
// ------------------------------------------------------------ treasures
const LOTUS = (() => {
  const g = new THREE.Group();
  const pink = new THREE.MeshStandardMaterial({ color: "#ff7fb0", emissive: "#5a1030", roughness: .5 }), light = new THREE.MeshStandardMaterial({ color: "#ffc2da", emissive: "#401020", roughness: .5 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; const m = new THREE.Mesh(GEO.sph, pink); m.scale.set(.1, .07, .26); m.position.set(Math.cos(a) * .18, 0, Math.sin(a) * .18); m.rotation.order = "YXZ"; m.rotation.set(.6, -a + Math.PI / 2, 0); g.add(m); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; const m = new THREE.Mesh(GEO.sph, light); m.scale.set(.08, .06, .18); m.position.set(Math.cos(a) * .1, .08, Math.sin(a) * .1); m.rotation.order = "YXZ"; m.rotation.set(1, -a + Math.PI / 2, 0); g.add(m); }
  const c = new THREE.Mesh(GEO.sph, new THREE.MeshStandardMaterial({ color: "#ffd23f", emissive: "#6a4a00" })); c.scale.setScalar(.08); c.position.y = .1; g.add(c);
  return g;
})();
function buildPick(p) {
  let m;
  if (p.type === "coin") m = new THREE.Mesh(GEO.coin, COIN_MAT);
  else if (p.type === "gem") { m = new THREE.Mesh(GEO.gem, GEM_MAT); const gl = new THREE.Sprite(addMat("#6ff0ff", .6)); gl.scale.set(1.3, 1.3, 1); m.add(gl); }
  else { m = LOTUS.clone(); const gl = new THREE.Sprite(addMat("#ff9fc8", .7)); gl.scale.set(1.5, 1.5, 1); m.add(gl); }
  const g = group([p.x, p.y, p.z], props); g.add(m); p.obj = g; p.spin = m;
}

// ------------------------------------------------------------ answer gates: three glowing panels across the lanes
function panelTex(text, idx, state) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 320;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 320);
  const cols = state === "right" ? ["#fff4b0", "#ffb52a"] : state === "bad" ? ["#ff8a7a", "#8a1010"] : ["#ffe9b0", "#e8932a"];
  g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
  x.fillStyle = "rgba(40,18,6,.92)"; x.beginPath(); x.roundRect(6, 6, 500, 308, 34); x.fill();
  x.fillStyle = g; x.beginPath(); x.roundRect(18, 18, 476, 284, 26); x.fill();
  x.strokeStyle = "rgba(90,40,0,.6)"; x.lineWidth = 4; x.beginPath(); x.roundRect(32, 32, 448, 256, 20); x.stroke();
  x.fillStyle = "#4a1e06"; x.beginPath(); x.arc(256, 62, 30, 0, TAU); x.fill();
  x.fillStyle = "#ffe08a"; x.font = "800 38px 'Baloo 2', system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(["←", "↑", "→"][idx], 256, 64);
  x.fillStyle = "#3a1404";
  let size = 92; const fam = "'Baloo 2', 'Baloo Bhaina 2', system-ui, sans-serif";
  do { x.font = `800 ${size}px ${fam}`; size -= 4; } while (x.measureText(text).width > 430 && size > 30);
  const words = x.measureText(text).width > 430 ? wrap2(x, text, 430) : [text];
  words.forEach((w, i) => x.fillText(w, 256, 190 + (i - (words.length - 1) / 2) * size * 1.05));
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  return t;
}
function wrap2(x, text, max) {
  const w = text.split(" "); let a = "", lines = [];
  w.forEach((s) => { const tst = a ? a + " " + s : s; if (x.measureText(tst).width > max && a) { lines.push(a); a = s; } else a = tst; });
  if (a) lines.push(a); return lines.slice(0, 2);
}
function buildGate(gate) {
  const g = group([0, 0, gate.z], props); gate.obj = g;
  const gold = new THREE.MeshStandardMaterial({ color: "#ffc24a", metalness: .85, roughness: .3, emissive: "#3a2200" });
  [-3.3, -1.1, 1.1, 3.3].forEach((x, i) => {
    const edge = i === 0 || i === 3;
    mesh(GEO.cyl8, OBM.stone, [edge ? .34 : .22, edge ? 5.2 : 4.2, edge ? .34 : .22], [x, edge ? 2.6 : 2.1, 0], null, g);
    mesh(GEO.box, gold, [edge ? .8 : .55, .22, edge ? .8 : .55], [x, edge ? 5.2 : 4.2, 0], null, g);
    if (edge) { const f = new THREE.Sprite(FLAME_MAT); f.scale.set(.5, .8, 1); f.position.set(x, 5.75, 0); g.add(f); f.userData.ph = rand(0, 9); flames.push(f); const gl = new THREE.Sprite(GLOW_MAT); gl.scale.set(2.6, 2.6, 1); gl.position.set(x, 5.75, 0); g.add(gl); gl.userData.glow = true; flames.push(gl); }
  });
  mesh(GEO.box, OBM.stone, [7.6, .5, .6], [0, 4.55, 0], null, g);
  mesh(GEO.box, gold, [7.8, .12, .7], [0, 4.3, 0], null, g);
  // the chakra emblem on top
  const em = new THREE.Mesh(new THREE.TorusGeometry(.55, .07, 8, 32), gold); em.position.set(0, 5.35, 0); g.add(em);
  for (let k = 0; k < 8; k++) { const sp = mesh(GEO.box, gold, [.04, 1.05, .04], [0, 5.35, 0], [0, 0, k * Math.PI / 8], g); sp.castShadow = false; }
  gate.emblem = em;
  gate.panels = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(LANE_X[i], 2.6, 0); m.visible = false; g.add(m);
    const gl = new THREE.Sprite(addMat("#ffcf6a", 0)); gl.scale.set(3, 2.2, 1); gl.position.set(LANE_X[i], 2.6, -.05); g.add(gl);
    return { m, gl };
  });
  gate.halo = new THREE.Sprite(addMat("#ffd27a", 0)); gate.halo.scale.set(9, 6, 1); gate.halo.position.y = 2.8; g.add(gate.halo);
}
function setGatePanels(gate, opts, states) {
  gate.panels.forEach((p, i) => {
    if (p.m.material.map) p.m.material.map.dispose();
    p.m.material.map = panelTex(opts[i], i, states ? states[i] : ""); p.m.material.needsUpdate = true; p.m.visible = true;
  });
}
// the guardian statue and the portal at the end of the ring
function buildFinale(tr) {
  const g = group([0, 0, 0], props); tr.finaleObj = g;
  const st = kitFor("Statue", { rock: WORLDS[WI].statue.t ? { t: WORLDS[WI].statue.t, moss: W.rock ? W.rock.moss : [.3, .4, .15], k: 1.1 } : W.rock,
    mat: (m) => { const n = m.clone(); if (W.statue.gold) { n.metalness = .75; n.roughness = .35; n.envMapIntensity = 1; } if (W.statue.lava) { n.emissive.set("#ff5a1a"); n.emissiveMap = TXR.rock_lava_e; n.emissiveIntensity = 1.6; } if (W.statue.glow) { n.emissive.set("#6a5aff"); n.emissiveIntensity = .3; } return n; } });
  if (st) { st.scale.setScalar(.95); st.position.set(0, 0, tr.statueZ); g.add(st); tr.statue = st; }
  // eyes that light up when the guardian awakens
  tr.eyes = [-1, 1].map((s) => { const e = new THREE.Sprite(addMat(W.statue.eyes, 0)); e.scale.set(.85, .85, 1); e.position.set(s * .2, 14.85, tr.statueZ + .9); g.add(e); return e; });
  tr.statueAura = new THREE.Sprite(addMat(W.statue.eyes, 0)); tr.statueAura.scale.set(19, 26, 1); tr.statueAura.position.set(0, 12, tr.statueZ - 2); g.add(tr.statueAura);
  // shrines and trees around the clearing
  [[-8.5, 6, .7], [8, 10, .8]].forEach(([x, dz, s]) => { const sh = kitFor("Shrine"); if (sh) { sh.position.set(x, 0, tr.statueZ + dz); sh.rotation.y = rand(-.5, .5); sh.scale.setScalar(s); g.add(sh); } });
  if (W.leafOn) [[-8.2, 1], [8, -3]].forEach(([x, dz]) => { const t = kitFor("TreeA"); if (t) { t.position.set(x, 0, tr.statueZ + dz); t.rotation.y = rand(0, TAU); t.scale.setScalar(.75); g.add(t); } });
  // the portal of light that leads to the next ring
  const portal = group([0, 0, tr.portalZ], g);
  const ringM = new THREE.Mesh(new THREE.TorusGeometry(2.6, .16, 10, 48), new THREE.MeshStandardMaterial({ color: "#ffc24a", emissive: "#ffa020", emissiveIntensity: .8, metalness: .9, roughness: .3 }));
  ringM.position.y = 2.6; portal.add(ringM);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.45, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, o: { value: .15 }, c: { value: new THREE.Color(W.statue.eyes) } },
    vertexShader: "varying vec2 u; void main(){ u=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform float t,o; uniform vec3 c; varying vec2 u; void main(){ float r=length(u)*2.; float a=atan(u.y,u.x); float s=.5+.5*sin(a*6.+t*3.-r*10.); gl_FragColor=vec4(mix(vec3(1.),c,r)*(1.2-r)*(.6+.4*s)*o*2.,1.); }" }));
  disc.position.y = 2.6; portal.add(disc);
  tr.portal = portal; tr.portalDisc = disc;
}

// ================================================================ THE GAME: running, dodging, shooting, answering, rings
const G = { on: false, state: "", t: 0 };
const SLOW = { easy: .62, medium: .7, hard: .78 };       // gentle slow-motion while a question is showing
const POWER_TIME = 7;
let arrows = [];
const HERO_NAME = () => HEROES[0].name;
// ------------------------------------------------------------ speed streaks for the divine sprint
const streaks = (() => {
  const N = 110, mat = new THREE.MeshBasicMaterial({ color: "#ffe2a8", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.012, .012, 1), mat, N); im.frustumCulled = false; scene.add(im);
  const sp = []; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V3(), s = V3();
  const spawn = (o, any) => { const a = rand(0, TAU), r = rand(1.2, 5); o.x = Math.cos(a) * r; o.y = 1.1 + Math.sin(a) * r * .6; if (o.y < .1) o.y = rand(.1, .5); o.z = any ? rand(-20, 10) : rand(-24, -16); o.l = rand(.8, 2.6); };
  for (let i = 0; i < N; i++) { const o = {}; spawn(o, true); sp.push(o); }
  return {
    update(dt, k, hx, hz, speed) {
      mat.opacity = .4 * k; im.visible = k > .02; if (!im.visible) return;
      for (let i = 0; i < N; i++) { const o = sp[i]; o.z += (speed * 1.6 + 6) * dt; if (o.z > 12) spawn(o, false); p.set(hx + o.x, o.y, hz + o.z); s.set(1, 1, o.l * (.5 + speed / 18)); im.setMatrixAt(i, M.compose(p, q, s)); }
      im.instanceMatrix.needsUpdate = true;
    },
  };
})();

// ------------------------------------------------------------ starting a game and a ring
function newGame() {
  const lv = LEVEL();
  Object.assign(G, {
    on: true, state: "intro", ring: 1, z: 0, x: 0, lane: 1, y: 0, vy: 0, speed: 0, time: lv.start, score: 0, coins: 0, gems: 0, totems: 0,
    right: 0, asked: 0, streak: 0, best: 0, power: .35, powerT: 0, powerIntro: 0, danger: 0, lives: 3, invuln: 0, slowmo: 1, shakeT: 0,
    arrowCD: 0, slideT: 0, air: null, wallrun: null, fallT: 0, caughtT: 0, q: null, gateIdx: 0, t: 0, introT: 0, hints: {}, roll: 0,
    stepT: 0, lastTick: 99, finale: 0, won: false, ringsDone: 0, dist: 0,
    statueAwake: false, portalOpen: false, powerReadyShown: false, portalBuilt: false, cats: [], hintSlow: 0,
  });
  PZ.reset();
  if (!hero) { buildHero(); }
  scene.add(hero.root);
  startRing(1);
  heroPlay("Idle", 0);
}
function startRing(n) {
  G.ring = n;
  // clear the old ring
  while (props.children.length) props.remove(props.children[0]);
  arrows.forEach((a) => scene.remove(a.obj)); arrows = [];
  track = makeTrack(n);
  applyWorld(n - 1, track.len);
  obstacleMats();
  track.gates.forEach(buildGate);
  streamTrack(0);
  buildFinale(track);
  Object.assign(G, { z: 0, x: 0, lane: 1, y: 0, vy: 0, air: null, wallrun: null, slideT: 0, q: null, gateIdx: 0, finale: 0, danger: Math.min(G.danger, .2) });
  G.baseSpeed = LEVEL().speed * (1 + .07 * (n - 1));
  hero.root.position.set(0, 0, 0); hero.root.rotation.set(0, Math.PI, 0);
  updateSegs(0, segPlan);
  audio.startMusic(n);
  ui.ring();
}
const segPlan = (i) => { const zc = -i * SEG - SEG / 2; return { wide: track && zc < track.end + 55 && zc > track.end - 120 }; };
const tierNow = () => clamp(G.ring + LEVEL().tier, 1, 9);
function nextCat() { if (!G.cats || !G.cats.length) G.cats = shuffle(["maths", "riddles", "stories"]); return G.cats.shift(); }

// ------------------------------------------------------------ controls
const canAct = () => G.on && S.mode === "play" && !S.paused && ["run"].includes(G.state);
function steer(dir) {
  if (!canAct() || G.wallrun) return;
  const nl = clamp(G.lane + dir, 0, 2);
  if (nl !== G.lane) { G.lane = nl; audio.play("swish"); G.roll = -dir * .2; }
}
function jump() {
  if (!canAct() || G.wallrun) return;
  if (G.y > .05 || G.air) return;
  // a low wall just ahead: vault over it instead
  const wall = track.obst.find((o) => o.type === "wall" && !o.gone && o.z < G.z && o.z > G.z - Math.max(5, G.speed * .55));
  G.slideT = 0;
  if (wall) { G.air = "vault"; G.vy = 7.2; heroPlay("Vault", .08, 1.15); audio.play("vault"); audio.play("voice", "hah"); }
  else { G.air = "jump"; G.vy = 8.8; heroPlay("RunJump", .08, 1); audio.play("jump"); audio.play("voice", "hup"); }
}
function slide() {
  if (!canAct() || G.wallrun) return;
  if (G.air) { G.vy = Math.min(G.vy, -9); return; }       // swipe down in the air: drop fast
  if (G.slideT > 0) return;
  G.slideT = .85; heroPlay("Slide", .08, 1); audio.play("slide"); audio.play("swish"); dust(V3(G.x, 0, G.z), dustCol(), 3, 1.3);
}
function shoot() {
  if (!canAct() || G.arrowCD > 0 || G.slideT > 0) return;
  G.arrowCD = .7;
  heroShoot(); audio.play("draw");
  setTimeout(() => { if (G.on && hero) { fireArrow(); audio.play("twang"); } }, 380);
}
function usePower() {
  if (!canAct()) return;
  if (G.power < 1) { ui.toast(t("powerNotReady"), 900, "bad"); return; }
  if (G.q) { ui.toast(t("powerAfterQ"), 1100); return; }
  G.power = 0; G.powerT = POWER_TIME; G.powerIntro = .95; G.powerReadyShown = false;
  heroPlay("Power", .1, 1); audio.play("power"); setTimeout(() => G.on && audio.play("voice", "haa"), 380);
  sparkle(V3(G.x, 1.2, G.z), "#ffd27a", 30, 4, 1, .45);
  ui.flash("gold"); ui.toast(`✨ ${t("powerOn")}`, 1500, "power"); buzz(40);
}
const dustCol = () => (W.key === "desert" ? "#e8c48a" : W.key === "fire" ? "#5a3a30" : W.key === "celestial" ? "#d8d0ff" : W.key === "gold" ? "#f0d8a0" : "#cdb48a");

// ------------------------------------------------------------ arrows
function fireArrow() {
  const from = V3(); hero.bow.getWorldPosition(from);
  const target = track.obst.filter((o) => o.type === "totem" && !o.gone && o.z < G.z - 2 && o.z > G.z - 48).sort((a, b) => b.z - a.z)[0];
  const to = target ? V3(LANE_X[target.lane], 1.8, target.z) : V3(G.x, 1.6, G.z - 60);
  const obj = makeArrowMesh(); obj.position.copy(from); obj.lookAt(to); scene.add(obj);
  const trail = new THREE.Sprite(addMat("#ffd27a", .8)); trail.scale.set(.5, .5, 1); obj.add(trail);
  arrows.push({ obj, v: to.clone().sub(from).normalize().multiplyScalar(70), target, life: 1.2 });
  audio.play("arrow");
}
function stepArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i];
    a.obj.position.addScaledVector(a.v, dt); a.life -= dt;
    if (Math.random() < .6) sparkle(a.obj.position, "#ffcf6a", 1, .3, .25, .18);
    const tg = a.target;
    if (tg && !tg.gone && a.obj.position.z <= tg.z + .3) { smashTotem(tg); a.life = 0; }
    if (a.life <= 0) { scene.remove(a.obj); arrows.splice(i, 1); }
  }
}
function smashTotem(o) {
  o.gone = true;
  const p = V3(LANE_X[o.lane], 1.4, o.z);
  smoke(p, "#1a0a22", 10, 1.6, 1.1, 1.4); sparkle(p, "#ff5a3a", 16, 4, .8, .35); sparkle(p, "#ffd27a", 10, 3, .7, .3);
  props.remove(o.obj);
  G.totems++; G.score += 60; G.power = Math.min(1, G.power + .1);
  audio.play("totem"); ui.pop("+60", "#ffd27a");
}

// ------------------------------------------------------------ every frame
function gameFrame(dt) {
  G.t += dt;
  const st = G.state;
  // slow motion while a question shows, quick return afterwards
  const slowT = G.q ? SLOW[S.level] : G.hintSlow > 0 ? .75 : 1;
  if (G.hintSlow > 0) G.hintSlow -= dt;
  G.slowmo = damp(G.slowmo, slowT, G.q ? 4 : 6, dt);
  const rdt = dt * G.slowmo;
  // the clock
  if (["run"].includes(st)) {
    G.time -= rdt;
    const s = Math.ceil(G.time);
    if (G.time <= 10 && s !== G.lastTick && s >= 0) { G.lastTick = s; audio.play("tick", s <= 5); }
    if (G.time <= 0) { G.time = 0; caught(true); }
  }
  if (G.invuln > 0) G.invuln -= dt;
  if (G.arrowCD > 0) G.arrowCD -= dt;
  if (st === "intro") introFrame(dt);
  else if (st === "run") runFrame(dt, rdt);
  else if (st === "fall") fallFrame(dt);
  else if (st === "caught") caughtFrame(dt);
  else if (st === "portal") portalFrame(dt);
  else if (st === "end") endFrame(dt);
  // the hero
  hero.root.position.set(G.x, G.y, G.z);
  G.roll = damp(G.roll, G.wallrun ? -G.wallrun.side * .42 : 0, G.wallrun ? 6 : 8, dt);
  hero.root.rotation.set(0, Math.PI, G.roll);
  heroUpdate(rdt * (G.powerT > 0 && st === "run" ? 1 : 1), V3(G.x, G.y, G.z), G.speed);
  // aura of the divine power
  const pw = G.powerT > 0 ? 1 : 0;
  hero.ghostOn = damp(hero.ghostOn || 0, pw && G.powerIntro <= 0 ? 1 : 0, 4, dt);
  hero.aura.visible = pw > 0 || G.invuln > 0;
  if (hero.aura.visible) {
    const k = pw ? 1 : .5 + .5 * Math.sin(G.t * 20);
    hero.glowS.material.opacity = .55 * k; hero.shield.material.uniforms.t.value = G.t; hero.shield.visible = true;
    hero.rings.forEach((r, i) => { r.rotation.z += dt * (2 + i); r.material.opacity = .45 * k; r.position.y = .1 + ((G.t * .8 + i * .33) % 1) * 2; });
  }
  heroLight.position.set(G.x, 1.8, G.z); heroLight.intensity = damp(heroLight.intensity, pw ? 2.5 : W.key === "night" ? 1.2 : 0, 4, dt);
  streaks.update(dt, hero.ghostOn, G.x, G.z, G.speed);
  // the demon
  demon.update(dt, G.x, G.z, G.danger, G.speed, st === "caught");
  ui.danger(G.danger);
  // the world around
  updateSegs(G.z, segPlan);
  stepWorld(dt, G.t, G.z);
  stepArrows(dt);
  for (const p of track.picks) if (!p.got && p.obj && Math.abs(p.z - G.z) < 60) { p.spin.rotation.y += dt * 3; p.obj.position.y = p.y + Math.sin(G.t * 3 + p.z) * .08; }
  for (const o of track.obst) if (o.totem && !o.gone && Math.abs(o.z - G.z) < 60) { o.eye.material.opacity = .7 + .3 * Math.sin(G.t * 8 + o.z); if (Math.random() < dt * 3) smoke(V3(LANE_X[o.lane], rand(.5, 2.4), o.z), "#1a0a22", 1, .8, .9, .5); }
  for (const o of track.obst) if (o.glow) o.glow.material.opacity = .5 + .4 * Math.sin(G.t * 6);
  track.gates.forEach((g) => { if (g.emblem) g.emblem.rotation.z += dt * .8; });
  if (track.portalDisc) track.portalDisc.material.uniforms.t.value = G.t;
  placeSun(V3(G.x, 0, G.z - 6), W.sunV);
  if (G.shakeT > 0) { G.shakeT -= dt; camera.position.x += rand(-.14, .14) * G.shakeT * 3; camera.position.y += rand(-.1, .1) * G.shakeT * 3; }
  streamTrack(G.z);
  // tidy up what is far behind
  for (const o of track.obst) if (o.obj && o.obj.parent && o.z > G.z + 16 + (o.len || 0)) props.remove(o.obj);
  for (const p of track.picks) if (!p.got && p.obj && p.z > G.z + 12) { props.remove(p.obj); p.got = true; }
  ui.hud();
}
// build obstacles and treasures only when they come near (keeps the scene light)
function streamTrack(z) {
  const far = z - 165;
  for (const o of track.obst) if (!o.obj && !o.gone && o.z > far && o.z < z + 20) buildObstacle(o);
  for (const p of track.picks) if (!p.obj && !p.got && p.z > far && p.z < z + 12) buildPick(p);
}
function runCam(dt, k = 6) {
  const portrait = R.h > R.w;
  const pw = G.powerT > 0 && G.powerIntro <= 0;
  let back = (portrait ? 7.2 : 6.0) + (pw ? 1.2 : 0), up = (portrait ? 3.7 : 3.1) + (G.q ? .5 : 0);
  let lookY = 1.3 + G.y * .3, lookZ = G.z - 7;
  if (G.finale > 0) { const f = G.finale; back += f * 2.5; up -= f * 1.2; lookY += f * 5; lookZ -= f * 8; }
  camera.position.x = damp(camera.position.x, G.x * .55, k, dt);
  camera.position.y = damp(camera.position.y, up + G.y * .35, k, dt);
  camera.position.z = damp(camera.position.z, G.z + back, k * 1.6, dt);
  camera.lookAt(G.x * .65, lookY, lookZ);
  const fov = camera.userData.baseFov + (pw ? 12 : 0) + (G.q ? -3 : 0);
  if (Math.abs(camera.fov - fov) > .05) { camera.fov = damp(camera.fov, fov, 4, dt); camera.updateProjectionMatrix(); }
}
function introFrame(dt) {
  G.introT += dt;
  const k = easeInOut(clamp(G.introT / 3.4, 0, 1));
  const portrait = R.h > R.w;
  // swoop from in front of the hero to behind him
  const a = (1 - k) * 2.6;
  camera.position.set(Math.sin(a) * lerp(4.2, .01, k), lerp(1.7, portrait ? 3.7 : 3.1, k), Math.cos(a) * lerp(-4.2, -(portrait ? 7.2 : 6), k) * -1);
  camera.lookAt(0, lerp(1.4, 1.3, k), lerp(0, -7, k));
  if (G.introT < 2.6) heroPlay(G.introT > .4 ? "Cheer" : "Idle", .3);
  [.5, 1.3, 2.1].forEach((s, i) => { if (G.introT - dt < s && G.introT >= s) { audio.play("count", i === 2); ui.count(3 - i); } });
  if (G.introT >= 2.9 && G.introT - dt < 2.9) { ui.count(0); audio.play("conch", 1.6); demon.roar(); G.danger = .55; }
  if (G.introT >= 3.4) { G.state = "run"; G.speed = G.baseSpeed * .4; heroPlay("Run", .25); ui.toast(t("swipe"), 2800); setTimeout(() => { if (G.on) G.danger = Math.min(G.danger, .3); }, 1200); }
  demon.update(dt, 0, 0, G.danger, 0, false);
}
function runFrame(dt, rdt) {
  const tr = track;
  // speed
  if (G.powerIntro > 0) { G.powerIntro -= dt; if (G.powerIntro <= 0) heroPlay("Sprint", .15, 1.35); }
  if (G.powerT > 0 && G.powerIntro <= 0) { G.powerT -= dt; if (G.powerT <= 0) { G.powerT = 0; heroPlay("Run", .3); ui.toast(t("powerOff"), 900); } }
  const prog = clamp(G.z / tr.end, 0, 1);
  const target = G.baseSpeed * (1 + prog * .12) * (G.powerT > 0 ? (G.powerIntro > 0 ? .35 : 2.1) : 1) * (G.finale > .5 && !G.q ? .9 : 1);
  G.speed = damp(G.speed, target, G.powerT > 0 ? 3 : 1.4, dt);
  const z0 = G.z, dz = G.speed * rdt;
  G.z -= dz; G.dist += dz; G.score += dz * .5;
  // sideways
  const tx = G.wallrun ? G.wallrun.side * 3.0 : LANE_X[G.lane];
  G.x = damp(G.x, tx, G.wallrun ? 9 : 13, dt);
  // up and down
  if (G.air) {
    G.vy -= 24 * rdt; G.y += G.vy * rdt;
    if (G.y <= 0) {
      const pit = overPit(G.z);
      if (pit && G.powerT <= 0) { startFall(pit); return; }
      G.y = 0; G.vy = 0; G.air = null; audio.play("land"); audio.play("step", { surf: W.key, heavy: true }); dust(V3(G.x, 0, G.z), dustCol(), 3);
      if (G.slideT <= 0) heroPlay(G.powerT > 0 && G.powerIntro <= 0 ? "Sprint" : "Run", .12, G.powerT > 0 ? 1.35 : 1);
    }
  } else if (G.slideT > 0) {
    G.slideT -= rdt;
    if (G.slideT <= 0) heroPlay(G.powerT > 0 && G.powerIntro <= 0 ? "Sprint" : "Run", .15, G.powerT > 0 ? 1.35 : 1);
    if (Math.random() < .4) dust(V3(G.x + rand(-.3, .3), 0, G.z + .4), dustCol(), 1, .8);
  }
  // wall-run zones and pits
  for (const o of tr.obst) {
    if (o.type !== "wallrun" || o.done) continue;
    if (z0 >= o.z && G.z < o.z && !G.wallrun) {
      const onSide = (o.side < 0 && G.lane === 0) || (o.side > 0 && G.lane === 2);
      if (onSide || G.powerT > 0) { G.wallrun = o; G.air = null; G.vy = 0; heroPlay("Run", .1, 1.3); audio.play("wallrun"); ui.pop(t("wallRun"), "#ffd27a"); }
    }
    if (G.wallrun === o) {
      G.y = damp(G.y, .55, 10, dt);
      if (Math.random() < .5) sparkle(V3(G.x + o.side * .3, G.y + .2, G.z + .3), "#ffd27a", 1, 1, .3, .15);
      if (G.z < o.z - o.len - .5) { G.wallrun = null; o.done = true; G.air = "jump"; G.vy = 3; G.lane = o.side < 0 ? 0 : 2; G.score += 80; ui.pop("+80", "#ffd27a"); }
    }
  }
  if (!G.air && !G.wallrun && G.y <= .01) { const pit = overPit(G.z); if (pit && G.powerT <= 0) { startFall(pit); return; } }
  if (!G.air && !G.wallrun) G.y = damp(G.y, 0, 12, dt);
  // the stride keeps pace with the ground; footsteps and breaths land on the real foot contacts
  const cur = hero.shooting ? hero.shooting.legs : hero.cur, cn = hero.curName;
  if (cn === "Run" && cur) cur.timeScale = clamp(.75 + G.speed / 40, .9, 1.25);
  if ((cn === "Run" || cn === "Sprint") && !G.air && G.slideT <= 0 && cur) {
    const ph = (cur.time % cur.getClip().duration) / cur.getClip().duration, prev = G.lastPh ?? ph;
    const contacts = hero.contacts[cn];
    contacts.forEach((c, k) => {
      if ((prev < c && ph >= c) || (prev > ph && (c >= prev || c < ph))) {
        audio.play("step", { surf: W.key, wall: !!G.wallrun, fast: cn === "Sprint" });
        if (Math.random() < .5) dust(V3(G.x + (k ? -.15 : .15), 0, G.z + .2), dustCol());
        G.steps = (G.steps || 0) + 1;
        if (G.steps % 2 === 0) audio.play("breath", { hard: G.danger > .5 || cn === "Sprint", k: G.steps % 4 === 0 });
      }
    });
    G.lastPh = ph;
  } else G.lastPh = null;
  // bumping into things (swept between the last and this position)
  const H = G.slideT > 0 ? .85 : 1.75;
  for (const o of tr.obst) {
    if (o.gone || o.hit || o.type === "gap" || o.type === "wallrun") continue;
    if (!(o.z <= z0 + .4 && o.z >= G.z - .4)) continue;
    let hit = false;
    if (o.type === "block" || o.type === "totem") hit = Math.abs(LANE_X[o.lane] - G.x) < 1.05 && G.y < (o.type === "block" ? 1.7 : 2.2);
    else if (o.type === "log") { const x0 = o.span === 3 ? -3.6 : LANE_X[o.lane] - 1.1, x1 = o.span === 3 ? 3.6 : LANE_X[o.lane + o.span - 1] + 1.1; hit = G.x > x0 && G.x < x1 && G.y < .62; }
    else if (o.type === "wall") hit = G.y < .9;
    else if (o.type === "arch") hit = G.y + H > 1.55;
    if (!hit) continue;
    if (G.powerT > 0) { smashObstacle(o); continue; }
    o.hit = true; bump(o);
  }
  // treasures (pulled in by the divine power)
  const mag = G.powerT > 0 ? 3.6 : 0;
  for (const p of tr.picks) {
    if (p.got || p.z > z0 + 1.2 || p.z < G.z - 1.2 - mag) continue;
    const dx = p.x - G.x, dy = p.y - (G.y + .9);
    if ((Math.abs(dx) < .95 && Math.abs(dy) < 1.15 && Math.abs(p.z - G.z) < 1.3) || (mag && Math.hypot(dx, p.z - G.z) < mag)) collect(p);
  }
  // answer gates
  gateLogic(z0);
  if (TEST && window.__auto) autopilot();
  // first time something new appears: a hint and a moment of slow motion
  for (const o of tr.obst) {
    if (o.hinted || o.gone || o.z > G.z || o.z < G.z - 30) continue;
    o.hinted = true;
    if (!G.hints[o.type]) { G.hints[o.type] = 1; ui.hint(o.type); G.hintSlow = .8; }
  }
  // danger fades while running cleanly
  if (G.danger >= .999) { caught(false); return; }
  G.danger = Math.max(0, G.danger - dt * .035);
  // the guardian at the end of the ring
  finaleLogic(dt);
  runCam(dt);
}
function overPit(z) {
  return track.obst.find((o) => (o.type === "gap" || o.type === "wallrun") && !o.gone && z < o.z - .3 && z > o.z - o.len + .3 && !(G.wallrun === o));
}
function smashObstacle(o) {
  o.gone = true;
  const p = V3(o.lane !== undefined ? LANE_X[o.lane] : G.x, 1, o.z);
  sparkle(p, "#ffd27a", 18, 5, .8, .4); dust(p, dustCol(), 4, 1.5);
  if (o.type === "totem") { smashTotem(o); return; }
  props.remove(o.obj); audio.play("smash"); G.score += 30; ui.pop("+30", "#ffd27a"); G.shakeT = .15;
}
function bump(o) {
  if (G.invuln > 0) return;
  G.time = Math.max(0, G.time - 3);
  G.danger = Math.min(1, G.danger + .42); G.speed *= .4; G.invuln = 1.2; G.shakeT = .35; G.streak = Math.min(G.streak, G.streak);
  G.air = null; G.vy = 0; G.slideT = 0;
  heroPlay("Stumble", .06, 1.3); setTimeout(() => { if (G.on && G.state === "run" && !G.air && G.slideT <= 0) heroPlay(G.powerT > 0 ? "Sprint" : "Run", .2); }, 520);
  audio.play("hit"); audio.play("voice", "oof"); buzz(70); demon.roar();
  ui.toast(`${t("hit")} ${t("minusTime", { n: 3 })}`, 900, "bad");
  sparkle(V3(G.x, 1, G.z - .4), "#ffffff", 8, 3, .4, .3);
  if (o.type === "totem") smoke(V3(G.x, 1.2, G.z - .5), "#1a0a22", 8, 1.4, 1, 1);
}
function collect(p) {
  p.got = true; if (p.obj) props.remove(p.obj);
  const pos = V3(p.x, p.y, p.z);
  if (p.type === "coin") { G.coins++; G.score += 10; G.power = Math.min(1, G.power + .006); audio.play("coin", G.coins % 5); sparkle(pos, "#ffd23f", 4, 2, .4, .22); }
  else if (p.type === "gem") { G.gems++; G.score += 50; G.power = Math.min(1, G.power + .22); audio.play("gem"); sparkle(pos, "#4fe0ff", 14, 3, .7, .35); ui.pop("💎 +50", "#6ff0ff"); }
  else { G.time += 3; G.score += 20; audio.play("lotus"); sparkle(pos, "#ff8fc2", 14, 3, .8, .4); ui.timePop(3); }
  if (G.power >= 1 && !G.powerReadyShown) { G.powerReadyShown = true; ui.toast(`✨ ${t("powerReady")}`, 1500, "power"); audio.play("ready"); }
}

// ------------------------------------------------------------ questions on the answer gates
function gateLogic(z0) {
  const gate = track.gates[G.gateIdx]; if (!gate) return;
  const show = G.baseSpeed * SLOW[S.level] * 7 + 16;
  if (!G.q && G.z < gate.z + show) askAt(gate);
  if (G.q && G.z < gate.z) resolveGate(gate);
  else if (!G.q && G.z < gate.z - 1) G.gateIdx++;          // a gate left behind (after a fall or a jump in the track)
}
function askAt(gate) {
  if (G.powerT > 0) { G.powerT = Math.min(G.powerT, .01); }
  const pz = PZ.make(nextCat(), tierNow(), HERO_NAME());
  // three answers: the right one and two others, placed on random lanes
  const wrongs = shuffle([0, 1, 2, 3].filter((i) => i !== pz.answer)).slice(0, 2);
  const order = shuffle([pz.answer, ...wrongs]);
  G.q = { gate, pz, order, lane: order.indexOf(pz.answer), t: 0 };
  G.asked++;
  setGatePanels(gate, order.map((i) => L3(pz.options[i])));
  gate.halo.material.opacity = .25;
  gate.panels.forEach((p) => { p.gl.material.opacity = .35; });
  ui.question(G.q);
  audio.play(gate.final ? "gong" : "question");
  if (gate.final) { ui.say("guard", pick(TALK.guardHello)); G.statueAwake = true; }
}
// tap an answer: Abhimanyu takes that lane and the gate answers at once
function answerNow(i) {
  if (!G.q || G.state !== "run" || G.wallrun) return;
  G.lane = clamp(i, 0, 2); G.roll = (G.x < LANE_X[G.lane] ? -1 : 1) * .2; audio.play("swish");
  resolveGate(G.q.gate);
}
function refreshGateText() { if (G.q) setGatePanels(G.q.gate, G.q.order.map((i) => L3(G.q.pz.options[i]))); }
function resolveGate(gate) {
  const q = G.q, chosen = clamp(G.lane, 0, 2), ok = chosen === q.lane;
  const lv = LEVEL();
  setGatePanels(gate, q.order.map((i) => L3(q.pz.options[i])), [0, 1, 2].map((i) => (i === q.lane ? "right" : i === chosen ? "bad" : "")));
  ui.answer(chosen, ok, q.lane);
  const pos = V3(LANE_X[chosen], 2.6, gate.z);
  if (ok) {
    G.right++; G.streak++; G.best = Math.max(G.best, G.streak);
    const quick = q.t < 6, mult = 1 + Math.min(4, G.streak - 1) * .25;
    const pts = Math.round((100 * G.ring + (quick ? 50 : 0)) * mult), gain = Math.max(5, lv.gain - (G.ring - 1));
    G.score += pts; G.time += gain; G.power = Math.min(1, G.power + .34); G.danger = Math.max(0, G.danger - .3);
    sparkle(pos, "#ffd23f", 34, 5, 1, .45); sparkle(pos, "#ffffff", 14, 4, .7, .3);
    audio.play("correct"); setTimeout(() => G.on && audio.play("voice", "yes"), 200); buzz(25); ui.timePop(gain); praise(t("correct"), quick ? "⚡ +50" : G.streak >= 2 ? t("streak", { n: G.streak }) : `+${pts}`, G.streak >= 3);
    gate.panels.forEach((p, i) => { if (i !== q.lane) p.m.visible = false; });
    if (gate.final) openPortal();
    G.gateIdx++;
  } else {
    G.streak = 0; G.time = Math.max(0, G.time - lv.lose);
    G.danger = Math.min(1, G.danger + .35); G.shakeT = .3;
    smoke(pos, "#1a0a22", 12, 1.6, 1, 1); sparkle(pos, "#ff4a3a", 16, 4, .7, .35);
    audio.play("wrong"); buzz([40, 40, 40]); demon.roar(); ui.timePop(-lv.lose);
    if (gate.final) {
      // the guardian is not satisfied: a new question rises further on
      ui.say("guard", pick(TALK.guardFail));
      const shift = 62;
      gate.z = G.z - shift + 30; gate.obj.position.z = gate.z;
      track.statueZ -= shift; track.portalZ -= shift; track.end -= shift; track.finaleObj.position.z -= shift;
      ui.flash("white");
    } else G.gateIdx++;
  }
  G.q = null;
  if (ok || !gate.final) setTimeout(() => { if (gate.obj) gate.panels.forEach((p) => { p.m.visible = false; p.gl.material.opacity = 0; }); gate.halo.material.opacity = 0; }, 450);
  setTimeout(() => ui.closeQuestion(), ok ? 900 : 1400);
  if (G.power >= 1 && !G.powerReadyShown) { G.powerReadyShown = true; setTimeout(() => G.on && ui.toast(`✨ ${t("powerReady")}`, 1500, "power"), 1000); audio.play("ready"); }
}
// ------------------------------------------------------------ the guardian statue and the portal
function finaleLogic(dt) {
  const tr = track, d = G.z - tr.statueZ;
  G.finale = damp(G.finale, d < 110 ? clamp((110 - d) / 60, 0, 1) * (G.q ? .6 : 1) : 0, 2, dt);
  const awake = G.statueAwake ? 1 : 0;
  tr.eyes.forEach((e) => { e.material.opacity = damp(e.material.opacity, awake * (.8 + .2 * Math.sin(G.t * 9)), 3, dt); });
  tr.statueAura.material.opacity = damp(tr.statueAura.material.opacity, (G.portalOpen ? .35 : awake * .12), 2, dt);
  tr.portalDisc.material.uniforms.o.value = damp(tr.portalDisc.material.uniforms.o.value, G.portalOpen ? 1 : .12, 2, dt);
  if (G.z < tr.portalZ + .5 && G.portalOpen) enterPortal();
}
function openPortal() {
  G.portalOpen = true;
  setTimeout(() => G.on && ui.say("guard", pick(TALK.guardPass)), 300);
  audio.play("portal");
}
function enterPortal() {
  G.state = "portal"; G.portalT = 0; G.ringsDone = G.ring;
  ui.flash("white"); audio.play("ring");
  G.score += 500 * G.ring;
  hero.ghostOn = 0; G.powerT = 0;
  if (G.ring >= 7) { victory(); return; }
  ui.ringMap(G.ring, G.ring + 1);
}
function portalFrame(dt) {
  G.portalT += dt;
  if (G.portalT > .9 && !G.portalBuilt) { G.portalBuilt = true; G.statueAwake = false; G.portalOpen = false; startRing(G.ring + 1); camera.position.set(0, 3.1, 6); }
  if (G.portalBuilt) runCam(dt);
  if (G.portalT > 3.0) {
    G.portalBuilt = false; ui.ringMap(null); ui.say(null);
    G.state = "run"; G.speed = G.baseSpeed * .5; heroPlay("Run", .2);
    ui.ringBanner();
  }
}

// ------------------------------------------------------------ falling, being caught, coming back
function startFall(pit) {
  if (G.state !== "run") return;
  G.state = "fall"; G.fallT = 0; G.fallPit = pit; G.vy = 0; G.air = null; G.wallrun = null;
  heroPlay("Caught", .1, 1.4); audio.play("fall"); audio.play("voice", "aah"); buzz([80, 40, 80]);
}
function fallFrame(dt) {
  G.fallT += dt;
  G.vy -= 18 * dt; G.y += G.vy * dt; G.z -= G.speed * .3 * dt;
  runCam(dt, 3);
  if (G.fallT > 1.3) loseLife(() => { G.z = G.fallPit.z - G.fallPit.len - 2; G.y = 0; G.x = LANE_X[G.lane]; camera.position.set(G.x, 3.1, G.z + 6); });
}
function caught(timeUp) {
  if (G.state === "caught" || G.state === "end") return;
  G.state = "caught"; G.caughtT = 0; G.timeUp = timeUp;
  G.air = null; G.wallrun = null; G.slideT = 0; G.vy = 0;
  heroPlay("Caught", .12); demon.roar(); audio.play("caught"); setTimeout(() => G.on && audio.play("voice", "aah"), 250); buzz([100, 50, 100]);
  ui.caught(timeUp);
}
function caughtFrame(dt) {
  G.caughtT += dt; G.speed = damp(G.speed, 0, 4, dt); G.z -= G.speed * dt; G.y = damp(G.y, 0, 8, dt);
  camera.position.lerp(V3(G.x + 2.6, 2.4, G.z + 4.8), .04); camera.lookAt(G.x, 1, G.z);
  if (G.caughtT > 1.9) { if (G.timeUp) endGame(); else loseLife(() => {}); }
}
function loseLife(place) {
  G.lives--;
  ui.hud(true);
  if (G.lives <= 0) { endGame(); return; }
  place();
  G.state = "run"; G.danger = .25; G.invuln = 2.6; G.speed = G.baseSpeed * .3; G.slideT = 0; G.air = null;
  heroPlay("Power", .1, 1.2); setTimeout(() => { if (G.on && G.state === "run") heroPlay("Run", .25); }, 900);
  sparkle(V3(G.x, 1.2, G.z), "#ffd27a", 30, 4, 1, .45); ui.flash("gold"); audio.play("revive");
  ui.toast(t("lifeLost", { n: G.lives }), 1600, "bad");
}

// ------------------------------------------------------------ the end
function victory() {
  G.won = true; G.state = "end"; G.endT = 0;
  const bonus = Math.round(G.time) * 20; G.timeBonus = bonus; G.score += bonus;
  audio.stopMusic(); audio.play("victory");
  heroPlay("Cheer", .3); ui.say(null);
  ui.victoryFx();
  setTimeout(() => G.on && ui.results(true), 3000);
}
function endGame() {
  if (G.state === "end") return;
  G.state = "end"; G.endT = 0; G.won = false;
  audio.stopMusic(); audio.play("timeup");
  heroPlay("Sad", .3);
  ui.closeQuestion(); ui.say(null);
  setTimeout(() => G.on && ui.results(false), 2200);
}
function endFrame(dt) {
  G.endT += dt; G.slowmo = 1;
  if (G.won) { camera.position.lerp(V3(G.x + 2.2, 1.9, G.z - 4.5), .03); camera.lookAt(G.x, 1.3, G.z); }
  else { camera.position.lerp(V3(G.x + 3, 2.4, G.z + 4.5), .03); camera.lookAt(G.x, 1, G.z); }
}

// ------------------------------------------------------------ test only: a robot that plays the game
function autopilot() {
  const A = window.__auto;
  if (G.q) { const want = A.wrong && !G.q.decided ? (G.q.lane + 1) % 3 : G.q.lane; G.q.decided = true; if (A.tap && G.q.t > 1.2) { answerNow(want); return; } if (G.lane !== want) steer(want > G.lane ? 1 : -1); return; }
  if (G.power >= 1 && A.power) usePower();
  const ahead = track.obst.filter((o) => !o.gone && o.z < G.z - .5 && o.z > G.z - 26).sort((a, b) => b.z - a.z);
  const busyLane = (l, near) => ahead.some((o) => (o.type === "block" || o.type === "totem") && o.lane === l && o.z > G.z - near);
  for (const o of ahead) {
    const d = G.z - o.z;
    if (o.type === "wallrun") { const want = o.side < 0 ? 0 : 2; if (G.lane !== want) steer(want > G.lane ? 1 : -1); return; }
    if (o.type === "totem" && o.lane === G.lane && G.arrowCD <= 0 && d < 40) { shoot(); }
    if ((o.type === "block" || o.type === "totem") && o.lane === G.lane && d < G.speed * .9) {
      const opts = [G.lane - 1, G.lane + 1].filter((l) => l >= 0 && l <= 2 && !busyLane(l, 14));
      if (opts.length) steer(opts[0] > G.lane ? 1 : -1);
      return;
    }
    const covers = o.type === "log" ? (o.span === 3 || (G.lane >= o.lane && G.lane < o.lane + o.span)) : true;
    if ((o.type === "log" && covers) || o.type === "wall" || o.type === "gap") { if (d < Math.max(3.2, G.speed * .32)) jump(); return; }
    if (o.type === "arch") { if (d < Math.max(2.5, G.speed * .2)) slide(); return; }
  }
}

// ================================================================ THE OPENING SCENE: the hero looks up at the guardian
const menu = { t: 0, on: false };
function buildMenuScene() {
  menu.on = true;
  track = { len: 120, end: -80, statueZ: -50, portalZ: -30, obst: [], picks: [], gates: [] };
  while (props.children.length) props.remove(props.children[0]);
  applyWorld(0, 200);
  obstacleMats();
  buildFinale(track);
  track.portal.visible = false;
  updateSegs(-10, () => ({ wide: true }));
  if (!hero) buildHero();
  scene.add(hero.root);
  menu.hx = R.h > R.w * 1.05 ? .6 : 2.6; hero.root.position.set(menu.hx, 0, -16); hero.root.rotation.set(0, Math.PI, 0);
  hero.ghostOn = 0; hero.aura.visible = false;
  heroPlay("Idle", 0);
  G.statueAwake = false;
  menu.t = 0; menu.cheer = 0;
}
function menuFrame(dt) {
  menu.t += dt;
  const portrait = R.h > R.w * 1.05;
  // a slow drift behind the hero, looking up at the stone guardian
  const a = Math.sin(menu.t * .12) * .35;
  const cx = (portrait ? .4 : -.6) + Math.sin(a) * 1.2, cy = portrait ? 1.7 : 1.5, cz = -8.2 + Math.cos(a) * 1.2;
  camera.position.x = damp(camera.position.x, cx, 2, dt); camera.position.y = damp(camera.position.y, cy, 2, dt); camera.position.z = damp(camera.position.z, cz, 2, dt);
  camera.lookAt(portrait ? .3 : -11, portrait ? 6.8 : 6.4, -48);
  if (camera.fov !== camera.userData.baseFov) { camera.fov = camera.userData.baseFov; camera.updateProjectionMatrix(); }
  if (menu.cheer > 0) { menu.cheer -= dt; if (menu.cheer <= 0) heroPlay("Idle", .4); }
  // every few seconds the guardian's eyes glow
  const glow = Math.max(0, Math.sin(menu.t * .5)) ** 6;
  track.eyes.forEach((e) => { e.material.opacity = glow; });
  track.statueAura.material.opacity = glow * .12;
  hero.mixer.update(dt);
  menu.hx = portrait ? .6 : 2.6; hero.root.position.set(menu.hx, 0, -16);
  placeSun(V3(0, 0, -30), W.sunV);
  stepWorld(dt, menu.t, -20);
  demon.update(dt, 0, 0, 0, 0, false);
}

// ================================================================ SCREENS, HUD AND MENUS
const app = $("#app");
const toloHome = new Tolo($('[data-tolo="home"]')), toloIntro = new Tolo($('[data-tolo="intro"]'));
const homeSpeech = new Speech($("#home-say")), introSpeech = new Speech($("#intro-say")), talkSpeech = new Speech($("#talk-text"));
function setScreen(name) {
  R.grace = 3;
  app.dataset.screen = name;
  S.mode = name;
  $("#touch").style.display = name === "play" ? "block" : "none";
}
// a picture of the hero's face, rendered once from the 3D model
let heroFace = "";
function makeHeroFace() {
  if (!renderer || !hero) return "";
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight("#fff4e0", "#6a5040", 1.1));
  const d = new THREE.DirectionalLight("#fff", 1.2); d.position.set(1.5, 2, 3); sc.add(d);
  const m = SkeletonUtils.clone(hero.model); sc.add(m);
  const head = REST.Head.p;
  const cam = new THREE.PerspectiveCamera(26, 1, .05, 10);
  cam.position.set(head.x + .25, head.y + .12, head.z + .95); cam.lookAt(head.x, head.y + .08, head.z);
  const rt = new THREE.WebGLRenderTarget(192, 192); rt.texture.encoding = THREE.sRGBEncoding;
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
  const px = new Uint8Array(192 * 192 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 192, 192, px);
  renderer.setRenderTarget(null); rt.dispose(); renderer.setClearColor(W.fog);
  const c = document.createElement("canvas"); c.width = c.height = 192;
  const x = c.getContext("2d"), img = x.createImageData(192, 192);
  for (let y = 0; y < 192; y++) img.data.set(px.subarray((191 - y) * 768, (192 - y) * 768), y * 768);
  x.putImageData(img, 0, 0);
  return c.toDataURL();
}
const emojiFace = (e, bg = "#5a3a20") => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="${bg}"/><text x="50" y="66" font-size="48" text-anchor="middle">${e}</text></svg>`);
const ui = {
  lastHud: {},
  home() {
    const h = HEROES[0];
    $("#hero-line").innerHTML = `${heroFace ? `<img src="${heroFace}" alt="">` : ""}<span><b>${esc(nm(h))}</b><small>${esc(L3(h.title))}</small></span>`;
    $("#levels").innerHTML = LEVELS.map((l) => `<button class="lvl${l.key === S.level ? " on" : ""}" data-act="level" data-k="${l.key}" style="--c:${l.color}">${l.emoji} ${esc(t(l.key))}</button>`).join("");
    const best = S.scores[0];
    $("#best-chip").textContent = best ? `🏆 ${nf(best.score)}` : "🏆 0";
    $("#home-sound").innerHTML = icon(audio.on ? "i-sound" : "i-mute");
    $("#home-hd").textContent = R.hd ? "HD" : "Auto"; $("#home-hd").classList.toggle("on", R.hd);
  },
  hud(force) {
    const L = this.lastHud, tm = Math.max(0, G.time);
    const ts = `${Math.floor(tm / 60)}:${String(Math.floor(tm % 60)).padStart(2, "0")}`;
    if (force || L.ts !== ts) { $("#hud-time b").textContent = ts; L.ts = ts; $("#hud-time").classList.toggle("low", tm <= 10); }
    const sc = Math.round(G.score);
    if (force || L.score !== sc) { $("#hud-score b").textContent = nf(sc); L.score = sc; }
    if (force || L.coins !== G.coins) { $("#hud-coins b").textContent = G.coins; L.coins = G.coins; }
    if (force || L.streak !== G.streak) { const s = $("#hud-streak"); s.textContent = t("streak", { n: G.streak }); s.classList.toggle("on", G.streak >= 2); L.streak = G.streak; }
    if (force || L.lives !== G.lives) { $("#hud-lives").innerHTML = [0, 1, 2].map((i) => `<i class="${i < G.lives ? "on" : ""}">❤</i>`).join(""); L.lives = G.lives; }
    const pw = Math.round(G.power * 100) + (G.powerT > 0 ? 1000 : 0);
    if (force || L.pw !== pw) {
      const f = $("#power-fill"); f.style.strokeDashoffset = String(276.5 * (1 - (G.powerT > 0 ? G.powerT / POWER_TIME : G.power)));
      $("#power-btn").classList.toggle("ready", G.power >= 1 && G.powerT <= 0); $("#power-btn").classList.toggle("active", G.powerT > 0); L.pw = pw;
    }
    const cd = G.arrowCD > 0;
    if (force || L.cd !== cd) { $("#bow-btn").classList.toggle("cool", cd); L.cd = cd; }
    if (track && track.len) $("#ring-prog").style.setProperty("--p", clamp(G.z / track.end, 0, 1));
  },
  danger(v) {
    const k = Math.round(v * 40) / 40;
    if (this.lastHud.dg === k) return; this.lastHud.dg = k;
    $("#danger-vig").style.opacity = String(clamp((v - .3) / .7, 0, 1) * .9);
    $("#shadow-meter i").style.setProperty("--p", v);
    $("#shadow-meter").classList.toggle("hot", v > .65);
  },
  ring() {
    $("#hud-ring b").textContent = t("ringOf", { n: G.ring });
    $("#mini-map").innerHTML = chakraSVG(G.ring, true);
  },
  ringBanner() {
    const b = $("#ring-banner");
    b.innerHTML = `<small>${esc(t("ringOf", { n: G.ring }))}</small><b>${esc(L3(RINGS[G.ring - 1].name))}</b>`;
    b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  },
  count(n) {
    const c = $("#count");
    c.textContent = n ? n : t("go");
    c.className = "count show" + (n ? "" : " go"); void c.offsetWidth;
    if (!n) setTimeout(() => c.classList.remove("show"), 800);
  },
  toast(text, ms = 1200, kind = "") {
    const e = document.createElement("div");
    e.className = "toast " + kind; e.textContent = text;
    $("#toasts").appendChild(e);
    while ($("#toasts").children.length > 3) $("#toasts").firstChild.remove();
    setTimeout(() => e.classList.add("out"), ms);
    setTimeout(() => e.remove(), ms + 400);
  },
  pop(text, color) { popup(text, innerWidth / 2 + rand(-30, 30), innerHeight * .42, color); },
  hint(type) {
    const h = $("#hint"); h.textContent = t("hint_" + type);
    h.classList.remove("show"); void h.offsetWidth; h.classList.add("show");
    clearTimeout(this.hintT); this.hintT = setTimeout(() => h.classList.remove("show"), 2600);
  },
  timePop(n) {
    const e = document.createElement("div");
    e.className = "time-pop" + (n < 0 ? " bad" : ""); e.textContent = n < 0 ? t("minusTime", { n: -n }) : t("plusTime", { n });
    $("#hud-time").appendChild(e); setTimeout(() => e.remove(), 1200);
  },
  flash(kind) { const f = $("#flash-white"); f.className = "flash-white " + (kind || ""); void f.offsetWidth; f.classList.add("on"); },
  say(who, text) {
    const box = $("#talk");
    if (!who) { box.classList.remove("show"); return; }
    const gd = GUARDS[clamp(G.ring - 1, 0, 6)], h = HEROES[0];
    const isHero = who === "hero";
    $("#talk-face").src = isHero ? heroFace : emojiFace(gd.emoji);
    $("#talk-name").textContent = isHero ? nm(h) : nm(gd);
    box.classList.toggle("hero", isHero);
    box.classList.remove("show"); void box.offsetWidth; box.classList.add("show");
    talkSpeech.say(L3(text, { hero: nm(h) }), true);
    audio.play("talk", isHero ? 420 : 200);
    clearTimeout(this.sayT); this.sayT = setTimeout(() => box.classList.remove("show"), 4200);
  },
  // the question card: three answers, matching the three glowing gates
  question(q) {
    const p = $("#puzzle"), pz = q.pz, info = CAT_INFO[pz.cat];
    p.dataset.cat = pz.cat;
    p.innerHTML = `
      <div class="pz-head"><span class="pz-cat">${info.emoji} ${esc(t(info.key))}</span><span class="pz-run">${esc(t("qHint"))}</span></div>
      <p class="pz-q">${esc(L3(pz.text, { hero: nm(HEROES[0]) }))}</p>
      ${pz.display ? `<div class="pz-show">${esc(pz.display)}</div>` : ""}
      <div class="pz-opts lanes">${q.order.map((oi, i) => `<button data-act="ans" data-i="${i}"><kbd>${i + 1}</kbd><span>${esc(L3(pz.options[oi]))}</span></button>`).join("")}</div>`;
    p.classList.remove("show", "done", "shake"); void p.offsetWidth; p.classList.add("show", "top");
    this.markLane();
  },
  markLane() { $$("#puzzle [data-i]").forEach((b) => b.classList.toggle("on", +b.dataset.i === G.lane)); },
  answer(chosen, ok, right) {
    const b = $(`#puzzle [data-i="${chosen}"]`), r = $(`#puzzle [data-i="${right}"]`);
    if (r) r.classList.add("right"); if (!ok && b) b.classList.add("bad");
    $("#puzzle").classList.add("done"); if (!ok) $("#puzzle").classList.add("shake");
    if (ok && r) { const rc = r.getBoundingClientRect(); burst(rc.left + rc.width / 2, rc.top + rc.height / 2, 40, 9); }
  },
  closeQuestion() { $("#puzzle").classList.remove("show"); },
  caught(timeUp) {
    const e = $("#timeup"); e.innerHTML = `<span>${timeUp ? "⌛" : "👹"}</span><b>${esc(timeUp ? t("timeUp") : t("caught"))}</b>`; e.classList.add("show");
    setTimeout(() => e.classList.remove("show"), 1900);
  },
  ringMap(from, to) {
    const m = $("#ring-map");
    if (from === null) { m.classList.remove("show"); return; }
    m.innerHTML = `<div class="rm-card">${chakraSVG(to, false, from)}<h2>${esc(t("ringOf", { n: to }))}</h2><p>${esc(L3(RINGS[to - 1].name))}</p></div>`;
    m.classList.add("show");
  },
  victoryFx() {
    this.flash("white");
    cannons(); setTimeout(() => { for (let i = 0; i < 7; i++) setTimeout(() => firework(rand(.15, .85) * innerWidth, rand(.15, .5) * innerHeight), i * 300); }, 400);
    praise(t("victory"), "", true);
  },
  results(won) {
    const h = HEROES[0];
    $("#res-band").className = "band " + (won ? "won" : "lost");
    $("#res-face").src = heroFace;
    $("#res-title").textContent = won ? t("victory") : t("gameOver");
    $("#res-msg").textContent = won ? t("victoryMsg", { hero: nm(h) }) : t("timeUpMsg", { hero: nm(h), n: G.ring });
    const stats = [["⭐", t("statScore"), nf(G.score)], ["🌀", t("statRings"), `${won ? 7 : G.ring - 1}/7`], ["✅", t("statRight"), `${G.right}/${G.asked}`],
      ["🪙", t("statCoins"), G.coins], ["🏹", t("statTotems"), G.totems], ["🔥", t("statStreak"), G.best]];
    $("#res-stats").innerHTML = stats.map(([e, k, v]) => `<div><em>${e}</em><b>${esc(String(v))}</b><small>${esc(k)}</small></div>`).join("");
    const isBest = !S.scores.length || G.score > S.scores[0].score;
    $("#res-best").textContent = isBest && G.score > 0 ? t("newBest") : "";
    $("#res-save").innerHTML = `<input id="res-name" maxlength="14" placeholder="${esc(t("yourName"))}" value="${esc(S.name)}"><button class="btn btn-gold" data-act="save">💾 ${esc(t("save"))}</button>`;
    $("#res-btns").innerHTML = `<button class="btn btn-dark" data-act="again">↻ ${esc(t("playAgain"))}</button><button class="btn btn-ghost" data-act="tohome">🏠 ${esc(t("home"))}</button><button class="btn btn-ghost" data-act="scores">🏆 ${esc(t("scores"))}</button>`;
    G.saved = false; G.score = Math.round(G.score);
    $("#res-ov").classList.add("show");
  },
  scores(highlight) {
    const rows = S.scores.slice(0, 10);
    $("#sb-body").innerHTML = rows.length ? `<table><thead><tr><th>${esc(t("rank"))}</th><th>${esc(t("who"))}</th><th>🌀</th><th>⭐</th></tr></thead><tbody>${rows.map((r, i) => {
      const lv = LEVELS.find((l) => l.key === r.level) || LEVELS[0];
      return `<tr class="${r.id === highlight ? "me" : ""}"><td>${["🥇", "🥈", "🥉"][i] || i + 1}</td><td>${heroFace ? `<img src="${heroFace}" alt="">` : ""}<span><b>${esc(r.name)}</b><small>${lv.emoji} ${esc(t(lv.key))}</small></span></td><td>${r.won ? "🏆" : r.rings + "/7"}</td><td><b>${nf(r.score)}</b></td></tr>`;
    }).join("")}</tbody></table>` : `<p class="sb-empty">${esc(t("noScores"))}</p>`;
    $("#sb-ov").classList.add("show");
  },
};
// the Chakravyuha seen from above: seven rings, and where the hero is
function chakraSVG(ring, small, from) {
  let s = "";
  for (let r = 0; r < 7; r++) {
    const rad = 46 - r * 6, gap = (r * 52 + 20) % 360, done = r < ring - 1, cur = r === ring - 1;
    const a0 = (gap + 14) * Math.PI / 180, a1 = (gap + 346) * Math.PI / 180;
    const x0 = 50 + Math.cos(a0) * rad, y0 = 50 + Math.sin(a0) * rad, x1 = 50 + Math.cos(a1) * rad, y1 = 50 + Math.sin(a1) * rad;
    s += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${rad} ${rad} 0 1 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" fill="none" stroke="${cur ? "#FFD45C" : done ? "#E2A04A" : "#8C5A2E"}" stroke-width="${cur ? 3.4 : 2.4}" stroke-linecap="round" opacity="${done ? .55 : 1}"/>`;
  }
  const pos = (r) => { const rad = 46 - (r - 1) * 6 - 3, a = ((r - 1) * 52 + 20) * Math.PI / 180; return [50 + Math.cos(a) * rad, 50 + Math.sin(a) * rad]; };
  const [hx, hy] = pos(Math.min(ring, 7));
  let dot;
  if (from && !small) {
    const [fx, fy] = pos(from);
    dot = `<circle r="3.6" fill="#FF5A3C" stroke="#fff" stroke-width="1.2"><animate attributeName="cx" values="${fx.toFixed(1)};${hx.toFixed(1)}" dur="1.6s" fill="freeze"/><animate attributeName="cy" values="${fy.toFixed(1)};${hy.toFixed(1)}" dur="1.6s" fill="freeze"/></circle>`;
  } else dot = `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="${small ? 4 : 3.6}" fill="#FF5A3C" stroke="#fff" stroke-width="1.2"/>`;
  return `<svg class="chakra" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="49" fill="${small ? "rgba(40,20,10,.55)" : "#3A1E10"}"/>${s}<circle cx="50" cy="50" r="7" fill="#FFD45C"/><text x="50" y="53" text-anchor="middle" font-size="8">🏆</text>${dot}</svg>`;
}

// ================================================================ FLOW
function startGame() {
  audio.ensure(); audio.play("conch", 1.2);
  $("#res-ov").classList.remove("show"); $("#sb-ov").classList.remove("show");
  S.paused = false; $("#pause-ov").classList.remove("show");
  menu.on = false;
  newGame();
  setScreen("play");
  ui.lastHud = {}; ui.hud(true); ui.ring(); ui.closeQuestion();
  showTolo(t("narrStart", { hero: nm(HEROES[0]) }));
}
function showTolo(text) {
  const box = $("#talk");
  $("#talk-face").src = toloPNG; $("#talk-name").textContent = "Tolo";
  box.classList.remove("hero"); box.classList.add("show");
  talkSpeech.say(text, true);
  clearTimeout(ui.sayT); ui.sayT = setTimeout(() => box.classList.remove("show"), 3600);
}
function goHome() {
  audio.play("click"); audio.stopMusic();
  G.on = false;
  $$(".overlay").forEach((o) => o.classList.remove("show"));
  ui.closeQuestion(); ui.say(null); ui.ringMap(null);
  arrows.forEach((a) => scene.remove(a.obj)); arrows = [];
  buildMenuScene();
  setScreen("home"); ui.home();
  homeSpeech.say(t("hello"));
}
function setPaused(p) {
  if (S.mode !== "play" || !G.on || G.state === "end") return;
  S.paused = p;
  $("#pause-ov").classList.toggle("show", p);
  if (p) audio.stopMusic(); else if (G.state === "run") audio.startMusic(G.ring);
}
function saveScore() {
  if (G.saved) return;
  const name = ($("#res-name").value || "").trim().slice(0, 14) || nm(HEROES[0]);
  S.name = name;
  const rec = { id: Date.now(), name, hero: "abhimanyu", level: S.level, score: Math.round(G.score), rings: G.won ? 7 : G.ring - 1, won: G.won, right: G.right, date: new Date().toISOString().slice(0, 10) };
  S.scores.push(rec); S.scores.sort((a, b) => b.score - a.score); S.scores = S.scores.slice(0, 20);
  store.save(); G.saved = true;
  $("#res-save").innerHTML = `<p class="saved">✅ ${esc(t("saved", { n: S.scores.indexOf(rec) + 1 }))}</p>`;
  audio.play("correct");
  ui.scores(rec.id);
}
function setLang(l) {
  S.lang = l; document.documentElement.lang = l; store.save();
  $$("[data-t]").forEach((e) => { e.textContent = t(e.dataset.t); });
  document.title = `${t("title")} | KiddyMaitri`;
  $$("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === l)));
  $("#more-games").innerHTML = OTHER_GAMES.map((o) => `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.emoji)} ${esc(o.name[S.lang] || o.name.en)}</a>`).join(" ");
  $("#dock-lang").textContent = LANG_GLYPH[l];
  if (S.mode === "home") { ui.home(); homeSpeech.say(t("hello")); }
  if (S.mode === "play" && G.on) { ui.hud(true); ui.ring(); if (G.q) { ui.question(G.q); refreshGateText(); } }
  if ($("#intro-ov").classList.contains("show")) renderRules();
  if ($("#sb-ov").classList.contains("show")) ui.scores();
}
const cycleLang = () => { audio.play("lang"); setLang(LANGS[(LANGS.indexOf(S.lang) + 1) % 3]); };
function toggleSound() { audio.on = !audio.on; if (!audio.on) audio.stopMusic(); else if (S.mode === "play" && G.state === "run") audio.startMusic(G.ring); store.save(); audio.play("click"); ui.home(); $("#dock-sound").innerHTML = icon(audio.on ? "i-sound" : "i-mute"); }
// ---------------------------------------------------------------- rules
const RULE_EMOJI = ["👹", "👆", "🏹", "🚪", "✨", "❤️"];
function openRules() { S.page = 0; if (S.mode === "play") setPaused(true); renderRules(); $("#intro-ov").classList.add("show"); }
function renderRules() {
  const pages = t("rules"), last = S.page + 1 >= pages.length;
  $("#intro-count").textContent = t("rulesHead", { a: S.page + 1, b: pages.length });
  $("#intro-title").textContent = t("title");
  introSpeech.say(pages[S.page], true);
  const em = $("#intro-emoji"); em.textContent = RULE_EMOJI[S.page]; em.classList.remove("pop"); void em.offsetWidth; em.classList.add("pop");
  $("#intro-dots").innerHTML = pages.map((_, i) => `<i class="${i === S.page ? "on" : ""}"></i>`).join("");
  $("#intro-btns").innerHTML = (last ? "" : `<button class="btn btn-ghost" data-act="rskip">${esc(t("skip"))}</button>`) + `<button class="btn btn-dark" data-act="rnext">${esc(last ? t("letsGo") : t("nextBtn"))} ${icon("i-arrow")}</button>`;
}
function closeRules() { S.seen = true; store.save(); $("#intro-ov").classList.remove("show"); }

// ================================================================ INPUT
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act], [data-lang]");
  if (!b) return;
  audio.ensure();
  if (b.dataset.lang) { audio.play("lang"); setLang(b.dataset.lang); return; }
  switch (b.dataset.act) {
    case "level": S.level = b.dataset.k; store.save(); audio.play("select"); heroPlay("Cheer", .2); menu.cheer = 2; ui.home(); break;
    case "play": case "again": startGame(); break;
    case "how": audio.play("click"); openRules(); break;
    case "scores": audio.play("click"); ui.scores(); break;
    case "closesb": $("#sb-ov").classList.remove("show"); break;
    case "rnext": if (introSpeech.talking) introSpeech.finish(); else if (S.page + 1 < t("rules").length) { S.page++; audio.play("page"); renderRules(); } else closeRules(); break;
    case "rskip": closeRules(); break;
    case "sound": toggleSound(); break;
    case "hd": setQuality(!R.hd); store.save(); audio.play("click"); ui.home(); ui.toast(t(R.hd ? "hdOn" : "hdOff"), 2200); break;
    case "lang": cycleLang(); break;
    case "home": case "tohome": goHome(); break;
    case "pause": audio.play("click"); setPaused(!S.paused); break;
    case "resume": setPaused(false); break;
    case "power": usePower(); break;
    case "shoot": shoot(); break;
    case "ans": if (G.q) { answerNow(+b.dataset.i); } break;
    case "save": saveScore(); break;
  }
});
// swipes on the 3D view: ← → lanes, ↑ jump, ↓ slide; a quick tap shoots
let touch0 = null;
$("#touch").addEventListener("pointerdown", (e) => { audio.ensure(); touch0 = { x: e.clientX, y: e.clientY, t: performance.now(), done: false }; });
$("#touch").addEventListener("pointermove", (e) => {
  if (!touch0 || touch0.done) return;
  const dx = e.clientX - touch0.x, dy = e.clientY - touch0.y;
  if (Math.hypot(dx, dy) > 30) {
    touch0.done = true;
    if (Math.abs(dx) > Math.abs(dy)) { steer(dx > 0 ? 1 : -1); if (G.q) ui.markLane(); } else if (dy < 0) jump(); else slide();
  }
});
$("#touch").addEventListener("pointerup", () => {
  if (touch0 && !touch0.done && performance.now() - touch0.t < 260 && G.state === "run") shoot();
  touch0 = null;
});
document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest("input")) { if (e.key === "Enter") saveScore(); return; }
  audio.ensure();
  const k = e.key.toLowerCase();
  if (k === "escape") { if ($("#intro-ov").classList.contains("show")) closeRules(); else if ($("#sb-ov").classList.contains("show")) $("#sb-ov").classList.remove("show"); else if (S.mode === "play") setPaused(!S.paused); return; }
  if (k === "l") { cycleLang(); return; }
  if (k === "m") { toggleSound(); return; }
  if ($("#intro-ov").classList.contains("show")) { if (k === "enter" || k === " " || k === "arrowright") { e.preventDefault(); $("[data-act=rnext]").click(); } return; }
  if (S.mode === "home") { if (k === "enter") startGame(); return; }
  if (S.mode !== "play") return;
  if (k === "p") { setPaused(!S.paused); return; }
  if (S.paused) return;
  if (G.q && /^[1-3]$/.test(k)) { answerNow(+k - 1); return; }
  if (k === "arrowleft" || k === "a") { e.preventDefault(); steer(-1); if (G.q) ui.markLane(); }
  else if (k === "arrowright" || k === "d") { e.preventDefault(); steer(1); if (G.q) ui.markLane(); }
  else if (k === "arrowup" || k === "w" || k === " ") { e.preventDefault(); jump(); }
  else if (k === "arrowdown" || k === "s") { e.preventDefault(); slide(); }
  else if (k === "f" || k === "enter") { e.preventDefault(); shoot(); }
  else if (k === "e") usePower();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
addEventListener("resize", () => { resize3d(); FX.resize(); });

// ================================================================ FRAME LOOP AND START
let toloPNG = "";
const TS = TEST ? +(new URLSearchParams(location.search).get("ts") || 1) : 1;
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - lastT) / 1000) * TS; lastT = now;
  homeSpeech.tick(dt * 1000); introSpeech.tick(dt * 1000); talkSpeech.tick(dt * 1000);
  toloHome.update(now, null, homeSpeech.talking); toloIntro.update(now, null, introSpeech.talking);
  if (S.mode === "home") menuFrame(dt);
  else if (S.mode === "play" && G.on && !S.paused) { gameFrame(dt); if (G.q) G.q.t += dt; }
  stepSparks(dt);
  skyMat.uniforms.t.value = now / 1000;
  if (renderer) { renderer.render(scene, camera); perfWatch(dt); }
  requestAnimationFrame(frame);
}
async function boot() {
  if (!renderer) { $("#loading p").textContent = "Sorry, this device cannot show 3D (WebGL)."; return; }
  resize3d(); FX.resize();
  setLang(S.lang);
  setScreen("loading");
  try {
    await loadAssets((k) => { $("#load-fill").style.width = Math.round(k * 100) + "%"; });
  } catch (err) { $("#loading p").textContent = "Could not load the game. Please check your connection and reload."; console.error(err); return; }
  try { await Promise.all([document.fonts.load("800 40px 'Baloo 2'", "Aअ"), document.fonts.load("800 40px 'Baloo Bhaina 2'", "ଅ")]); } catch (e) { /* the gate signs fall back to system fonts */ }
  buildHero();
  buildMenuScene();
  heroFace = makeHeroFace();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-58 -64 116 116">${$('[data-tolo="home"] svg') ? $('[data-tolo="home"] svg').innerHTML : ""}</svg>`;
  toloPNG = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  setScreen("home"); ui.home();
  homeSpeech.say(t("hello"));
  $("#dock-sound").innerHTML = icon(audio.on ? "i-sound" : "i-mute");
  requestAnimationFrame(frame);
  if (!S.seen && !TEST) setTimeout(openRules, 800);
}
window.__c = { S, G, startGame, steer, jump, slide, shoot, usePower, track: () => track, setLang, scene, camera, startRing, WORLDS, demon, hero: () => hero };
boot();
})();

