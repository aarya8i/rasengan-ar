/* ============================================================
   RASENGAN AR — app.js
   Hand-tracked chakra orb simulation using MediaPipe Hands.
   ============================================================ */

(() => {
'use strict';

// ───────────────── DOM ─────────────────
const $ = (id) => document.getElementById(id);
const cam = $('cam');
const fx  = $('fx');
const bg  = $('bgCanvas');
const ctx = fx.getContext('2d');
const bctx = bg.getContext('2d');

const ui = {
  fps: $('fps'),
  handCount: $('handCount'),
  stab: $('stab'),
  chakraFill: $('chakraFill'),
  chakraPct: $('chakraPct'),
  stateLabel: $('stateLabel'),
  velLabel: $('velLabel'),
  rotLabel: $('rotLabel'),
  intro: $('intro'),
  startBtn: $('startBtn'),
  loading: $('loading'),
  errorBox: $('errorBox'),
  errMsg: $('errMsg'),
};

// ───────────────── CANVAS SIZING ─────────────────
let DPR = Math.min(window.devicePixelRatio || 1, 2);
function resize(){
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  for (const c of [fx, bg]){
    c.width = w * DPR;
    c.height = h * DPR;
    c.style.width = w + 'px';
    c.style.height = h + 'px';
  }
  ctx.setTransform(DPR,0,0,DPR,0,0);
  bctx.setTransform(DPR,0,0,DPR,0,0);
}
window.addEventListener('resize', resize);
resize();

// ───────────────── BACKGROUND PARTICLES ─────────────────
const bgParticles = [];
function initBG(){
  bgParticles.length = 0;
  const count = Math.floor((window.innerWidth * window.innerHeight) / 18000);
  for (let i = 0; i < count; i++){
    bgParticles.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random()-0.5) * 0.12,
      vy: -0.05 - Math.random() * 0.25,
      r: 0.5 + Math.random() * 1.8,
      a: 0.1 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    });
  }
}
initBG();
window.addEventListener('resize', initBG);

function drawBG(t){
  const w = window.innerWidth, h = window.innerHeight;
  bctx.clearRect(0,0,w,h);
  // Soft floating embers
  for (const p of bgParticles){
    p.x += p.vx + Math.sin((t * 0.0005) + p.phase) * 0.1;
    p.y += p.vy;
    if (p.y < -10){ p.y = h + 10; p.x = Math.random() * w; }
    if (p.x < -10) p.x = w + 10;
    if (p.x > w + 10) p.x = -10;

    const flick = 0.7 + Math.sin((t * 0.002) + p.phase) * 0.3;
    bctx.beginPath();
    const r = p.r;
    const grad = bctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 6);
    grad.addColorStop(0, `rgba(180,235,255,${p.a * flick})`);
    grad.addColorStop(0.5, `rgba(92,200,255,${p.a * 0.3 * flick})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = grad;
    bctx.arc(p.x, p.y, r * 6, 0, Math.PI * 2);
    bctx.fill();
  }
}

// ───────────────── AUDIO ─────────────────
const audio = {
  ctx: null, master: null,
  hum: null, humGain: null, humFilter: null,
  electric: null, electricGain: null,
  noiseBuf: null,
  active: false,

  async init(){
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    // Low chakra hum: two detuned sawtooths + lowpass
    this.humGain = this.ctx.createGain();
    this.humGain.gain.value = 0.0;
    this.humFilter = this.ctx.createBiquadFilter();
    this.humFilter.type = 'lowpass';
    this.humFilter.frequency.value = 400;
    this.humFilter.Q.value = 6;

    const o1 = this.ctx.createOscillator();
    o1.type = 'sawtooth'; o1.frequency.value = 70;
    const o2 = this.ctx.createOscillator();
    o2.type = 'sawtooth'; o2.frequency.value = 73;
    const o3 = this.ctx.createOscillator();
    o3.type = 'triangle'; o3.frequency.value = 140;

    const mixer = this.ctx.createGain();
    mixer.gain.value = 0.5;

    o1.connect(mixer); o2.connect(mixer); o3.connect(mixer);
    mixer.connect(this.humFilter);
    this.humFilter.connect(this.humGain);
    this.humGain.connect(this.master);
    o1.start(); o2.start(); o3.start();
    this.hum = {o1, o2, o3, mixer};

    // Crackle: filtered noise burst, looping faintly
    const sampleRate = this.ctx.sampleRate;
    const noiseLen = sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, noiseLen, sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) d[i] = (Math.random()*2-1) * 0.5;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuf;
    noise.loop = true;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2400;
    const ng = this.ctx.createGain(); ng.gain.value = 0.0;
    noise.connect(hp); hp.connect(ng); ng.connect(this.master);
    noise.start();
    this.electric = noise; this.electricGain = ng;

    this.active = true;
  },
  update(level, vel){
    if (!this.ctx || !this.active) return;
    const t = this.ctx.currentTime;
    // Master volume gently rises with level
    this.master.gain.setTargetAtTime(Math.min(0.55, level * 0.55), t, 0.08);
    // Hum gain scales with level
    this.humGain.gain.setTargetAtTime(level * 0.6, t, 0.05);
    // Filter cutoff opens up with level
    this.humFilter.frequency.setTargetAtTime(280 + level * 1400, t, 0.08);
    // Pitch shift slightly with size
    if (this.hum){
      this.hum.o1.frequency.setTargetAtTime(70 + level * 30, t, 0.1);
      this.hum.o2.frequency.setTargetAtTime(73 + level * 36, t, 0.1);
      this.hum.o3.frequency.setTargetAtTime(140 + level * 60, t, 0.1);
    }
    // Electric crackle responds to velocity
    const eg = Math.min(0.25, level * (0.05 + vel * 2.0));
    this.electricGain.gain.setTargetAtTime(eg, t, 0.04);
  },
  burst(){
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // Short impact: oscillator sweep + noise blip
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.35);
    g.gain.setValueAtTime(0.0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + 0.42);

    // Noise tail
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const ng = this.ctx.createGain();
    const nf = this.ctx.createBiquadFilter();
    nf.type = 'bandpass'; nf.frequency.value = 1200; nf.Q.value = 0.8;
    ng.gain.setValueAtTime(0.0, t);
    ng.gain.linearRampToValueAtTime(0.25, t + 0.01);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    n.connect(nf); nf.connect(ng); ng.connect(this.master);
    n.start(t); n.stop(t + 0.32);
  }
};

// ───────────────── UTIL ─────────────────
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp  = (a, b, t) => a + (b - a) * t;
const dist  = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const TWO_PI = Math.PI * 2;

// Smoothed value helper
class Smoothed {
  constructor(v=0, alpha=0.18){ this.v=v; this.alpha=alpha;}
  set(v){ this.v = lerp(this.v, v, this.alpha); return this.v;}
}

// ───────────────── HAND STATE ─────────────────
// One persistent state per hand index (0 or 1)
class HandState {
  constructor(){
    this.active = false;
    this.palmX = new Smoothed(0, 0.35);
    this.palmY = new Smoothed(0, 0.35);
    this.size  = new Smoothed(0, 0.18);     // visible orb radius
    this.openness = new Smoothed(0, 0.25);  // 0..1
    this.spread = new Smoothed(0, 0.25);    // 0..1
    this.rotation = new Smoothed(0, 0.25);  // radians (smoothed)
    this.velocity = new Smoothed(0, 0.3);   // px/s normalized
    this.pinch = new Smoothed(0, 0.25);     // 0..1
    this.lastX = 0; this.lastY = 0; this.lastT = 0;
    this.formedAt = 0; this.dissipatedAt = 0;
    this.hasBurst = false;
    this.trail = []; // {x,y,r,a,t}
    this.targetRadius = 0;
  }
}
const hands = [ new HandState(), new HandState() ];

// ───────────────── RASENGAN PARTICLE ─────────────────
const sparks = []; // free-floating sparks/streaks {x,y,vx,vy,life,maxLife,col}

function spawnSpark(x, y, opts={}){
  const ang = opts.ang ?? Math.random() * TWO_PI;
  const speed = opts.speed ?? (0.6 + Math.random() * 2.5);
  sparks.push({
    x, y,
    vx: Math.cos(ang) * speed,
    vy: Math.sin(ang) * speed - (opts.lift ?? 0),
    life: 0,
    maxLife: opts.life ?? (260 + Math.random() * 600),
    size: opts.size ?? (1 + Math.random() * 2),
    col: opts.col ?? 'rgba(180,235,255,1)',
  });
}

// ───────────────── RASENGAN DRAW ─────────────────

/**
 * Draw a layered Rasengan at (cx, cy) with radius R.
 * Effects layered (back→front):
 *   1. Outer glow halo
 *   2. Aura pulses
 *   3. Spiral chakra streams (multi-arm logarithmic)
 *   4. Vortex rings
 *   5. Inner energy ball (radial gradient)
 *   6. Electric arcs
 *   7. Core highlight
 *
 * Params:
 *   intensity (0..1) — overall brightness/density
 *   rotation         — base rotation angle (radians)
 *   velocity         — motion magnitude (drives distortion)
 *   t                — time ms
 */
function drawRasengan(cx, cy, R, intensity, rotation, velocity, t){
  if (R < 2 || intensity < 0.02) return;
  ctx.save();

  // Slight floating motion
  const floatY = Math.sin(t * 0.0028) * 1.5 * (R/80);
  cy += floatY;

  // Motion-driven horizontal squash
  const squash = clamp(1 - velocity * 0.6, 0.75, 1);

  // ── 1. Outer halo ──
  ctx.globalCompositeOperation = 'lighter';
  const haloR = R * 2.4;
  const halo = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, haloR);
  halo.addColorStop(0, `rgba(92,200,255,${0.35 * intensity})`);
  halo.addColorStop(0.4, `rgba(26,166,255,${0.18 * intensity})`);
  halo.addColorStop(1, 'rgba(0,40,80,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(cx, cy, haloR, 0, TWO_PI); ctx.fill();

  // ── 2. Pulsing aura rings ──
  const pulseCount = 3;
  for (let i = 0; i < pulseCount; i++){
    const phase = (t * 0.0009 + i / pulseCount) % 1;
    const pR = R * (1 + phase * 1.2);
    const pA = (1 - phase) * 0.35 * intensity;
    ctx.beginPath();
    ctx.arc(cx, cy, pR, 0, TWO_PI);
    ctx.strokeStyle = `rgba(155,227,255,${pA})`;
    ctx.lineWidth = 1.5 + (1-phase) * 2;
    ctx.stroke();
  }

  // ── 3. Spiral chakra streams ──
  // Multi-armed logarithmic spirals rotating quickly
  const arms = 4;
  const spinSpeed = 0.014 + intensity * 0.012;
  for (let a = 0; a < arms; a++){
    const baseAng = rotation + t * spinSpeed + (a * TWO_PI / arms);
    ctx.beginPath();
    const segs = 60;
    for (let i = 0; i <= segs; i++){
      const u = i / segs;          // 0 at center, 1 at edge
      const r = R * (0.15 + u * 0.95);
      // logarithmic spiral with turbulence
      const tw = Math.sin(t * 0.004 + a * 1.7 + u * 6.2) * 0.18;
      const ang = baseAng + u * 6.5 + tw + Math.sin(t * 0.003 + u * 9) * 0.1 * velocity;
      const x = cx + Math.cos(ang) * r * squash;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    // stream gradient
    const grad = ctx.createLinearGradient(cx - R, cy, cx + R, cy);
    grad.addColorStop(0, `rgba(255,255,255,${0.0})`);
    grad.addColorStop(0.4, `rgba(180,235,255,${0.6 * intensity})`);
    grad.addColorStop(0.7, `rgba(92,200,255,${0.5 * intensity})`);
    grad.addColorStop(1, `rgba(255,255,255,${0.0})`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.5 + intensity * 2.0;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // ── 4. Vortex rings (perspective ellipses) ──
  const ringCount = 5;
  for (let i = 0; i < ringCount; i++){
    const u = i / (ringCount - 1);
    const ringR = R * (0.5 + u * 0.55);
    const tilt = rotation + t * 0.0022 + i * 0.4;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.beginPath();
    // Squashed ellipse for vortex look
    ctx.ellipse(0, 0, ringR * squash, ringR * 0.35, 0, 0, TWO_PI);
    ctx.strokeStyle = `rgba(150,220,255,${0.18 * intensity * (1 - u * 0.4)})`;
    ctx.lineWidth = 1 + (1 - u) * 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // ── 5. Inner core (radial gradient) ──
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  core.addColorStop(0, `rgba(255,255,255,${0.95 * intensity})`);
  core.addColorStop(0.18, `rgba(220,245,255,${0.85 * intensity})`);
  core.addColorStop(0.45, `rgba(120,210,255,${0.55 * intensity})`);
  core.addColorStop(0.75, `rgba(26,166,255,${0.28 * intensity})`);
  core.addColorStop(1, 'rgba(0,40,80,0)');
  ctx.fillStyle = core;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TWO_PI); ctx.fill();

  // ── 6. Electric chakra arcs ──
  // Random arcs sweep around the surface
  if (intensity > 0.35){
    const arcCount = 2 + Math.floor(intensity * 3);
    for (let i = 0; i < arcCount; i++){
      if (Math.random() > 0.55) continue;
      const a0 = Math.random() * TWO_PI;
      const arcLen = 0.5 + Math.random() * 1.4;
      const segs = 6 + Math.floor(Math.random() * 5);
      ctx.beginPath();
      for (let s = 0; s <= segs; s++){
        const u = s / segs;
        const ang = a0 + u * arcLen;
        const jitter = (Math.random() - 0.5) * R * 0.12;
        const rr = R * (0.95 + (Math.random()-0.5) * 0.1) + jitter;
        const x = cx + Math.cos(ang) * rr * squash;
        const y = cy + Math.sin(ang) * rr;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(220,240,255,${0.55 + Math.random()*0.4})`;
      ctx.lineWidth = 1 + Math.random() * 1.2;
      ctx.shadowBlur = 12;
      ctx.shadowColor = 'rgba(180,230,255,0.9)';
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  // ── 7. Bright core highlight ──
  const hl = ctx.createRadialGradient(cx - R*0.15, cy - R*0.15, 0, cx, cy, R * 0.5);
  hl.addColorStop(0, `rgba(255,255,255,${0.9 * intensity})`);
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, TWO_PI); ctx.fill();

  // Outer thin glow ring
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.02, 0, TWO_PI);
  ctx.strokeStyle = `rgba(255,255,255,${0.4 * intensity})`;
  ctx.lineWidth = 1;
  ctx.shadowBlur = 16;
  ctx.shadowColor = 'rgba(180,230,255,0.8)';
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.restore();
}

// ───────────────── HAND ANALYSIS ─────────────────
// MediaPipe landmark indices we use:
const LM = {
  WRIST: 0,
  THUMB_TIP: 4, THUMB_MCP: 2,
  INDEX_MCP: 5, INDEX_PIP: 6, INDEX_TIP: 8,
  MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_TIP: 12,
  RING_MCP: 13, RING_TIP: 16,
  PINKY_MCP: 17, PINKY_TIP: 20,
};

function analyzeHand(landmarks, vw, vh){
  // Mirror x because video is flipped via CSS
  const pts = landmarks.map(p => ({ x: (1 - p.x) * vw, y: p.y * vh, z: p.z }));

  const wrist = pts[LM.WRIST];
  const idxMcp = pts[LM.INDEX_MCP];
  const midMcp = pts[LM.MIDDLE_MCP];
  const ringMcp = pts[LM.RING_MCP];
  const pinkyMcp = pts[LM.PINKY_MCP];

  // Palm center: centroid of wrist + the four MCP joints (robust)
  const palmX = (wrist.x + idxMcp.x + midMcp.x + ringMcp.x + pinkyMcp.x) / 5;
  const palmY = (wrist.y + idxMcp.y + midMcp.y + ringMcp.y + pinkyMcp.y) / 5;

  // Hand scale: wrist→middle MCP distance (palm length)
  const palmLen = dist(wrist.x, wrist.y, midMcp.x, midMcp.y) || 1;

  // Finger openness: tip→wrist vs MCP→wrist ratio (normalized)
  const fingers = [
    [LM.INDEX_TIP, LM.INDEX_MCP],
    [LM.MIDDLE_TIP, LM.MIDDLE_MCP],
    [LM.RING_TIP, LM.RING_MCP],
    [LM.PINKY_TIP, LM.PINKY_MCP],
  ];
  let openSum = 0;
  for (const [tipI, mcpI] of fingers){
    const tipD = dist(pts[tipI].x, pts[tipI].y, wrist.x, wrist.y);
    const mcpD = dist(pts[mcpI].x, pts[mcpI].y, wrist.x, wrist.y);
    // Open finger: tip much farther than MCP. Curled: tip close to or behind MCP.
    const ratio = tipD / Math.max(mcpD, 1);
    // ratio ~1.0 curled, ~1.9-2.2 extended → map to 0..1
    const f = clamp((ratio - 1.0) / 1.0, 0, 1);
    openSum += f;
  }
  const openness = clamp(openSum / 4, 0, 1);

  // Thumb spread vs pinky (overall hand spread)
  const spread = clamp(
    dist(pts[LM.THUMB_TIP].x, pts[LM.THUMB_TIP].y, pts[LM.PINKY_TIP].x, pts[LM.PINKY_TIP].y) / (palmLen * 2.4),
    0, 1
  );

  // Rotation: angle from wrist to middle MCP
  const rotation = Math.atan2(midMcp.y - wrist.y, midMcp.x - wrist.x) + Math.PI/2;

  // Pinch: thumb tip ↔ index tip distance, normalized
  const pinchRaw = dist(pts[LM.THUMB_TIP].x, pts[LM.THUMB_TIP].y, pts[LM.INDEX_TIP].x, pts[LM.INDEX_TIP].y);
  const pinch = 1 - clamp(pinchRaw / (palmLen * 1.2), 0, 1); // 0=open, 1=fully pinched

  return { palmX, palmY, palmLen, openness, spread, rotation, pinch };
}

// ───────────────── RENDER LOOP ─────────────────
let lastFrame = performance.now();
let fpsAcc = 0, fpsCount = 0, fpsLast = 0;
let stabilitySmooth = new Smoothed(0, 0.05);

function clearTrails(){
  // Soft fade for motion-blur trail look
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.restore();
}

function render(t){
  const dt = Math.min(50, t - lastFrame);
  lastFrame = t;

  // FPS update once/sec
  fpsAcc += dt; fpsCount++;
  if (t - fpsLast > 500){
    const fps = Math.round(1000 / (fpsAcc / fpsCount));
    ui.fps.textContent = String(fps);
    fpsAcc = 0; fpsCount = 0; fpsLast = t;
  }

  // BG
  drawBG(t);

  // Trail fade (motion blur)
  clearTrails();

  let activeCount = 0;
  let chakraDisplay = 0;
  let stabilityTotal = 0;

  // Two-hand combo geometry
  const active = [];

  for (let i = 0; i < hands.length; i++){
    const h = hands[i];
    if (!h.active) continue;
    active.push(h);
    activeCount++;

    // Decay smoothing toward targets is already applied in update()
    const r = h.size.v;
    const intensity = clamp(h.openness.v, 0, 1);
    chakraDisplay = Math.max(chakraDisplay, intensity);
    stabilityTotal += intensity;

    // Trail history for motion streaks
    h.trail.push({ x: h.palmX.v, y: h.palmY.v, r, a: 1, t });
    while (h.trail.length > 14) h.trail.shift();

    // Draw motion trail (back of orb)
    if (h.velocity.v > 0.05 && r > 8){
      for (let j = 0; j < h.trail.length - 1; j++){
        const tp = h.trail[j];
        const age = (t - tp.t) / 380;
        if (age > 1) continue;
        const aa = (1 - age) * 0.35 * intensity;
        const rr = tp.r * (0.85 - age * 0.4);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(tp.x, tp.y, 0, tp.x, tp.y, rr * 1.6);
        g.addColorStop(0, `rgba(180,235,255,${aa})`);
        g.addColorStop(1, 'rgba(0,30,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(tp.x, tp.y, rr * 1.6, 0, TWO_PI); ctx.fill();
        ctx.restore();
      }
    }
  }

  // Two-hand combined Rasengan
  if (active.length === 2){
    const a = active[0], b = active[1];
    const midX = (a.palmX.v + b.palmX.v) / 2;
    const midY = (a.palmY.v + b.palmY.v) / 2;
    const between = dist(a.palmX.v, a.palmY.v, b.palmX.v, b.palmY.v);
    // Activate combined only when hands close together AND both are open
    const proximity = clamp(1 - between / 350, 0, 1);
    const combo = proximity * Math.min(a.openness.v, b.openness.v);
    if (combo > 0.15){
      const comboR = (a.size.v + b.size.v) * (0.75 + combo * 0.6);
      const comboInt = clamp(combo * 1.3, 0, 1);
      const comboRot = (a.rotation.v + b.rotation.v) / 2;
      const comboVel = (a.velocity.v + b.velocity.v) / 2;
      drawRasengan(midX, midY, comboR, comboInt, comboRot, comboVel, t);
      // Combo sparks: heavier
      if (Math.random() < 0.5 * comboInt){
        const ang = Math.random() * TWO_PI;
        spawnSpark(midX + Math.cos(ang) * comboR, midY + Math.sin(ang) * comboR,
          { ang, speed: 1.5 + Math.random() * 3.5, life: 500 + Math.random()*600, size: 1.5 + Math.random()*2});
      }
      chakraDisplay = Math.max(chakraDisplay, comboInt);
      // Reduce individual sphere intensity so they blend
      a.targetRadius *= 0.55; b.targetRadius *= 0.55;
    }
  }

  // Draw each hand's rasengan
  for (const h of active){
    drawRasengan(h.palmX.v, h.palmY.v, h.size.v, clamp(h.openness.v, 0, 1), h.rotation.v, h.velocity.v, t);

    // Emit sparks proportional to intensity
    const emitRate = h.openness.v * h.openness.v * 1.6;
    if (Math.random() < emitRate){
      const ang = Math.random() * TWO_PI;
      const speed = 0.6 + Math.random() * (1.5 + h.velocity.v * 6);
      spawnSpark(
        h.palmX.v + Math.cos(ang) * h.size.v * 0.9,
        h.palmY.v + Math.sin(ang) * h.size.v * 0.9,
        { ang, speed, life: 240 + Math.random()*500, size: 0.8 + Math.random()*1.8}
      );
    }
  }

  // Sparks update / draw
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = sparks.length - 1; i >= 0; i--){
    const s = sparks[i];
    s.life += dt;
    s.x += s.vx * dt * 0.06;
    s.y += s.vy * dt * 0.06;
    s.vx *= 0.985;
    s.vy *= 0.985;
    const u = s.life / s.maxLife;
    if (u >= 1){ sparks.splice(i, 1); continue; }
    const a = (1 - u) * 0.9;
    const r = s.size * (1 - u * 0.4);
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 4);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.4, `rgba(150,220,255,${a*0.6})`);
    g.addColorStop(1, 'rgba(0,30,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(s.x, s.y, r * 4, 0, TWO_PI); ctx.fill();
  }
  ctx.restore();

  // UI updates
  ui.handCount.textContent = String(activeCount);

  const pct = Math.round(chakraDisplay * 100);
  ui.chakraFill.style.width = pct + '%';
  ui.chakraPct.textContent = pct + '%';

  const stability = stabilitySmooth.set(activeCount ? clamp(stabilityTotal / activeCount, 0, 1) : 0);
  ui.stab.textContent = Math.round(stability * 100) + '%';

  // Pick the strongest hand for status
  let lead = active[0];
  for (const h of active) if (h.openness.v > (lead?.openness.v ?? 0)) lead = h;
  if (lead){
    let state = 'FORMING';
    if (lead.openness.v > 0.7) state = 'STABLE';
    else if (lead.openness.v < 0.15) state = 'DISSIPATING';
    if (active.length === 2 && chakraDisplay > 0.5) state = 'COMBINED';
    ui.stateLabel.textContent = state;
    ui.velLabel.textContent = lead.velocity.v.toFixed(2);
    ui.rotLabel.textContent = Math.round((lead.rotation.v * 180 / Math.PI) % 360) + '°';
  } else {
    ui.stateLabel.textContent = 'DORMANT';
    ui.velLabel.textContent = '0.00';
    ui.rotLabel.textContent = '0°';
  }

  // Audio
  if (audio.active){
    const lvl = chakraDisplay;
    const vel = lead ? lead.velocity.v : 0;
    audio.update(lvl, vel);
  }

  requestAnimationFrame(render);
}

// ───────────────── MEDIAPIPE INTEGRATION ─────────────────
let mpHands = null;
let mpCamera = null;
let lastResultsTime = 0;

function handleResults(results){
  const now = performance.now();
  lastResultsTime = now;

  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Mark current hands inactive; we'll reactivate the ones detected
  const detected = results.multiHandLandmarks || [];
  const handedness = results.multiHandedness || [];

  // We support up to 2; map detection index → our slot (0/1) by handedness label when possible
  // Otherwise just by detection order.
  const slots = [null, null];
  for (let i = 0; i < detected.length && i < 2; i++){
    const label = handedness[i]?.label || (i === 0 ? 'Right' : 'Left');
    let slot = label === 'Left' ? 0 : 1;
    if (slots[slot] !== null) slot = slot === 0 ? 1 : 0;
    slots[slot] = detected[i];
  }

  for (let i = 0; i < 2; i++){
    const lms = slots[i];
    const h = hands[i];
    if (!lms){
      // Decay
      h.targetRadius = 0;
      h.size.alpha = 0.10; // slower fade-out
      h.size.set(0);
      h.openness.set(0);
      // If size collapses fully, mark inactive
      if (h.size.v < 0.4) h.active = false;
      continue;
    }
    const data = analyzeHand(lms, vw, vh);

    // Velocity (px / ms → scaled)
    let v = 0;
    if (h.lastT){
      const ddist = dist(data.palmX, data.palmY, h.lastX, h.lastY);
      const ddt = Math.max(1, now - h.lastT);
      v = clamp(ddist / ddt / 2.5, 0, 1.5); // tuned
    }
    h.lastX = data.palmX; h.lastY = data.palmY; h.lastT = now;

    h.active = true;
    h.palmX.set(data.palmX);
    h.palmY.set(data.palmY);

    // Pinch shrinks the orb; spread expands it
    let openMod = data.openness;
    openMod *= (1 - data.pinch * 0.6);          // pinch compresses
    openMod *= (0.8 + data.spread * 0.35);      // spread amplifies
    openMod = clamp(openMod, 0, 1);
    h.openness.set(openMod);

    // Target radius from openness × palm size (max around "bowling ball" ~ 0.5 of min viewport)
    const maxR = Math.min(vw, vh) * 0.28; // bowling-ball-ish
    const targetR = openMod * maxR * (0.6 + data.spread * 0.6);
    h.size.alpha = 0.2;
    h.size.set(targetR);

    h.spread.set(data.spread);
    h.rotation.set(data.rotation);
    h.velocity.set(v);
    h.pinch.set(data.pinch);

    // Formation burst: first time openness crosses threshold
    if (openMod > 0.55 && !h.hasBurst){
      h.hasBurst = true;
      h.formedAt = now;
      audio.burst();
      // Screen shake on burst
      document.body.classList.remove('shake');
      void document.body.offsetWidth; // restart anim
      document.body.classList.add('shake');
      setTimeout(() => document.body.classList.remove('shake'), 420);
      // Burst ring sparks
      for (let k = 0; k < 28; k++){
        const a = (k / 28) * TWO_PI;
        spawnSpark(data.palmX, data.palmY, { ang:a, speed: 3 + Math.random()*2.5, life: 500 + Math.random()*400, size: 1.5 + Math.random()*1.5 });
      }
    } else if (openMod < 0.2){
      h.hasBurst = false; // re-arm
    }
  }
}

// ───────────────── BOOT ─────────────────
async function start(){
  ui.intro.style.display = 'none';
  ui.loading.classList.remove('hidden');

  try {
    // Audio needs a user gesture; start() is called from button click → OK
    await audio.init();
  } catch(e){
    console.warn('audio init failed', e);
  }

  if (typeof Hands === 'undefined' || typeof Camera === 'undefined'){
    showError('MediaPipe failed to load. Check your connection and reload.');
    return;
  }

  try {
    mpHands = new Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/${file}`
    });
    mpHands.setOptions({
      maxNumHands: 2,
      modelComplexity: 1,
      minDetectionConfidence: 0.6,
      minTrackingConfidence: 0.55,
      selfieMode: true,
    });
    mpHands.onResults(handleResults);

    mpCamera = new Camera(cam, {
      onFrame: async () => {
        if (mpHands) await mpHands.send({ image: cam });
      },
      width: 1280,
      height: 720,
    });
    await mpCamera.start();
    cam.classList.add('live');
    ui.loading.classList.add('hidden');
  } catch (err){
    console.error(err);
    showError(err?.message || 'Could not access camera. Check permissions.');
  }
}

function showError(msg){
  ui.loading.classList.add('hidden');
  ui.errMsg.textContent = msg;
  ui.errorBox.classList.remove('hidden');
}

// Wire up start button
ui.startBtn.addEventListener('click', () => {
  start().catch(err => {
    console.error(err);
    showError(err?.message || 'Unknown error');
  });
});

// Kick off render loop
requestAnimationFrame(render);

// Lost tracking watchdog: if no results for >1.5s, drop both hands
setInterval(() => {
  if (lastResultsTime && performance.now() - lastResultsTime > 1500){
    for (const h of hands){
      h.targetRadius = 0;
      h.size.alpha = 0.1;
      h.size.set(0);
      h.openness.set(0);
      if (h.size.v < 0.4) h.active = false;
    }
  }
}, 250);

})();
