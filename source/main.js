import { createGlobe } from './globe.js';

const C = window.SNOWGLOBE;
const { HER_NAME, SIGNATURE, INTRO_TEXT, END_TITLE, LETTER, TIME_LINES, DISCORD_WEBHOOK } = C;
const ME_TZ = 'Asia/Manila', HER_TZ = 'Pacific/Auckland';
const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const NOW_SHIFT = params.get('now') && !isNaN(Date.parse(params.get('now'))) ? Date.parse(params.get('now')) - Date.now() : 0;
const now = () => new Date(Date.now() + NOW_SHIFT);

/* ---------- Discord ping ---------- */
const pinged = {};
function ping(key, text) {
  if (!DISCORD_WEBHOOK || pinged[key]) return;
  pinged[key] = true;
  const fd = new FormData();
  fd.append('content', text + '  (' + new Date().toLocaleString() + ')');
  try { fetch(DISCORD_WEBHOOK, { method: 'POST', body: fd, mode: 'no-cors', keepalive: true }).catch(() => {}); } catch (e) {}
}
ping('open', '🎄 Gayle opened the snow globe');

/* ---------- time zones ---------- */
function partsIn(tz, d) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' });
  const o = {};
  for (const p of f.formatToParts(d)) if (p.type !== 'literal') o[p.type] = +p.value;
  if (o.hour === 24) o.hour = 0;
  return o;
}
function offsetMin(tz, d) {
  const p = partsIn(tz, d);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(d.getTime() / 1000) * 1000) / 60000);
}
const fmtTime = tz => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
const fmtDate = tz => new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' });
const tMe = fmtTime(ME_TZ), tHer = fmtTime(HER_TZ), dMe = fmtDate(ME_TZ), dHer = fmtDate(HER_TZ);
const WORDS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
const gapHours = d => Math.round((offsetMin(HER_TZ, d) - offsetMin(ME_TZ, d)) / 60);
const hourFrac = (tz, d) => { const p = partsIn(tz, d); return p.hour + p.minute / 60; };

function timeZoneLine() {
  const d = now(), her = partsIn(HER_TZ, d), me = partsIn(ME_TZ, d);
  const g = gapHours(d), gw = WORDS[g] || String(g);
  const day = p => Date.UTC(p.year, p.month - 1, p.day) / 864e5;
  const left = Date.UTC(her.year, 11, 25) / 864e5 - day(her);
  const isX = p => p.month === 12 && p.day === 25;
  const key = isX(her) && isX(me) ? 'both' : isX(her) ? 'nzXmas' : isX(me) ? 'nzAfter' : left > 0 ? 'before' : 'after';
  return TIME_LINES[key]
    .replaceAll('{her}', tHer.format(d)).replaceAll('{me}', tMe.format(d))
    .replaceAll('{gap}', gw).replaceAll('{Gap}', gw[0].toUpperCase() + gw.slice(1))
    .replaceAll('{days}', left === 1 ? '1 day' : left + ' days');
}

/* ---------- music box (Silent Night, public domain) + shake swish ---------- */
const N = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46 };
const PHRASES = [
  [['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6]],
  [['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6]],
  [['D5', 4], ['D5', 2], ['B4', 6]],
  [['C5', 4], ['C5', 2], ['G4', 6]],
  [['A4', 4], ['A4', 2], ['C5', 3], ['B4', 1], ['A4', 2], ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6]],
  [['A4', 4], ['A4', 2], ['C5', 3], ['B4', 1], ['A4', 2], ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6]],
  [['D5', 4], ['D5', 2], ['F5', 3], ['D5', 1], ['B4', 2], ['C5', 6], ['E5', 6]],
];
const FINALE = [['C5', 3], ['G4', 3], ['E4', 3], ['G4', 4], ['F4', 2], ['D4', 3], ['C4', 12]];
let actx = null, master = null, muted = false, noiseBuf = null;
function initAudio() {
  if (actx) return;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain(); master.gain.value = .55; master.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 1.2, actx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { actx = null; }
}
function pluck(freq, t) {
  const g = actx.createGain();
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(.3, t + .008);
  g.gain.exponentialRampToValueAtTime(.0001, t + 2.2);
  g.connect(master);
  [[1, 1], [2.004, .32], [3.99, .1], [5.4, .04]].forEach(([m, v]) => {
    const o = actx.createOscillator(), og = actx.createGain();
    o.type = 'sine'; o.frequency.value = freq * m; og.gain.value = v;
    o.connect(og); og.connect(g); o.start(t); o.stop(t + 2.3);
  });
}
function playPhrase(ph) {
  if (!actx || muted) return;
  if (actx.state === 'suspended') actx.resume();
  let t = actx.currentTime + .05;
  for (const [n, len] of ph) { pluck(N[n], t); t += len * .19; }
}
function swish(s = 1) {
  if (!actx || muted) return;
  const src = actx.createBufferSource(); src.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = .8;
  const g = actx.createGain(), t = actx.currentTime;
  f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2400, t + .25); f.frequency.exponentialRampToValueAtTime(500, t + .9);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12 * s, t + .08); g.gain.exponentialRampToValueAtTime(.0001, t + 1);
  src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + 1.1);
}
$('#mute').addEventListener('click', e => {
  e.stopPropagation();
  muted = !muted;
  $('#mute').setAttribute('aria-pressed', muted);
  $('#mute').textContent = muted ? '♪ off' : '♪ on';
  if (master) master.gain.value = muted ? 0 : .55;
});

/* ---------- 3D globe ---------- */
const globe = createGlobe($('#globe'), { onTap: () => shake(1) });
if (!globe) { $('#stageMsg').hidden = false; }
const G = globe || { shake() {}, stir() {}, setLights() {}, setFinished() {}, setNight() {}, setPlaques() {} };
G.setLights(0, LETTER.length);

const CITY = { me: { rise: 6.1, set: 17.6 }, her: { rise: 5.9, set: 20.6 } };
const isNight = (c, h) => h < c.rise - .2 || h > c.set + .5;
let lastPlaque = '';
function tick() {
  const d = now();
  const me = tMe.format(d), her = tHer.format(d);
  $('#tMe').textContent = me; $('#dMe').textContent = dMe.format(d);
  $('#tHer').textContent = her; $('#dHer').textContent = dHer.format(d);
  const g = gapHours(d); $('#gapTxt').textContent = (g >= 0 ? '+' : '') + g + 'h';
  G.setNight(isNight(CITY.me, hourFrac(ME_TZ, d)), isNight(CITY.her, hourFrac(HER_TZ, d)));
  if (me + her !== lastPlaque) { lastPlaque = me + her; G.setPlaques(me, her); }
}
tick(); setInterval(tick, 1000);

/* ---------- letter flow ---------- */
let started = false, typing = null, index = 0, phraseIdx = 0, finished = false, motionOK = false;
const letterEl = $('#letter'), paper = $('#paper'), hint = $('#hint');
function setHint() {
  if (!started) hint.textContent = 'tap the globe, or drag to turn it';
  else if (finished) hint.textContent = 'every light is on ♥';
  else if (typing) hint.textContent = '· · ·';
  else hint.textContent = motionOK ? 'shake your phone or tap the globe' : 'tap the globe for more';
}
function typeLine(text, cls) {
  const p = document.createElement('p');
  if (cls) p.className = cls;
  if (text.includes('[PLACEHOLDER')) p.classList.add('placeholder');
  letterEl.appendChild(p);
  return new Promise(res => {
    let i = 0;
    p.classList.add('caret');
    typing = { skip: false };
    const step = () => {
      if (typing.skip) i = text.length;
      i = Math.min(text.length, i + 1 + (text[i] === ' ' ? 1 : 0));
      p.textContent = text.slice(0, i);
      paper.scrollTop = paper.scrollHeight;
      if (i < text.length) setTimeout(step, /[.,!?]/.test(text[i - 1]) ? 170 : 28);
      else { p.classList.remove('caret'); res(); }
    };
    step();
  });
}
async function advance() {
  if (typing) { typing.skip = true; return; }
  if (finished || index >= LETTER.length) return;
  const raw = LETTER[index];
  const isTZ = raw === '{TIME_ZONE_LINE}';
  const text = isTZ ? timeZoneLine() : raw.replace('{TIME_ZONE_LINE}', timeZoneLine());
  index++;
  G.setLights(index, LETTER.length);
  playPhrase(PHRASES[phraseIdx++ % PHRASES.length]);
  setHint();
  await typeLine(text, isTZ ? 'tz' : '');
  typing = null;
  if (index >= LETTER.length) {
    await new Promise(r => setTimeout(r, 500));
    await typeLine(SIGNATURE, 'sig');
    typing = null;
    finished = true; G.setFinished(true);
    G.shake(1.3); swish(1.2);
    playPhrase(FINALE);
    $('#end').hidden = false;
    paper.scrollTop = paper.scrollHeight;
    ping('end', '💖 Gayle read your Christmas letter to the end');
  }
  setHint();
}
function shake(s) {
  G.shake(s); swish(s);
  if (!started) return start();
  advance();
}
function enableMotion() {
  let lx = null, ly = null, lz = null, lastShake = 0, lastStir = 0;
  window.addEventListener('devicemotion', e => {
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a || a.x == null) return;
    if (!motionOK) { motionOK = true; setHint(); }
    if (lx !== null) {
      const d = Math.abs(a.x - lx) + Math.abs(a.y - ly) + Math.abs(a.z - lz), t = Date.now();
      if (d > 24 && t - lastShake > 900) { lastShake = t; shake(1); }
      else if (d > 7 && t - lastStir > 150) { lastStir = t; G.stir(Math.min(.5, d / 40)); }
    }
    lx = a.x; ly = a.y; lz = a.z;
  });
}
function start() {
  if (started) return;
  started = true;
  initAudio();
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      DeviceMotionEvent.requestPermission().then(s => { if (s === 'granted') enableMotion(); }).catch(() => {});
    } else enableMotion();
  } catch (e) {}
  $('#intro').hidden = true;
  ping('start', '❄ Gayle started shaking the snow globe');
  G.shake(1); swish(1);
  advance();
}
$('#start').addEventListener('click', e => { e.stopPropagation(); start(); });
$('#globe').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); shake(1); } });
paper.addEventListener('click', e => {
  if (!started || e.target.closest('button')) return;
  if (String(window.getSelection && window.getSelection()).length) return;
  shake(.7);
});
$('#replay').addEventListener('click', e => {
  e.stopPropagation();
  letterEl.innerHTML = ''; $('#end').hidden = true;
  index = 0; phraseIdx = 0; finished = false;
  G.setFinished(false); G.setLights(0, LETTER.length);
  G.shake(1.3); swish(1); advance();
});

let zoomed = false;
$('#zoom').addEventListener('click', e => { e.stopPropagation(); zoomed = !zoomed; G.setZoom && G.setZoom(zoomed); $('#zoom').textContent = zoomed ? 'Whole globe' : 'Look closer'; $('#zoom').setAttribute('aria-pressed', zoomed); });
$('#introTitle').textContent = 'For ' + HER_NAME;
$('#introText').textContent = INTRO_TEXT;
$('#endTitle').textContent = END_TITLE;
if (LETTER.some(l => l.includes('[PLACEHOLDER'))) console.warn('Snow globe letter: some paragraphs are still placeholders.');
setHint();
if (params.has('debug')) window.__globe = G;
