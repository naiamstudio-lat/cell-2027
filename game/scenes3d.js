// CELL 2027 — dense classic escape-room 3D scenes (Three.js r160, MIT, vendored locally).
// Fully offline / procedural: every texture is painted on a <canvas> at runtime.
// Four intimate fixed-camera sets in ONE renderer: cell · locker · terminal · door.
//
//   import { initScenes3D } from './scenes3d.js';
//   const fx = initScenes3D(document.getElementById('gl'), { scene:'cell' });
//   fx.setScene('locker'); fx.zoomTo('keypad'); fx.highlight('steve'); fx.resetView();
import * as THREE from './vendor/three.min.js';

export const SCENE_NAMES = ['cell', 'locker', 'terminal', 'door'];
export const ZOOM_TARGETS = {
  cell:     ['wide', 'padlock', 'bricks', 'bunk', 'window'],
  locker:   ['wide', 'steve', 'dial', 'shelves'],
  terminal: ['wide', 'screen', 'postit', 'keyboard'],
  door:     ['wide', 'keypad', 'dial', 'handle'],
};

const MINT = 0x2ee6c8, VIOLET = 0x8b5cf6, PINK = 0xff2e88, INK = 0x05070a;
const MINT_CSS = '#2EE6C8', VIOLET_CSS = '#8B5CF6', PINK_CSS = '#FF2E88';
// deterministic rng so every load composes identically
let _s = 2027;
const rnd = (a = 1, b) => { _s = (_s * 16807) % 2147483647; const r = (_s - 1) / 2147483646; return b === undefined ? r * a : a + r * (b - a); };
const pick = arr => arr[Math.floor(rnd(arr.length)) % arr.length];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/* ================= procedural canvas textures ================= */
function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}
function speckle(g, w, h, n, cols, aMax = .16, sMax = 3) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = rnd(aMax); g.fillStyle = pick(cols);
    g.fillRect(rnd(w), rnd(h), rnd(1, sMax), rnd(1, sMax));
  }
  g.globalAlpha = 1;
}
function streaks(g, w, h, n, col, aMax = .22) { // rain / grime runs
  for (let i = 0; i < n; i++) {
    const x = rnd(w), y = rnd(h * .6), len = rnd(30, h * .55);
    const gr = g.createLinearGradient(0, y, 0, y + len);
    gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = rnd(.05, aMax); g.fillStyle = gr; g.fillRect(x, y, rnd(1, 4), len);
  }
  g.globalAlpha = 1;
}

const brickTex = () => canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#10151d'; g.fillRect(0, 0, w, h);
  const bh = 42, bw = 128;
  for (let row = 0; row * bh < h; row++) {
    const off = (row % 2) * bw / 2;
    for (let x = -bw; x < w + bw; x += bw) {
      const tone = pick(['#2a2f3a', '#232936', '#2e2a33', '#1f2733', '#33262e', '#26303c']);
      g.fillStyle = tone; g.fillRect(x + off + 3, row * bh + 3, bw - 6, bh - 6);
      g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + off + 3, row * bh + 3, bw - 6, 3);
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + off + 3, row * bh + bh - 7, bw - 6, 4);
      if (rnd() < .14) { g.fillStyle = 'rgba(46,230,200,.10)'; g.fillRect(x + off + rnd(bw - 30), row * bh + rnd(bh - 10), rnd(8, 30), 3); }
    }
  }
  speckle(g, w, h, 2600, ['#000', '#8fa3b5', '#2EE6C8'], .14);
  streaks(g, w, h, 46, '#000', .3); streaks(g, w, h, 16, '#2EE6C8', .10);
}, { repeat: [2, 1.15] });

const concreteTex = (base = '#161c26') => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { // panel seams + stains
    g.globalAlpha = rnd(.05, .2); g.fillStyle = pick(['#000', '#31435c', '#0a2a26']);
    g.beginPath(); g.ellipse(rnd(w), rnd(h), rnd(30, 150), rnd(16, 70), rnd(3), 0, 7); g.fill();
  }
  g.globalAlpha = 1; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3;
  g.strokeRect(2, 2, w - 4, h - 4);
  g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  speckle(g, w, h, 3200, ['#000', '#9fb8b5', '#2EE6C8', '#8B5CF6'], .12);
  streaks(g, w, h, 34, '#000', .28);
}, { repeat: [2, 1] });

const metalTex = (base = '#1b2637', seam = 'rgba(0,0,0,.6)') => canvasTex(512, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, base); gr.addColorStop(.5, '#101827'); gr.addColorStop(1, base);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 340; i++) { // brushed grain
    g.globalAlpha = rnd(.04, .12); g.strokeStyle = pick(['#c7d6e2', '#000', '#2EE6C8']);
    const y = rnd(h); g.beginPath(); g.moveTo(rnd(w * .4), y); g.lineTo(rnd(w * .6, w), y + rnd(-2, 2)); g.stroke();
  }
  g.globalAlpha = 1; g.strokeStyle = seam; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#0a0f18';
  for (const [x, y] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26], [w / 2, 26], [w / 2, h - 26]]) {
    g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
    g.fillStyle = 'rgba(199,214,226,.5)'; g.beginPath(); g.arc(x - 2, y - 2, 3, 0, 7); g.fill(); g.fillStyle = '#0a0f18';
  }
  speckle(g, w, h, 900, ['#000', '#8fa3b5'], .15);
  streaks(g, w, h, 18, '#000', .3);
});

const floorTex = () => canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#0a0f16'; g.fillRect(0, 0, w, h);
  const t = 256;
  for (let y = 0; y < h; y += t) for (let x = 0; x < w; x += t) {
    g.fillStyle = pick(['#0d141f', '#0b1119', '#101826', '#0c1620']);
    g.fillRect(x + 3, y + 3, t - 6, t - 6);
    g.fillStyle = 'rgba(46,230,200,.05)'; g.fillRect(x + 3, y + 3, t - 6, 4);
  }
  speckle(g, w, h, 4200, ['#000', '#9fd8cd', '#2EE6C8', '#FF2E88'], .13);
  for (let i = 0; i < 22; i++) { // wet sheen blotches
    const gr = g.createRadialGradient(rnd(w), rnd(h), 4, rnd(w), rnd(h), rnd(60, 200));
    gr.addColorStop(0, 'rgba(120,220,255,.13)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
}, { repeat: [3, 3] });

const cardboardTex = (tint = '#4a3b2c') => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = tint; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 130; i++) { g.globalAlpha = rnd(.05, .14); g.fillStyle = pick(['#000', '#c9a877', '#fff']); g.fillRect(rnd(w), rnd(h), rnd(4, 40), 1.6); }
  g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, h / 2 - 14, w, 28); // tape
  g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(0, h / 2 - 14, w, 3);
  speckle(g, w, h, 700, ['#000', '#e8d9bd'], .16);
});

const labelTex = (lines, o = {}) => canvasTex(o.w || 512, o.h || 256, (g, w, h) => {
  g.fillStyle = o.bg || '#dfe9e4'; g.fillRect(0, 0, w, h);
  g.fillStyle = o.bar || '#0a2a26'; g.fillRect(0, 0, w, h * .2);
  g.fillStyle = o.barFg || MINT_CSS; g.font = `800 ${h * .115}px ui-monospace,Menlo,Consolas,monospace`;
  g.textBaseline = 'middle'; g.fillText(o.barText || 'NCPD // EVIDENCE', 18, h * .105);
  g.fillStyle = o.fg || '#12202b';
  lines.forEach((ln, i) => {
    g.font = `${i === 0 ? 900 : 700} ${i === 0 ? h * .21 : h * .125}px ui-monospace,Menlo,Consolas,monospace`;
    g.fillText(ln, 18, h * .38 + i * h * .2);
  });
  // barcode
  let x = w * .68; g.fillStyle = '#12202b';
  while (x < w - 16) { const bw = rnd(2, 8); g.fillRect(x, h * .62, bw, h * .3); x += bw + rnd(2, 6); }
  speckle(g, w, h, 260, ['#5a4a33', '#000'], .12);
});

const signTex = (text, o = {}) => canvasTex(o.w || 1024, o.h || 192, (g, w, h) => {
  g.fillStyle = o.bg || '#05070A'; g.fillRect(0, 0, w, h);
  g.strokeStyle = o.fg || MINT_CSS; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = o.fg || MINT_CSS; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = o.fg || MINT_CSS; g.shadowBlur = 26;
  g.font = `900 ${o.size || h * .44}px Impact,"Arial Black",sans-serif`;
  g.fillText(text, w / 2, h / 2 + 2);
});

const skylineTex = () => canvasTex(1024, 640, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#071426'); gr.addColorStop(.55, '#0b1f33'); gr.addColorStop(1, '#160b26');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let layer = 0; layer < 3; layer++) { // neon towers
    let x = -20;
    while (x < w) {
      const bw = rnd(50, 130), bh = rnd(h * .3, h * .92) * (1 - layer * .16);
      g.fillStyle = ['#0d1c2e', '#0a1626', '#060d18'][layer];
      g.fillRect(x, h - bh, bw, bh);
      for (let wy = h - bh + 12; wy < h - 14; wy += 17) for (let wx = x + 8; wx < x + bw - 10; wx += 15)
        if (rnd() < .42) { g.globalAlpha = rnd(.35, 1); g.fillStyle = pick([MINT_CSS, '#bffcf0', VIOLET_CSS, PINK_CSS, '#ffd166']); g.fillRect(wx, wy, 7, 9); }
      g.globalAlpha = 1;
      if (rnd() < .5) { // vertical neon sign
        g.shadowBlur = 24; const col = pick([MINT_CSS, PINK_CSS, VIOLET_CSS]);
        g.shadowColor = col; g.fillStyle = col;
        g.fillRect(x + bw * rnd(.2, .7), h - bh + rnd(20, 90), 7, rnd(60, 190)); g.shadowBlur = 0;
      }
      x += bw + rnd(4, 26);
    }
  }
  streaks(g, w, h, 190, '#bfefff', .3); // rain on glass
  speckle(g, w, h, 500, ['#bfefff'], .25, 2);
});

const screenTex = () => canvasTex(1024, 600, (g, w, h) => {
  g.fillStyle = '#02120b'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(46,230,200,.14)'; g.fillRect(0, 0, w, 54);
  g.fillStyle = MINT_CSS; g.font = '800 27px ui-monospace,Menlo,Consolas,monospace';
  g.fillText('NCPD TERMINAL // fx.sh SESSION        ● KORA LINKED', 24, 38);
  const rows = [
    ['#37ff9a', '$ ls evidence/'],
    ['#d9f4ee', 'evidence.db   access.log   audit.log   notes.txt'],
    ['#37ff9a', '$ cat notes.txt'],
    ['#ffd166', 'wipe order = evidence.db → access.log → audit.log'],
    ['#37ff9a', '$ kora --skills recon,logs,wipe'],
    ['#c4b5fd', '[kora] session left unlocked · no MFA · default creds'],
    ['#c4b5fd', '[kora] internal API answers without auth · no SIEM'],
    ['#37ff9a', '$ rm evidence.db  ✓'],
    ['#ff7ab0', '⚠ audit alarm half-configured — order matters'],
    ['#37ff9a', '$ █'],
  ];
  rows.forEach(([col, txt], i) => { g.fillStyle = col; g.font = '600 30px ui-monospace,Menlo,Consolas,monospace'; g.fillText(txt, 28, 112 + i * 46); });
  // Kora rings, top right
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = i % 2 ? VIOLET_CSS : MINT_CSS; g.globalAlpha = .8 - i * .2; g.lineWidth = 4;
    g.beginPath(); g.arc(w - 118, 128, 34 + i * 24, rnd(3), rnd(3) + 4.4); g.stroke();
  }
  g.globalAlpha = 1;
  for (let y = 0; y < h; y += 5) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, y, w, 2); } // scanlines
});

const postitTex = (hero) => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = hero ? '#ffe14d' : pick(['#ffe14d', '#ffd6e8', '#bffcf0', '#e3d7ff']); g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, 0, w, 34);
  g.fillStyle = '#1c2430'; g.textAlign = 'center';
  if (hero) {
    g.font = '700 34px "Comic Sans MS","Segoe Print",cursive'; g.fillText('shift change', w / 2, 92);
    g.font = '900 76px ui-monospace,Menlo,Consolas,monospace'; g.fillText('20:27', w / 2, 176);
    g.font = '700 30px "Comic Sans MS","Segoe Print",cursive'; g.fillText("don't forget!", w / 2, 226);
  } else {
    g.strokeStyle = 'rgba(28,36,48,.75)'; g.lineWidth = 4; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) { g.beginPath(); let x = 30; const y = 84 + i * 42; g.moveTo(x, y);
      while (x < w - rnd(30, 90)) { x += rnd(14, 30); g.lineTo(x, y + rnd(-7, 7)); } g.stroke(); }
  }
  speckle(g, w, h, 120, ['#8a6d1f'], .12);
});

const posterTex = () => canvasTex(512, 720, (g, w, h) => {
  g.fillStyle = '#101a28'; g.fillRect(0, 0, w, h);
  g.strokeStyle = MINT_CSS; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
  g.fillStyle = '#e8f6f3'; g.textAlign = 'center';
  g.font = '900 74px Impact,"Arial Black",sans-serif'; g.fillText('NEOCITY', w / 2, 108);
  g.fillStyle = MINT_CSS; g.fillText('2027', w / 2, 186);
  // skyline silhouette
  let x = 40; g.fillStyle = '#05070A';
  while (x < w - 40) { const bw = rnd(26, 64), bh = rnd(90, 280); g.fillRect(x, 560 - bh, bw, bh);
    for (let i = 0; i < 26; i++) { g.fillStyle = pick([MINT_CSS, PINK_CSS, VIOLET_CSS]); g.globalAlpha = rnd(.4, 1);
      g.fillRect(x + rnd(4, bw - 8), 560 - bh + rnd(8, bh - 14), 4, 6); }
    g.globalAlpha = 1; g.fillStyle = '#05070A'; x += bw + 6; }
  g.fillStyle = PINK_CSS; g.font = '800 34px ui-monospace,Menlo,Consolas,monospace';
  g.fillText('REPORT · COMPLY · SLEEP', w / 2, 640);
  streaks(g, w, h, 30, '#000', .35);
});

const tallyTex = () => canvasTex(512, 384, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(232,246,243,.82)'; g.lineWidth = 7; g.lineCap = 'round';
  let x = 36, y = 60;
  for (let grp = 0; grp < 17; grp++) {
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x + i * 17, y); g.lineTo(x + i * 17 + rnd(-4, 4), y + 58); g.stroke(); }
    g.beginPath(); g.moveTo(x - 8, y + 50); g.lineTo(x + 62, y + 6); g.stroke();
    x += 96; if (x > w - 90) { x = 36; y += 104; }
  }
  g.fillStyle = 'rgba(255,46,136,.9)'; g.font = '900 44px ui-monospace,Menlo,Consolas,monospace';
  g.fillText('DAY ??', w - 196, h - 34);
});

const blanketTex = () => canvasTex(512, 512, (g, w, h) => {
  const cols = ['#123043', '#0e5a4e', '#1d2f4d', '#3b2a63', '#0a2a26'];
  let y = 0; while (y < h) { const bh = rnd(34, 84); g.fillStyle = pick(cols); g.fillRect(0, y, w, bh);
    g.fillStyle = 'rgba(46,230,200,.35)'; g.fillRect(0, y, w, 3); y += bh; }
  speckle(g, w, h, 2400, ['#000', '#bffcf0'], .12);
}, { repeat: [1.6, 1.6] });

const hazardTex = () => canvasTex(512, 128, (g, w, h) => {
  g.fillStyle = '#0c0f14'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd166';
  for (let x = -h; x < w; x += 72) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 36, h); g.lineTo(x + 36 + h, 0); g.lineTo(x + h, 0); g.fill(); }
  speckle(g, w, h, 600, ['#000'], .3);
}, { repeat: [3, 1] });

const dialFaceTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#0d1626'; g.beginPath(); g.arc(256, 256, 250, 0, 7); g.fill();
  g.strokeStyle = MINT_CSS; g.lineWidth = 6; g.beginPath(); g.arc(256, 256, 238, 0, 7); g.stroke();
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2, big = i % 5 === 0;
    g.strokeStyle = big ? '#e8f6f3' : 'rgba(159,184,181,.6)'; g.lineWidth = big ? 7 : 3;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * (big ? 196 : 212), 256 + Math.sin(a) * (big ? 196 : 212));
    g.lineTo(256 + Math.cos(a) * 230, 256 + Math.sin(a) * 230); g.stroke();
    if (big) { g.fillStyle = i % 15 === 0 ? PINK_CSS : MINT_CSS; g.font = '900 40px ui-monospace,Menlo,Consolas,monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(i / 5 * 10), 256 + Math.cos(a) * 162, 256 + Math.sin(a) * 162); }
  }
  g.fillStyle = '#e8f6f3'; g.font = '800 30px ui-monospace,Menlo,Consolas,monospace';
  g.textAlign = 'center'; g.fillText('BLOCK C', 256, 336);
});

const glowTex = () => canvasTex(256, 256, (g, w, h) => {
  const gr = g.createRadialGradient(128, 128, 2, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.35, 'rgba(255,255,255,.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});

/* ================= materials & mesh helpers ================= */
const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: .72, metalness: .18 }, o));
const MAT = {
  darkMetal: std({ color: 0x1a2434, roughness: .42, metalness: .82 }),
  steel: std({ color: 0x8fa3b5, roughness: .3, metalness: .92 }),
  blackMetal: std({ color: 0x0b0f16, roughness: .5, metalness: .7 }),
  chrome: std({ color: 0xc7d6e2, roughness: .16, metalness: 1 }),
  plastic: c => std({ color: c, roughness: .55, metalness: .05 }),
  paper: std({ color: 0xe8f6f3, roughness: .92, metalness: 0 }),
};
const _glow = glowTex();
function add(parent, geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
  if (o.s) m.scale.set(o.s[0], o.s[1], o.s[2]);
  m.castShadow = o.cast !== false; m.receiveShadow = o.recv !== false;
  parent.add(m); return m;
}
const B = (p, mat, w, h, d, x, y, z, o) => add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z, o);
const CY = (p, mat, r1, r2, h, x, y, z, o = {}) => add(p, new THREE.CylinderGeometry(r1, r2, h, o.seg || 20), mat, x, y, z, o);
const SP = (p, mat, r, x, y, z, o = {}) => add(p, new THREE.SphereGeometry(r, o.seg || 20, 14), mat, x, y, z, o);
const PL = (p, mat, w, h, x, y, z, o) => add(p, new THREE.PlaneGeometry(w, h), mat, x, y, z, Object.assign({ cast: false }, o));
const TO = (p, mat, r, tube, x, y, z, o = {}) => add(p, new THREE.TorusGeometry(r, tube, 10, 40, o.arc || Math.PI * 2), mat, x, y, z, o);

function neon(parent, color, w, h, d, x, y, z, o = {}) {
  const m = B(parent, new THREE.MeshStandardMaterial({
    color: 0x0a0f14, emissive: color, emissiveIntensity: o.ei || 2.6, roughness: .4,
  }), w, h, d, x, y, z, Object.assign({ cast: false }, o));
  if (o.glow !== false) { // additive halo so the tube actually blooms on the wall
    const s = o.glowScale || 3.2;
    const halo = PL(parent, new THREE.MeshBasicMaterial({
      map: _glow, color, transparent: true, opacity: o.glowOp ?? .34,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }), Math.max(w, h) * s, Math.max(w, h) * s * (w >= h ? .42 : 1), x, y, z + (o.glowZ ?? .03),
      { rx: o.rx, ry: o.ry, rz: o.rz, recv: false });
    halo.renderOrder = 5;
  }
  return m;
}
function labelPlane(parent, tex, w, h, x, y, z, o = {}) {
  return PL(parent, new THREE.MeshStandardMaterial({
    map: tex, roughness: .85, metalness: 0,
    emissive: 0xffffff, emissiveMap: o.glow ? tex : null, emissiveIntensity: o.glow ? .55 : 0,
    transparent: !!o.transparent,
  }), w, h, x, y, z, o);
}
function tube(parent, pts, r, mat) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  return add(parent, new THREE.TubeGeometry(curve, 32, r, 8), mat);
}
function puddle(parent, x, z, sx, sz, tint = 0x0d2b33) {
  const m = add(parent, new THREE.CircleGeometry(.5, 28), std({
    color: tint, roughness: .05, metalness: .92, transparent: true, opacity: .88,
  }), x, .012, z, { rx: -Math.PI / 2, cast: false });
  m.scale.set(sx, sz, 1); return m;
}
function reflectStreak(parent, color, x, z, len, wid, op = .3) { // fake wet-floor neon reflection
  const m = PL(parent, new THREE.MeshBasicMaterial({
    map: _glow, color, transparent: true, opacity: op,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }), wid, len, x, .02, z, { rx: -Math.PI / 2, recv: false });
  m.renderOrder = 3; return m;
}
function dust(parent, n, color, spread = [6.4, 3.2, 3.4], size = .02, op = .5) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    p[i * 3] = (rnd() - .5) * spread[0]; p[i * 3 + 1] = rnd(spread[1]) + .15; p[i * 3 + 2] = (rnd() - .5) * spread[2];
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({
    color, size, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  parent.add(pts); return pts;
}
function rainLines(parent, n, area, color = 0x9fe8ff, op = .5) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const x = area.x + (rnd() - .5) * area.w, y = area.y + (rnd() - .5) * area.h, z = area.z + (rnd() - .5) * .3;
    p.set([x, y, z, x - .035, y - rnd(.14, .3), z], i * 6);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
    color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  parent.add(lines); return lines;
}
function padlock(parent, x, y, z, s = 1, o = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s);
  if (o.ry) g.rotation.y = o.ry; if (o.rz) g.rotation.z = o.rz;
  parent.add(g);
  const bodyMat = std({ color: 0x2a3648, roughness: .34, metalness: .9, map: metalTex('#24334a') });
  B(g, bodyMat, .34, .4, .13, 0, -.1, 0);
  B(g, std({ color: 0x101827, roughness: .4, metalness: .8 }), .36, .07, .14, 0, .115, 0); // top plate
  TO(g, MAT.chrome, .125, .032, 0, .13, 0, { arc: Math.PI });                              // shackle
  CY(g, MAT.blackMetal, .045, .045, .03, 0, -.05, .07, { rx: Math.PI / 2 });               // keyhole boss
  B(g, MAT.blackMetal, .028, .1, .02, 0, -.14, .072);
  neon(g, PINK, .2, .022, .012, 0, -.27, .07, { glow: false, ei: 1.8 });                    // alarm LED strip
  for (const dx of [-.13, .13]) CY(g, MAT.steel, .02, .02, .02, dx, -.24, .068, { rx: Math.PI / 2 });
  return g;
}
function chain(parent, x0, y0, z0, x1, y1, z1, sag = .22, links = 11) {
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag, z = z0 + (z1 - z0) * t;
    TO(parent, MAT.steel, .045, .013, x, y, z, { ry: i % 2 ? Math.PI / 2 : 0, rz: .5 });
  }
}

/* room shell: intimate fixed set, back wall z=-1.7, floor y=0, ceiling y=3.55 */
function shell(scene, o = {}) {
  const g = new THREE.Group(); scene.add(g);
  const wallMat = std({ map: o.wallTex || concreteTex(), roughness: .88, metalness: .08, bumpMap: o.wallTex || null, bumpScale: .6 });
  const sideMat = std({ map: concreteTex('#11161f'), roughness: .9, metalness: .06 });
  PL(g, wallMat, 8.4, 3.9, 0, 1.8, -1.7, { recv: true });
  PL(g, sideMat, 5.4, 3.9, -3.55, 1.8, .7, { ry: Math.PI / 2.35 });
  PL(g, sideMat, 5.4, 3.9, 3.55, 1.8, .7, { ry: -Math.PI / 2.35 });
  const floor = PL(g, std({ map: floorTex(), roughness: .17, metalness: .58 }), 8.6, 6.4, 0, 0, .9, { rx: -Math.PI / 2, recv: true });
  PL(g, std({ color: 0x0a0e15, roughness: .95 }), 8.6, 6.4, 0, 3.58, .9, { rx: Math.PI / 2 });
  for (let i = -2; i <= 2; i++) B(g, MAT.blackMetal, .16, .2, 5.6, i * 1.7, 3.46, .6);       // ceiling beams
  B(g, MAT.darkMetal, 8.4, .14, .06, 0, .07, -1.66);                                          // skirting
  // pipes along the ceiling + wall cable runs
  CY(g, MAT.darkMetal, .055, .055, 8.2, 0, 3.32, -1.5, { rz: Math.PI / 2 });
  CY(g, std({ color: 0x274b52, roughness: .45, metalness: .8 }), .038, .038, 8.2, 0, 3.18, -1.56, { rz: Math.PI / 2 });
  for (let i = -3; i <= 3; i++) TO(g, MAT.steel, .07, .016, i * 1.15, 3.32, -1.5, { ry: Math.PI / 2 });
  tube(g, [[-3.4, 3.05, -1.6], [-1.2, 2.9, -1.62], [1.4, 3.02, -1.6], [3.4, 2.88, -1.58]], .022, MAT.blackMetal);
  // vent grille
  const vent = new THREE.Group(); vent.position.set(o.ventX ?? -2.9, 3.02, -1.66); g.add(vent);
  B(vent, MAT.darkMetal, .78, .5, .05, 0, 0, 0);
  for (let i = 0; i < 6; i++) B(vent, MAT.blackMetal, .66, .045, .03, 0, -.18 + i * .072, .035, { rx: .5 });
  neon(vent, MINT, .05, .05, .02, .3, .18, .04, { glow: false, ei: 2 });
  return { group: g, floor };
}
function baseLights(scene, o = {}) {
  scene.background = new THREE.Color(INK);
  scene.fog = new THREE.FogExp2(INK, o.fog ?? .045);
  scene.add(new THREE.HemisphereLight(0x35506b, 0x0a0d12, .85));
  const key = new THREE.SpotLight(o.keyColor || 0xbffcf0, o.keyI || 55, 16, .78, .55, 1.6);
  key.position.set(...(o.keyPos || [1.6, 3.3, 3.4]));
  key.target.position.set(0, 1.3, -1);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004;
  scene.add(key, key.target);
  const pt = (color, i, x, y, z, dist = 9) => {
    const l = new THREE.PointLight(color, i, dist, 1.9); l.position.set(x, y, z); scene.add(l); return l;
  };
  return { key, pt };
}

/* ================= SCENE 1 · CELL C-07 ================= */
function buildCell() {
  const scene = new THREE.Scene();
  const { pt } = baseLights(scene, { keyPos: [-1.4, 3.35, 3.2], keyI: 48 });
  shell(scene, { wallTex: brickTex(), ventX: -3.0 });
  const g = new THREE.Group(); scene.add(g);
  const updaters = [];

  // --- barred window, neon rain outside (upper right) ---
  const win = new THREE.Group(); win.position.set(1.95, 2.42, -1.66); g.add(win);
  labelPlane(win, skylineTex(), 1.72, 1.12, 0, 0, -.02, { glow: true });
  B(win, MAT.blackMetal, 1.86, .09, .12, 0, .6, .02); B(win, MAT.blackMetal, 1.86, .09, .16, 0, -.6, .05);
  B(win, MAT.blackMetal, .09, 1.28, .12, -.92, 0, .02); B(win, MAT.blackMetal, .09, 1.28, .12, .92, 0, .02);
  for (let i = -2; i <= 2; i++) CY(win, MAT.darkMetal, .026, .026, 1.14, i * .34, 0, .07);
  CY(win, MAT.darkMetal, .026, .026, 1.8, 0, .05, .07, { rz: Math.PI / 2 });
  const rain = rainLines(win, 130, { x: 0, y: 0, z: .12, w: 1.7, h: 1.1 }, 0x9fe8ff, .55);
  updaters.push((t, dt) => { rain.position.y = -((t * .85) % .34); });
  // light shaft spilling in
  const shaft = PL(g, new THREE.MeshBasicMaterial({ map: _glow, color: PINK, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    2.4, 3.1, 1.55, 1.5, -.7, { rx: .62, rz: .28, recv: false });
  shaft.renderOrder = 4;
  pt(PINK, 15, 2.15, 2.5, -.8); pt(MINT, 9, 1.3, 2.2, -.4);

  // --- bunk / bench (left) ---
  const bunk = new THREE.Group(); bunk.position.set(-1.85, 0, -1.05); g.add(bunk);
  for (const [x, z] of [[-1.05, -.42], [1.05, -.42], [-1.05, .42], [1.05, .42]])
    CY(bunk, MAT.darkMetal, .045, .045, 1.72, x, .86, z);
  for (const y of [.52, 1.52]) { // two deck frames + slats
    B(bunk, MAT.darkMetal, 2.2, .07, .07, 0, y, -.42); B(bunk, MAT.darkMetal, 2.2, .07, .07, 0, y, .42);
    for (let i = 0; i < 9; i++) B(bunk, MAT.steel, .09, .035, .86, -1 + i * .25, y + .02, 0);
  }
  const matt = std({ color: 0x24344d, roughness: .94 });
  B(bunk, matt, 2.08, .17, .84, 0, .65, 0);                                   // lower mattress
  B(bunk, std({ map: blanketTex(), roughness: .96 }), 1.5, .1, .9, .24, .76, .02, { rz: .02 }); // blanket
  B(bunk, std({ map: blanketTex(), roughness: .96 }), .09, .44, .9, .96, .55, .02);              // drape
  B(bunk, std({ color: 0xd7e6e2, roughness: .95 }), .52, .15, .6, -.72, .78, 0, { rz: .06 });   // pillow
  B(bunk, matt, 2.08, .15, .84, 0, 1.63, 0);                                  // upper mattress
  B(bunk, std({ color: 0x2c2140, roughness: .96 }), 1.7, .09, .86, -.1, 1.74, 0);
  B(bunk, std({ color: 0xc9d8d4, roughness: .95 }), .5, .14, .58, .74, 1.8, 0, { rz: -.05 });
  for (let i = 0; i < 5; i++) CY(bunk, MAT.steel, .026, .026, .4, 1.12, .28 + i * .34, 0, { rx: Math.PI / 2 }); // ladder
  neon(bunk, VIOLET, 1.9, .03, .03, 0, .42, .47, { ei: 2.2 });                // under-bunk violet strip
  pt(VIOLET, 7, -1.85, .55, -.35);
  // life under / on the bunk: crate, shoes, book, mug, radio
  B(bunk, std({ map: cardboardTex('#3a3f4a'), roughness: .9 }), .62, .4, .5, -.55, .2, .1, { ry: .14 });
  for (const dx of [.42, .66]) { B(bunk, MAT.plastic(0x141c28), .13, .1, .34, dx, .05, .52, { ry: rnd(-.3, .3) });
    neon(bunk, MINT, .13, .025, .02, dx, .045, .69, { glow: false, ei: 1.4 }); }
  B(bunk, MAT.plastic(0x5b21b6), .3, .045, .22, -.28, .86, .18, { ry: -.4 });
  B(bunk, MAT.paper, .27, .02, .2, -.28, .885, .18, { ry: -.4 });
  CY(bunk, MAT.plastic(0x0e5a4e), .055, .048, .11, .62, .87, -.18);
  const radio = new THREE.Group(); radio.position.set(.86, .86, .22); radio.rotation.y = -.5; bunk.add(radio);
  B(radio, MAT.blackMetal, .34, .18, .1, 0, 0, 0);
  CY(radio, MAT.darkMetal, .055, .055, .02, -.09, 0, .055, { rx: Math.PI / 2 });
  const radioLed = neon(radio, PINK, .035, .035, .015, .1, .04, .055, { glow: false });
  CY(radio, MAT.chrome, .008, .008, .5, .14, .3, 0, { rz: -.5 });
  updaters.push(t => { radioLed.material.emissiveIntensity = (Math.sin(t * 4.2) > .55) ? 3.2 : .25; });

  // --- loose bricks with hidden nails (right wall, low) ---
  const bricks = new THREE.Group(); bricks.position.set(2.62, .78, -1.6); g.add(bricks);
  const brickMat = std({ color: 0x39414f, roughness: .92, bumpMap: brickTex(), bumpScale: .4 });
  B(bricks, std({ color: 0x05070a, roughness: 1 }), .92, .78, .06, 0, 0, -.03); // dark cavity
  const loose = [[-.3, .26, .1, .06], [.08, .28, .16, -.1], [.38, .22, .07, .14], [-.34, -.02, .15, -.07],
                 [.42, -.08, .12, .05], [-.12, -.3, .09, .12], [.3, -.32, .05, -.05], [-.44, -.3, .04, .2]];
  for (const [x, y, z, rz] of loose) B(bricks, brickMat, .34, .17, .16, x, y, z, { rz, ry: rnd(-.16, .16) });
  B(bricks, brickMat, .34, .17, .16, -.2, -.72, .42, { rx: .4, ry: .7 });      // fallen brick
  B(bricks, brickMat, .3, .15, .15, .34, -.75, .55, { ry: -.5 });
  for (let i = 0; i < 3; i++) // nails glinting in the gap
    CY(bricks, MAT.chrome, .011, .004, .24, -.02 + i * .09, .02 - i * .05, .1, { rz: 1.15 + i * .22, rx: .3 });
  neon(bricks, MINT, .05, .05, .02, .05, .05, .16, { ei: 1.6, glowOp: .5 });   // glint marker
  add(bricks, new THREE.ConeGeometry(.42, .2, 18), std({ color: 0x2a2f3a, roughness: 1 }), 0, -.76, .35, { s: [1, 1, .7] }); // dust pile

  // --- sink + mirror + poster + tally (density on the back wall) ---
  const sink = new THREE.Group(); sink.position.set(.78, 0, -1.42); g.add(sink);
  CY(sink, MAT.steel, .3, .2, .24, 0, .86, 0, { seg: 24 });
  CY(sink, MAT.darkMetal, .07, .07, .8, 0, .42, -.08);
  tube(sink, [[0, .98, -.2], [0, 1.22, -.2], [0, 1.26, -.02], [0, 1.14, .04]], .028, MAT.chrome);
  CY(sink, MAT.chrome, .05, .05, .04, -.16, 1.02, -.2); CY(sink, MAT.chrome, .05, .05, .04, .16, 1.02, -.2);
  const drip = SP(sink, std({ color: 0x9fe8ff, roughness: .05, metalness: .4, transparent: true, opacity: .85 }), .02, 0, 1.1, .04);
  updaters.push(t => { const k = (t * .55) % 1; drip.position.y = 1.1 - k * .16; drip.scale.setScalar(1 - k * .4); });
  labelPlane(g, metalTex('#31435c'), .62, .86, .78, 1.86, -1.66, { glow: true });   // scratched mirror
  neon(g, MINT, .66, .03, .02, .78, 2.31, -1.64, { ei: 2 });
  labelPlane(g, posterTex(), .78, 1.1, -.28, 2.18, -1.67, { rz: .015 });
  labelPlane(g, tallyTex(), 1.05, .79, -3.02, 1.95, -1.67, { transparent: true, rz: -.02 });
  labelPlane(g, signTex('CELL C-07', { fg: MINT_CSS, h: 160 }), 1.25, .31, -.28, 3.08, -1.66, { glow: true });
  neon(g, MINT, 3.4, .035, .035, -.7, 3.42, -1.55, { ei: 2.4 });               // ceiling neon run
  pt(MINT, 11, -.7, 3.1, -.7);
  // shelf with cup / books / contraband phone
  B(g, MAT.darkMetal, 1.15, .05, .3, -2.85, 1.28, -1.52);
  for (let i = 0; i < 5; i++) B(g, MAT.plastic(pick([0x5b21b6, 0x0e5a4e, 0x7a1038, 0x1d2f4d, 0x8a6d1f])),
    .07, rnd(.3, .42), .22, -3.28 + i * .085, 1.47, -1.52, { rz: i === 4 ? -.22 : 0 });
  CY(g, MAT.plastic(0xe8f6f3), .05, .042, .1, -2.52, 1.36, -1.5);
  const phone = B(g, MAT.blackMetal, .15, .3, .025, -2.34, 1.47, -1.54, { rz: -.12 });
  neon(g, VIOLET, .12, .24, .008, -2.34, 1.47, -1.522, { rz: -.12, glow: false, ei: 1.5 });
  // bucket, papers, drain
  CY(g, std({ color: 0x274b52, roughness: .5, metalness: .7 }), .24, .18, .42, 3.0, .21, -.9, { seg: 22 });
  TO(g, MAT.steel, .23, .014, 3.0, .44, -.9, { arc: Math.PI });
  for (let i = 0; i < 6; i++) PL(g, MAT.paper, .3, .42, rnd(-2.6, 2.8), .015 + i * .0012, rnd(-.6, 1.3),
    { rx: -Math.PI / 2, rz: rnd(3), recv: true });
  CY(g, MAT.blackMetal, .17, .17, .02, .5, .012, .55, { seg: 24 });
  for (let i = 0; i < 5; i++) B(g, MAT.steel, .26, .012, .03, .5, .026, .45 + i * .05);
  puddle(g, 1.7, .5, 2.6, 1.5); puddle(g, -1.5, 1.15, 2, 1.1, 0x1a1030);
  reflectStreak(g, PINK, 1.95, .35, 2.6, .85, .34);
  reflectStreak(g, MINT, -.7, .2, 2.2, 1.15, .22);
  reflectStreak(g, VIOLET, -1.85, .55, 1.7, .8, .26);
  const motes = dust(g, 240, MINT, [6.6, 3.1, 3.2], .018, .42);
  updaters.push(t => { motes.rotation.y = Math.sin(t * .07) * .05; motes.position.y = Math.sin(t * .24) * .05; });

  // --- foreground bars + padlock + chain (the classic frame) ---
  const fg = new THREE.Group(); scene.add(fg);
  for (const x of [-1.32, -.78, .78, 1.32]) CY(fg, MAT.blackMetal, .042, .042, 3.6, x, 1.72, 3.05, { seg: 14 });
  CY(fg, MAT.blackMetal, .038, .038, 3.1, 0, .42, 3.05, { rz: Math.PI / 2 });
  CY(fg, MAT.blackMetal, .038, .038, 3.1, 0, 3.06, 3.05, { rz: Math.PI / 2 });
  for (const x of [-1.32, -.78, .78, 1.32]) for (const y of [.42, 3.06])
    TO(fg, MAT.darkMetal, .06, .02, x, y, 3.05, { rx: Math.PI / 2 });
  const lock = padlock(fg, .98, 1.28, 3.14, 1.25, { rz: -.06 });
  chain(fg, .8, 1.62, 3.08, 1.3, 1.95, 3.06, .16, 9);
  chain(fg, .82, 1.05, 3.08, 1.32, .72, 3.06, .14, 9);
  updaters.push(t => { lock.rotation.z = -.06 + Math.sin(t * 1.1) * .022; });
  pt(PINK, 5, 1.1, 1.5, 3.7, 5);

  return {
    scene, updaters,
    cam: { pos: [0, 1.72, 5.55], look: [0, 1.5, -1] },
    zooms: {
      wide:    { pos: [0, 1.72, 5.55], look: [0, 1.5, -1] },
      padlock: { pos: [.98, 1.32, 4.32], look: [.98, 1.22, 3.14] },
      bricks:  { pos: [2.35, 1.0, .55], look: [2.62, .8, -1.55] },
      bunk:    { pos: [-1.5, 1.25, 1.35], look: [-1.95, .8, -1.05] },
      window:  { pos: [1.55, 2.2, .7], look: [1.95, 2.42, -1.62] },
    },
    hotspots: {
      padlock: [.98, 1.28, 3.2], bricks: [2.62, .82, -1.42], bunk: [-1.85, .85, -.55],
      window: [1.95, 2.42, -1.5], sink: [.78, 1.0, -1.3], poster: [-.28, 2.18, -1.6],
    },
  };
}

/* ================= SCENE 2 · EVIDENCE LOCKER ================= */
function buildLocker() {
  const scene = new THREE.Scene();
  const { pt } = baseLights(scene, { keyPos: [.4, 3.4, 3.6], keyI: 58 });
  shell(scene, { wallTex: metalTex('#182336'), ventX: 3.0 });
  const g = new THREE.Group(); scene.add(g);
  const updaters = [];
  labelPlane(g, signTex('EVIDENCE // BLOCK C', { fg: MINT_CSS }), 2.7, .5, 0, 3.14, -1.66, { glow: true });
  neon(g, MINT, 4.6, .04, .04, 0, 3.44, -1.2, { ei: 2.8 });
  const tubeLight = pt(MINT, 16, 0, 3.15, -.2);
  updaters.push(t => { tubeLight.intensity = 16 + (Math.sin(t * 47) > .93 ? -7 : Math.sin(t * 2.3) * 1.2); }); // fluorescent flicker

  const boxMats = [cardboardTex('#4a3b2c'), cardboardTex('#3d3428'), cardboardTex('#54432f'), cardboardTex('#37404c')]
    .map(t => std({ map: t, roughness: .92 }));
  const labelPool = [
    ['CASE 114', 'seized · sector 07'], ['M. VEGA', 'personal effects'], ['CASE 209', 'do not open'],
    ['J. OKONKOR', 'phone + keys'], ['CASE 331', 'lab pending'], ['R. IBARRA', 'wallet · cards'],
    ['CASE 077', 'camera 12 dump'], ['A. PETROV', 'tools · seized'], ['CASE 512', 'court hold'],
    ['L. CHEN', 'jacket · gloves'], ['CASE 640', 'usb drives ×4'], ['D. MARSH', 'helmet · visor'],
  ].map(([a, b]) => labelTex([a, b], { barText: 'NCPD // EVIDENCE' }));
  const binCols = [0x123043, 0x2c2140, 0x0e3a34, 0x3a1030];

  function shelfUnit(cx, heroShelf) {
    const u = new THREE.Group(); u.position.set(cx, 0, -1.28); g.add(u);
    for (const x of [-.92, .92]) B(u, MAT.darkMetal, .08, 2.86, .62, x, 1.43, 0);
    B(u, std({ color: 0x101827, roughness: .8, metalness: .4 }), 1.9, 2.86, .05, 0, 1.43, -.3);
    for (let s = 0; s < 4; s++) {
      const y = .24 + s * .72;
      B(u, MAT.darkMetal, 1.92, .055, .66, 0, y, 0);
      neon(u, s % 2 ? VIOLET : MINT, 1.86, .018, .018, 0, y - .045, .33, { glow: false, ei: 1.15 });
      if (heroShelf && s === 1) continue; // hero box placed by caller
      let x = -.78;
      while (x < .62) {
        const kind = rnd();
        if (kind < .62) { // labelled evidence box
          const bw = rnd(.34, .52), bh = rnd(.3, .46);
          B(u, pick(boxMats), bw, bh, .48, x + bw / 2, y + .03 + bh / 2, rnd(-.04, .04), { ry: rnd(-.05, .05) });
          labelPlane(u, pick(labelPool), bw * .8, bw * .4, x + bw / 2, y + .05 + bh / 2, .255);
          x += bw + .045;
        } else if (kind < .82) { // translucent bin with glowing contents
          const bw = rnd(.36, .48);
          B(u, std({ color: pick(binCols), roughness: .35, metalness: .1, transparent: true, opacity: .82 }),
            bw, .38, .46, x + bw / 2, y + .22, 0);
          neon(u, pick([MINT, VIOLET, PINK]), bw * .6, .05, .02, x + bw / 2, y + .3, .24, { glow: false, ei: 1.3 });
          x += bw + .045;
        } else { // seized bottles / jars
          for (let i = 0; i < 3; i++) {
            CY(u, std({ color: pick([0x0e5a4e, 0x5b21b6, 0x7a1038]), roughness: .15, metalness: .3, transparent: true, opacity: .85 }),
              .055, .055, rnd(.26, .4), x + .09 + i * .14, y + .19, rnd(-.1, .12));
            CY(u, MAT.chrome, .04, .04, .05, x + .09 + i * .14, y + .4, 0);
          }
          x += .5;
        }
      }
    }
    B(u, MAT.darkMetal, 1.92, .07, .66, 0, 2.9, 0);
    return u;
  }
  shelfUnit(-2.05, false); shelfUnit(0, true); shelfUnit(2.05, false);

  // --- hero: STEVE box, centre shelf, own padlock ---
  const hero = new THREE.Group(); hero.position.set(0, .99, -1.22); g.add(hero);
  B(hero, std({ map: cardboardTex('#5a4630'), roughness: .9 }), 1.06, .58, .56, 0, .29, 0);
  B(hero, std({ color: 0x2a2016, roughness: .95 }), 1.1, .07, .6, 0, .6, 0); // lid
  labelPlane(hero, labelTex(['STEVE', 'PERSONAL EFFECTS', 'phone · usb · transit card'],
    { barText: 'NCPD // EVIDENCE — DO NOT RELEASE', bar: '#3a0a22', barFg: PINK_CSS, w: 768, h: 384 }),
    .92, .46, 0, .3, .29);
  const heroLock = padlock(hero, .34, .52, .34, .72, { rz: .05 });
  neon(hero, MINT, 1.12, .025, .025, 0, .015, .3, { ei: 2.4 });               // mint under-glow
  pt(MINT, 8, 0, 1.5, -.35);
  // neighbours on the hero shelf: helmet, evidence bags, tagged phone
  const helmet = SP(g, std({ color: 0x1d2f4d, roughness: .25, metalness: .6 }), .21, -.72, 1.14, -1.24, { s: [1, .82, 1] });
  neon(g, PINK, .3, .035, .02, -.72, 1.1, -1.04, { glow: false, ei: 1.8 });
  for (let i = 0; i < 3; i++) {
    const bag = B(g, std({ color: 0xbfefff, roughness: .2, transparent: true, opacity: .34 }),
      .3, .42, .05, .68 + (i % 2) * .1, 1.22, -1.38 + i * .09, { rz: rnd(-.14, .14), ry: rnd(-.2, .2) });
    B(g, MAT.plastic(pick([0x141c28, 0x5b21b6, 0x7a1038])), .2, .3, .03, bag.position.x, 1.2, bag.position.z + .01, { rz: bag.rotation.z });
    labelPlane(g, labelTex(['EXHIBIT ' + (i + 3)], { w: 256, h: 128 }), .2, .1, bag.position.x, 1.38, bag.position.z + .045, { rz: bag.rotation.z });
  }

  // --- caged lockers right, dial locks; rolling ladder left ---
  const cage = new THREE.Group(); cage.position.set(3.18, 0, -.55); cage.rotation.y = -.62; g.add(cage);
  B(cage, std({ map: metalTex('#1b2637'), roughness: .5, metalness: .75 }), .95, 2.5, .5, 0, 1.25, 0);
  for (let r = 0; r < 3; r++) {
    B(cage, MAT.blackMetal, .8, .72, .03, 0, .48 + r * .8, .26);
    for (let i = 0; i < 7; i++) CY(cage, MAT.steel, .008, .008, .68, -.33 + i * .11, .48 + r * .8, .285);
    for (let i = 0; i < 5; i++) CY(cage, MAT.steel, .008, .008, .76, 0, .2 + r * .8 + i * .15, .285, { rz: Math.PI / 2 });
    CY(cage, MAT.darkMetal, .075, .075, .05, .28, .48 + r * .8, .3, { rx: Math.PI / 2 });   // dial
    neon(cage, r === 1 ? MINT : PINK, .04, .04, .02, .28, .62 + r * .8, .3, { glow: false, ei: 2 });
  }
  const ladder = new THREE.Group(); ladder.position.set(-2.95, 0, -.5); ladder.rotation.z = .16; ladder.rotation.y = .35; g.add(ladder);
  for (const x of [-.26, .26]) CY(ladder, MAT.steel, .03, .03, 2.7, x, 1.35, 0);
  for (let i = 0; i < 8; i++) CY(ladder, MAT.darkMetal, .024, .024, .52, 0, .3 + i * .32, 0, { rz: Math.PI / 2 });
  for (const x of [-.26, .26]) TO(ladder, MAT.blackMetal, .09, .03, x, .09, .1, { ry: Math.PI / 2 });

  // --- CCTV, clock, hanging tags, foreground desk edge ---
  const cctv = new THREE.Group(); cctv.position.set(-3.05, 3.05, -.6); cctv.rotation.set(.42, .7, 0); g.add(cctv);
  CY(cctv, MAT.blackMetal, .09, .11, .42, 0, 0, 0, { rx: Math.PI / 2 });
  CY(cctv, std({ color: 0x0a1a2a, roughness: .1, metalness: .8 }), .07, .07, .03, 0, 0, .22, { rx: Math.PI / 2 });
  const cctvLed = neon(cctv, PINK, .035, .035, .02, .08, .09, .16, { glow: false });
  updaters.push(t => { cctvLed.material.emissiveIntensity = Math.sin(t * 2.6) > 0 ? 3.4 : .3; cctv.rotation.y = .7 + Math.sin(t * .32) * .3; });
  const clockG = new THREE.Group(); clockG.position.set(3.0, 2.95, -1.62); g.add(clockG);
  CY(clockG, MAT.blackMetal, .3, .3, .06, 0, 0, 0, { rx: Math.PI / 2 });
  labelPlane(clockG, dialFaceTex(), .56, .56, 0, 0, .035, { transparent: true });
  const minHand = B(clockG, MAT.paper, .025, .24, .012, 0, 0, .045);
  const hrHand = B(clockG, std({ color: PINK, emissive: PINK, emissiveIntensity: 1.4 }), .035, .16, .012, 0, 0, .05);
  minHand.geometry.translate(0, .1, 0); hrHand.geometry.translate(0, .06, 0);
  updaters.push(t => { minHand.rotation.z = -t * .12; hrHand.rotation.z = -2.2 - t * .01; });
  for (let i = 0; i < 5; i++) { // evidence tags on strings, foreground left
    const x = -2.7 + i * .34, top = 3.5, len = rnd(.5, 1.05);
    CY(g, MAT.paper, .004, .004, len, x, top - len / 2, 1.55);
    labelPlane(g, labelTex(['#' + (104 + i * 37)], { w: 256, h: 160 }), .24, .15, x, top - len - .08, 1.55, { ry: rnd(-.4, .4), rz: rnd(-.16, .16) });
  }
  const desk = new THREE.Group(); desk.position.set(1.55, 0, 1.9); desk.rotation.y = -.18; g.add(desk);
  B(desk, std({ map: metalTex('#141e2e'), roughness: .4, metalness: .7 }), 2.5, .09, 1.05, 0, .82, 0);
  B(desk, MAT.blackMetal, 2.3, .78, .9, 0, .4, 0);
  B(desk, MAT.plastic(0x3a2c1c), .46, .03, .62, -.6, .885, .05, { ry: .24 });   // clipboard
  PL(desk, MAT.paper, .4, .55, -.6, .905, .05, { rx: -Math.PI / 2, rz: -.24 });
  CY(desk, MAT.plastic(0xe8f6f3), .055, .048, .12, .55, .93, -.15);
  B(desk, MAT.blackMetal, .34, .05, .24, .15, .9, .18, { ry: -.3 });           // seized tablet
  neon(desk, VIOLET, .3, .012, .2, .15, .93, .18, { ry: -.3, glow: false, ei: 1.2 });
  puddle(g, -.4, .75, 3.2, 1.7); puddle(g, 2.2, 1.2, 1.9, 1.1, 0x140f2e);
  reflectStreak(g, MINT, 0, .55, 2.9, 1.5, .3);
  reflectStreak(g, VIOLET, -2.05, .5, 2.3, .8, .22);
  reflectStreak(g, PINK, 2.9, .8, 2, .6, .2);
  const motes = dust(g, 200, 0x9fd8cd, [6.6, 3.1, 3], .016, .36);
  updaters.push(t => { motes.position.y = Math.sin(t * .2) * .05; heroLock.rotation.z = .05 + Math.sin(t * 1.3) * .03; });
  pt(VIOLET, 9, -2.6, 2.2, .4); pt(PINK, 6, 2.9, 1.4, .8);

  return {
    scene, updaters,
    cam: { pos: [0, 1.78, 5.35], look: [0, 1.5, -1.1] },
    zooms: {
      wide:    { pos: [0, 1.78, 5.35], look: [0, 1.5, -1.1] },
      steve:   { pos: [.18, 1.42, .75], look: [0, 1.3, -1.2] },
      dial:    { pos: [2.35, 1.45, .95], look: [3.1, 1.3, -.5] },
      shelves: { pos: [-1.7, 2.0, 1.5], look: [-2.1, 1.7, -1.28] },
    },
    hotspots: {
      steve: [0, 1.3, -.9], dial: [3.05, 1.3, -.35], shelves: [-2.05, 1.9, -.95],
      cctv: [-3.0, 3.0, -.45], clock: [3.0, 2.95, -1.55], desk: [1.55, .9, 1.9],
    },
  };
}

/* ================= SCENE 3 · POLICE TERMINAL ================= */
function buildTerminal() {
  const scene = new THREE.Scene();
  const { pt } = baseLights(scene, { keyPos: [-2.2, 3.3, 3.4], keyI: 42, keyColor: 0xd8fff4 });
  shell(scene, { wallTex: concreteTex('#121a28'), ventX: 3.05 });
  const g = new THREE.Group(); scene.add(g);
  const updaters = [];
  labelPlane(g, signTex('NCPD // SECTOR 07', { fg: VIOLET_CSS, h: 160 }), 2.2, .35, .55, 3.16, -1.66, { glow: true });
  neon(g, VIOLET, 5.2, .035, .035, 0, 3.44, -1.45, { ei: 2.4 });
  pt(VIOLET, 12, .4, 3.0, -.5);

  // --- holographic main screen ---
  const scr = new THREE.Group(); scr.position.set(-.25, 2.02, -1.18); scr.rotation.x = -.05; g.add(scr);
  B(scr, MAT.blackMetal, 2.78, 1.66, .09, 0, 0, -.05);
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex(), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0, roughness: .35,
  });
  screenMat.emissiveMap = screenMat.map; screenMat.emissiveIntensity = .92;
  PL(scr, screenMat, 2.6, 1.5, 0, 0, .005);
  neon(scr, MINT, 2.82, .03, .03, 0, .86, 0, { ei: 2.6 });
  neon(scr, MINT, 2.82, .03, .03, 0, -.86, 0, { ei: 2.6 });
  neon(scr, VIOLET, .03, 1.72, .03, -1.42, 0, 0, { ei: 2.2 });
  neon(scr, VIOLET, .03, 1.72, .03, 1.42, 0, 0, { ei: 2.2 });
  const scan = PL(scr, new THREE.MeshBasicMaterial({ map: _glow, color: MINT, transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false }),
    2.6, .3, 0, .6, .03, { recv: false });
  scan.renderOrder = 6;
  updaters.push(t => { scan.position.y = .68 - ((t * .32) % 1) * 1.36; });
  CY(scr, MAT.darkMetal, .06, .08, .62, 0, -1.18, -.08);                        // stand
  B(scr, MAT.darkMetal, .8, .05, .42, 0, -1.47, -.02);
  pt(MINT, 15, -.25, 2.0, -.35);                                                // screen spill
  // floating hologram side panels + Kora rings
  const holo = (x, y, z, ry, color, rows) => {
    const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = ry; g.add(p);
    PL(p, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      .92, 1.18, 0, 0, 0, { recv: false });
    for (let i = 0; i < rows; i++)
      neon(p, color, rnd(.3, .76), .045, .012, rnd(-.12, .12), .44 - i * .17, .012, { glow: false, ei: 1.7 });
    neon(p, color, .94, .025, .012, 0, .6, .012, { glow: false, ei: 2 });
    neon(p, color, .94, .025, .012, 0, -.6, .012, { glow: false, ei: 2 });
    updaters.push(t => { p.position.y = y + Math.sin(t * 1.15 + x * 3) * .045; });
    return p;
  };
  holo(-2.05, 2.1, -.85, .42, VIOLET, 6);
  holo(1.62, 2.22, -.95, -.4, MINT, 5);
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const r = TO(g, new THREE.MeshBasicMaterial({ color: i % 2 ? VIOLET : MINT, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false }),
      .3 + i * .17, .014, 1.62, 1.32, -.8, { rx: 1.12 });
    rings.push(r);
  }
  updaters.push(t => rings.forEach((r, i) => {
    r.rotation.z = t * (.5 + i * .28); r.position.y = 1.32 + Math.sin(t * 1.5 + i) * .05;
  }));
  labelPlane(g, signTex('KORA', { fg: MINT_CSS, w: 512, h: 160 }), .62, .19, 1.62, .78, -.78, { glow: true });

  // --- corkboard: post-its, photos, red string (the clue lives here) ---
  const board = new THREE.Group(); board.position.set(-2.72, 1.98, -1.6); board.rotation.y = .1; g.add(board);
  B(board, std({ color: 0x3a2c1c, roughness: .95 }), 1.3, 1.66, .06, 0, 0, 0);
  B(board, MAT.darkMetal, 1.38, .07, .08, 0, .86, 0); B(board, MAT.darkMetal, 1.38, .07, .08, 0, -.86, 0);
  const pinAt = [];
  for (let i = 0; i < 11; i++) {
    const x = rnd(-.5, .5), y = rnd(-.68, .68), s = rnd(.2, .3);
    labelPlane(board, postitTex(false), s, s, x, y, .045, { rz: rnd(-.22, .22) });
    SP(board, std({ color: PINK, emissive: PINK, emissiveIntensity: .8 }), .018, x, y + s / 2 - .02, .06);
    if (i % 3 === 0) pinAt.push([x, y + s / 2, .07]);
  }
  const heroNote = labelPlane(board, postitTex(true), .46, .46, .16, .3, .06, { rz: -.06, glow: true });
  SP(board, std({ color: PINK, emissive: PINK, emissiveIntensity: 1.6 }), .026, .16, .52, .085);
  neon(board, 0xffe14d, .5, .02, .01, .16, .05, .05, { glow: false, ei: 1.1 });
  for (let i = 0; i < 3; i++) { // surveillance stills
    const x = -.42 + i * .42, y = -.62 + (i % 2) * .12;
    labelPlane(board, skylineTex(), .36, .26, x, y, .045, { rz: rnd(-.12, .12) });
    pinAt.push([x, y + .14, .07]);
  }
  for (let i = 0; i + 1 < pinAt.length; i++) // red string web
    tube(board, [pinAt[i], [(pinAt[i][0] + pinAt[i + 1][0]) / 2, (pinAt[i][1] + pinAt[i + 1][1]) / 2 - .07, .09], pinAt[i + 1]],
      .006, std({ color: PINK, emissive: PINK, emissiveIntensity: .55, roughness: .6 }));
  pt(0xffe14d, 5, -2.6, 2.2, -.8);

  // --- server rack (right): blinking LED grid, cables ---
  const rack = new THREE.Group(); rack.position.set(2.78, 0, -1.18); rack.rotation.y = -.14; g.add(rack);
  B(rack, std({ map: metalTex('#141e2e'), roughness: .45, metalness: .75 }), 1.0, 2.72, .62, 0, 1.36, 0);
  const leds = [];
  for (let r = 0; r < 7; r++) {
    const y = .34 + r * .36;
    B(rack, MAT.blackMetal, .88, .3, .04, 0, y, .32);
    for (let i = 0; i < 9; i++) {
      const led = neon(rack, pick([MINT, MINT, VIOLET, PINK, 0xffd166]), .035, .035, .015,
        -.36 + i * .09, y + .06, .345, { glow: false, ei: 2 });
      leds.push({ m: led.material, ph: rnd(9), sp: rnd(1.5, 6) });
    }
    neon(rack, MINT, rnd(.25, .6), .02, .012, -.1, y - .07, .345, { glow: false, ei: 1.1 });
  }
  updaters.push(t => leds.forEach(l => { l.m.emissiveIntensity = Math.sin(t * l.sp + l.ph) > .15 ? 2.6 : .18; }));
  tube(g, [[2.5, 2.6, -1.3], [1.6, 2.95, -1.5], [.4, 2.8, -1.55], [-.2, 2.5, -1.35]], .026, MAT.blackMetal);
  tube(g, [[2.7, .25, -1.0], [1.8, .06, -.5], [.9, .05, .3]], .03, MAT.blackMetal);
  pt(VIOLET, 8, 2.7, 1.8, -.4);

  // --- desk foreground: keyboard, mouse, mug, USB, papers, lamp, chair ---
  const desk = new THREE.Group(); desk.position.set(-.15, 0, .95); g.add(desk);
  B(desk, std({ map: metalTex('#16202f'), roughness: .32, metalness: .72 }), 4.3, .1, 1.5, 0, .88, 0);
  B(desk, MAT.blackMetal, 4.0, .84, 1.25, 0, .42, -.05);
  neon(desk, MINT, 4.3, .025, .025, 0, .84, .76, { ei: 2 });                    // desk edge glow
  const kb = new THREE.Group(); kb.position.set(-.45, .955, .28); kb.rotation.set(-.1, .05, 0); desk.add(kb);
  B(kb, MAT.blackMetal, 1.5, .045, .52, 0, 0, 0);
  const keyMat = std({ color: 0x1c2839, roughness: .5, metalness: .3 });
  const keyGlow = [MINT, VIOLET, PINK];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) {
    const glowKey = rnd() < .13;
    B(kb, glowKey ? std({ color: 0x0a0f14, emissive: pick(keyGlow), emissiveIntensity: 1.5 }) : keyMat,
      .088, .032, .082, -.66 + c * .102, .04, -.19 + r * .098, { cast: false });
  }
  B(kb, keyMat, .52, .032, .082, -.05, .04, .21, { cast: false });              // spacebar
  const mouse = SP(desk, MAT.blackMetal, .085, .62, .95, .32, { s: [1, .55, 1.45] });
  neon(desk, MINT, .018, .012, .14, .62, .995, .3, { glow: false, ei: 2 });
  CY(desk, MAT.plastic(0x7a1038), .065, .055, .13, -1.5, 1.0, .1);              // mug
  TO(desk, MAT.plastic(0x7a1038), .045, .013, -1.43, 1.0, .1, { arc: Math.PI, rz: -Math.PI / 2 });
  const usb = B(desk, MAT.blackMetal, .07, .025, .2, .28, .95, .02, { ry: .6 }); // Kora USB toolkit
  neon(desk, MINT, .05, .014, .06, .28, .965, .02, { ry: .6, glow: false, ei: 2.4 });
  B(desk, MAT.blackMetal, .3, .035, .62, 1.35, .95, .05, { ry: -.28 });         // phone
  neon(desk, VIOLET, .26, .012, .56, 1.35, .972, .05, { ry: -.28, glow: false, ei: 1.3 });
  for (let i = 0; i < 5; i++) PL(desk, MAT.paper, .42, .58, -1.75 + rnd(.5), .938 + i * .0016, .42 + rnd(.2),
    { rx: -Math.PI / 2, rz: rnd(-.5, .5) });
  labelPlane(desk, labelTex(['SHIFT ROSTER', 'change 20:27'], { w: 512, h: 320 }), .46, .29, 1.0, .94, .5, { rx: -Math.PI / 2, rz: .3 });
  // desk lamp (mint spot source visual)
  const lamp = new THREE.Group(); lamp.position.set(-1.95, .93, -.35); desk.add(lamp);
  CY(lamp, MAT.darkMetal, .16, .19, .04, 0, .02, 0);
  tube(lamp, [[0, .04, 0], [.1, .55, -.05], [.48, .78, .05]], .028, MAT.darkMetal);
  CY(lamp, std({ color: 0x0e5a4e, roughness: .4, metalness: .6, emissive: MINT, emissiveIntensity: .35 }),
    .07, .17, .24, .56, .74, .07, { rz: .85, seg: 20 });
  neon(lamp, MINT, .2, .02, .2, .66, .66, .07, { rz: .85, ei: 3 });
  pt(MINT, 9, -1.3, 1.75, .9);
  // chair back, foreground right silhouette
  const chair = new THREE.Group(); chair.position.set(1.85, 0, 2.15); chair.rotation.y = -.5; g.add(chair);
  B(chair, std({ color: 0x101827, roughness: .85 }), .78, 1.05, .14, 0, 1.12, 0, { rx: -.09 });
  neon(chair, VIOLET, .8, .03, .03, 0, 1.66, -.02, { ei: 1.8 });
  CY(chair, MAT.darkMetal, .045, .045, .62, 0, .32, 0);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2;
    B(chair, MAT.darkMetal, .42, .04, .07, Math.cos(a) * .22, .05, Math.sin(a) * .22, { ry: -a }); }
  // blinds with pink neon bleeding through (far left)
  const blinds = new THREE.Group(); blinds.position.set(-3.3, 2.15, -.7); blinds.rotation.y = .85; g.add(blinds);
  labelPlane(blinds, skylineTex(), 1.25, 1.9, 0, 0, -.05, { glow: true });
  for (let i = 0; i < 13; i++) B(blinds, std({ color: 0x1a2434, roughness: .6, metalness: .5 }),
    1.28, .085, .02, 0, .88 - i * .147, .02, { rx: .55 });
  pt(PINK, 10, -2.9, 2.2, -.2);
  puddle(g, -.6, 2.0, 3.4, 1.6); puddle(g, 2.3, 1.5, 1.8, 1.1, 0x170f30);
  reflectStreak(g, MINT, -.3, 1.9, 2.4, 1.6, .26);
  reflectStreak(g, PINK, -2.7, 1.6, 2.1, .7, .24);
  reflectStreak(g, VIOLET, 2.5, 1.7, 2.2, .8, .22);
  const motes = dust(g, 220, MINT, [6.6, 3.1, 3.2], .017, .4);
  updaters.push(t => { motes.position.y = Math.sin(t * .22) * .05; });

  return {
    scene, updaters,
    cam: { pos: [0, 1.86, 5.3], look: [-.1, 1.62, -1] },
    zooms: {
      wide:     { pos: [0, 1.86, 5.3], look: [-.1, 1.62, -1] },
      screen:   { pos: [-.25, 2.0, .85], look: [-.25, 2.02, -1.18] },
      postit:   { pos: [-2.35, 2.2, .35], look: [-2.56, 2.28, -1.55] },
      keyboard: { pos: [-.55, 1.72, 2.35], look: [-.6, .95, 1.15] },
    },
    hotspots: {
      screen: [-.25, 2.02, -1.05], postit: [-2.56, 2.28, -1.5], keyboard: [-.6, 1.0, 1.25],
      rack: [2.78, 1.7, -.8], kora: [1.62, 1.32, -.75], board: [-2.72, 1.98, -1.5],
    },
  };
}

/* ================= SCENE 4 · MAIN DOOR + KEYPAD ================= */
function buildDoor() {
  const scene = new THREE.Scene();
  const { pt } = baseLights(scene, { keyPos: [1.8, 3.4, 3.4], keyI: 52 });
  shell(scene, { wallTex: concreteTex('#141b28'), ventX: -3.0 });
  const g = new THREE.Group(); scene.add(g);
  const updaters = [];

  // --- the door itself: riveted slab, porthole, wheel dial, lever ---
  const door = new THREE.Group(); door.position.set(-.55, 0, -1.32); g.add(door);
  B(door, MAT.blackMetal, 2.5, 3.5, .22, 0, 1.75, -.08);                        // frame shadow box
  const slab = B(door, std({ map: metalTex('#22334c'), roughness: .38, metalness: .85, bumpMap: metalTex('#22334c'), bumpScale: .5 }),
    2.24, 3.3, .17, 0, 1.68, 0);
  for (const y of [.55, 1.68, 2.82]) B(door, MAT.darkMetal, 2.24, .13, .05, 0, y, .1);   // cross braces
  for (const x of [-1.02, 1.02]) B(door, MAT.darkMetal, .13, 3.3, .05, x, 1.68, .1);
  for (let i = 0; i < 22; i++) { // rivets around the rim
    const t = i / 22, per = t * 2 * (2.24 + 3.3);
    let x, y;
    if (per < 2.24) { x = -1.12 + per; y = .12; }
    else if (per < 2.24 + 3.3) { x = 1.12; y = .12 + per - 2.24; }
    else if (per < 4.48 + 3.3) { x = 1.12 - (per - 5.54); y = 3.24; }
    else { x = -1.12; y = 3.24 - (per - 7.78); }
    CY(door, MAT.steel, .032, .032, .035, x * .94, y, .1, { rx: Math.PI / 2 });
  }
  // porthole with rainy neon beyond
  const port = new THREE.Group(); port.position.set(0, 2.52, .1); door.add(port);
  TO(port, MAT.darkMetal, .34, .055, 0, 0, 0);
  labelPlane(port, skylineTex(), .64, .64, 0, 0, -.03, { glow: true });
  for (let i = -1; i <= 1; i++) CY(port, MAT.blackMetal, .02, .02, .66, i * .2, 0, .03);
  const portRain = rainLines(port, 60, { x: 0, y: 0, z: .05, w: .6, h: .6 }, 0x9fe8ff, .5);
  updaters.push(t => { portRain.position.y = -((t * .8) % .3); });
  labelPlane(door, signTex('DETENTION BLOCK C', { fg: MINT_CSS, h: 150 }), 1.7, .3, 0, 3.08, .1, { glow: true });
  labelPlane(door, labelTex(['AUTHORIZED ONLY', 'all exits logged'], { barText: 'NCPD // SECURITY', bar: '#3a0a22', barFg: PINK_CSS }),
    .78, .39, -.58, 2.02, .1, { rz: -.02 });
  // hinges + bolts (left), lever handle (right)
  for (const y of [.6, 1.68, 2.76]) {
    B(door, MAT.darkMetal, .3, .34, .12, -1.24, y, .02);
    CY(door, MAT.steel, .055, .055, .4, -1.24, y, .06);
    CY(door, MAT.chrome, .04, .04, .3, -1.0, y, .1, { rz: Math.PI / 2 });       // bolt into frame
  }
  const lever = new THREE.Group(); lever.position.set(.82, 1.28, .14); door.add(lever);
  CY(lever, MAT.darkMetal, .11, .11, .07, 0, 0, 0, { rx: Math.PI / 2 });
  B(lever, MAT.chrome, .52, .07, .07, -.22, -.02, .07, { rz: -.1 });
  SP(lever, MAT.chrome, .055, -.48, -.045, .07);
  neon(lever, PINK, .05, .05, .02, 0, .14, .03, { glow: false, ei: 2.2 });
  chain(door, .95, 1.62, .16, 1.32, 1.95, .1, .12, 8);                          // security chain

  // --- big rotary dial / safe wheel (centre of the slab) ---
  const dial = new THREE.Group(); dial.position.set(-.18, 1.32, .14); door.add(dial);
  CY(dial, MAT.darkMetal, .56, .56, .07, 0, 0, -.02, { rx: Math.PI / 2, seg: 40 });
  labelPlane(dial, dialFaceTex(), 1.06, 1.06, 0, 0, .02, { transparent: true, glow: true });
  const wheel = new THREE.Group(); wheel.position.z = .1; dial.add(wheel);
  TO(wheel, MAT.steel, .4, .038, 0, 0, 0);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    CY(wheel, MAT.steel, .026, .026, .78, 0, 0, 0, { rz: a + Math.PI / 2 });
    SP(wheel, MAT.darkMetal, .055, Math.cos(a) * .46, Math.sin(a) * .46, 0);   // grip knobs
  }
  CY(wheel, MAT.darkMetal, .13, .13, .14, 0, 0, .02, { rx: Math.PI / 2 });
  neon(wheel, MINT, .07, .07, .03, 0, 0, .1, { glow: false, ei: 2.4 });
  const dialPtr = B(dial, std({ color: PINK, emissive: PINK, emissiveIntensity: 2 }), .035, .14, .03, 0, .6, .04);
  updaters.push(t => { wheel.rotation.z = Math.sin(t * .22) * .16 - .3; });     // slow idle creep

  // --- keypad panel (right of door): display, 3×4 glowing keys, reader ---
  const pad = new THREE.Group(); pad.position.set(1.62, 1.66, -1.18); pad.rotation.y = -.16; g.add(pad);
  B(pad, std({ map: metalTex('#1a2639'), roughness: .42, metalness: .8 }), .78, 1.5, .14, 0, 0, 0);
  neon(pad, VIOLET, .8, .03, .03, 0, .76, .05, { ei: 2.4 });
  neon(pad, VIOLET, .8, .03, .03, 0, -.76, .05, { ei: 2.4 });
  const dispTex = canvasTex(512, 192, (gg, w, h) => {
    gg.fillStyle = '#02120b'; gg.fillRect(0, 0, w, h);
    gg.fillStyle = PINK_CSS; gg.font = '900 44px ui-monospace,Menlo,Consolas,monospace'; gg.textAlign = 'center';
    gg.shadowColor = PINK_CSS; gg.shadowBlur = 18; gg.fillText('LOCKED', w / 2, 66);
    gg.fillStyle = MINT_CSS; gg.shadowColor = MINT_CSS; gg.font = '900 72px ui-monospace,Menlo,Consolas,monospace';
    gg.fillText('_ _ _ _', w / 2, 152);
  });
  labelPlane(pad, dispTex, .6, .225, 0, .52, .085, { glow: true });
  const keyTex = k => canvasTex(128, 128, (gg, w, h) => {
    gg.fillStyle = '#0d1626'; gg.fillRect(0, 0, w, h);
    gg.strokeStyle = VIOLET_CSS; gg.lineWidth = 5; gg.strokeRect(6, 6, w - 12, h - 12);
    gg.fillStyle = '#e8f6f3'; gg.font = '900 62px ui-monospace,Menlo,Consolas,monospace';
    gg.textAlign = 'center'; gg.textBaseline = 'middle';
    gg.shadowColor = MINT_CSS; gg.shadowBlur = 14; gg.fillText(k, w / 2, h / 2 + 2);
  });
  const padKeys = [];
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].forEach((k, i) => {
    const x = -.21 + (i % 3) * .21, y = .2 - Math.floor(i / 3) * .21;
    const key = B(pad, std({ color: 0x141e2e, roughness: .45, metalness: .5, emissive: VIOLET, emissiveIntensity: .22 }),
      .17, .17, .05, x, y, .085);
    labelPlane(pad, keyTex(k), .155, .155, x, y, .112, { glow: true });
    padKeys.push(key);
  });
  updaters.push(t => { // idle key shimmer sweeping the pad
    padKeys.forEach((k, i) => { k.material.emissiveIntensity = .18 + Math.max(0, Math.sin(t * 2.4 - i * .55)) * .55; });
  });
  const ledR = neon(pad, PINK, .055, .055, .025, -.26, -.68, .085, { glow: false, ei: 3 });
  neon(pad, MINT, .055, .055, .025, .26, -.68, .085, { glow: false, ei: .35 });
  updaters.push(t => { ledR.material.emissiveIntensity = Math.sin(t * 3.1) > -.2 ? 3.2 : .4; });
  pt(VIOLET, 11, 1.62, 1.8, -.45); pt(PINK, 5, 1.4, 1.2, -.2);
  // card reader + fingerprint scanner below the pad
  B(pad, MAT.blackMetal, .5, .09, .06, 0, -.58, .07);
  neon(pad, MINT, .42, .018, .02, 0, -.58, .105, { glow: false, ei: 1.8 });
  const scanPad = new THREE.Group(); scanPad.position.set(1.62, .62, -1.2); scanPad.rotation.y = -.16; g.add(scanPad);
  B(scanPad, MAT.darkMetal, .52, .66, .1, 0, 0, 0);
  neon(scanPad, MINT, .34, .44, .02, 0, .02, .06, { ei: 1.1, glowOp: .3 });
  for (let i = 0; i < 4; i++) TO(scanPad, new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: .8 - i * .16, blending: THREE.AdditiveBlending, depthWrite: false }),
    .05 + i * .045, .008, 0, .02, .075, { arc: Math.PI * 1.5, rz: .6 });
  labelPlane(scanPad, signTex('SCAN', { fg: MINT_CSS, w: 384, h: 128 }), .4, .13, 0, -.24, .06, { glow: true });

  // --- EXIT sign, hazard threshold, extinguisher, intercom, camera ---
  const exit = labelPlane(g, signTex('EXIT →', { fg: PINK_CSS, h: 200 }), 1.35, .42, -.55, 3.32, -1.6, { glow: true });
  neon(g, PINK, 1.4, .03, .03, -.55, 3.56, -1.58, { ei: 2.6 });
  pt(PINK, 13, -.55, 3.15, -.7);
  const hz = PL(g, std({ map: hazardTex(), roughness: .6, metalness: .3 }), 2.6, .55, -.55, .015, -.62, { rx: -Math.PI / 2, recv: true });
  labelPlane(g, hazardTex(), 3.4, .3, -.55, .17, -1.66);
  const ext = new THREE.Group(); ext.position.set(-2.55, 0, -1.05); g.add(ext);
  CY(ext, std({ color: 0xb3123f, roughness: .35, metalness: .55 }), .17, .17, .78, 0, .48, 0, { seg: 22 });
  SP(ext, std({ color: 0xb3123f, roughness: .35, metalness: .55 }), .17, 0, .87, 0, { s: [1, .55, 1] });
  CY(ext, MAT.chrome, .035, .035, .16, 0, 1.0, 0);
  B(ext, MAT.darkMetal, .3, .045, .06, .08, 1.09, 0, { rz: -.18 });
  tube(ext, [[.05, 1.05, 0], [.3, .9, .08], [.34, .55, .12]], .028, MAT.blackMetal);
  labelPlane(ext, labelTex(['FIRE', 'CO₂ · 2027'], { barText: 'SAFETY', bar: '#3a0a22', barFg: PINK_CSS, w: 320, h: 256 }),
    .27, .22, 0, .52, .175);
  const inter = new THREE.Group(); inter.position.set(2.62, 1.95, -1.5); inter.rotation.y = -.3; g.add(inter);
  B(inter, MAT.darkMetal, .5, .78, .1, 0, 0, 0);
  for (let i = 0; i < 6; i++) B(inter, MAT.blackMetal, .36, .03, .03, 0, .26 - i * .07, .055);
  neon(inter, MINT, .16, .16, .025, 0, -.26, .06, { ei: 1.6 });
  labelPlane(inter, signTex('GUARD', { fg: MINT_CSS, w: 384, h: 128 }), .42, .14, 0, .48, .02, { glow: true });
  const cctv = new THREE.Group(); cctv.position.set(3.0, 3.12, -.55); cctv.rotation.set(.45, -.75, 0); g.add(cctv);
  CY(cctv, MAT.blackMetal, .09, .11, .44, 0, 0, 0, { rx: Math.PI / 2 });
  CY(cctv, std({ color: 0x0a1a2a, roughness: .1, metalness: .8 }), .07, .07, .03, 0, 0, .23, { rx: Math.PI / 2 });
  const cctvLed = neon(cctv, PINK, .035, .035, .02, -.08, .09, .17, { glow: false });
  updaters.push(t => { cctvLed.material.emissiveIntensity = Math.sin(t * 2.9) > 0 ? 3.4 : .3; cctv.rotation.y = -.75 + Math.sin(t * .28) * .32; });
  // wall pipes + valve wheel (left), notices, floor drain
  CY(g, MAT.darkMetal, .07, .07, 3.5, -3.15, 1.75, -1.45);
  CY(g, std({ color: 0x274b52, roughness: .45, metalness: .8 }), .05, .05, 3.5, -2.95, 1.75, -1.5);
  const valve = TO(g, std({ color: 0xb3123f, roughness: .45, metalness: .6 }), .19, .03, -3.05, 1.55, -1.28);
  for (let i = 0; i < 3; i++) CY(g, std({ color: 0xb3123f, roughness: .45, metalness: .6 }), .018, .018, .36, -3.05, 1.55, -1.28, { rz: i * Math.PI / 3 });
  updaters.push(t => { valve.rotation.z = Math.sin(t * .4) * .05; });
  labelPlane(g, posterTex(), .66, .93, -2.35, 2.35, -1.66, { rz: -.018 });
  labelPlane(g, postitTex(false), .3, .3, 2.45, 2.62, -1.64, { rz: .14 });
  labelPlane(g, postitTex(false), .26, .26, 2.78, 2.78, -1.64, { rz: -.1 });
  CY(g, MAT.blackMetal, .16, .16, .02, 1.15, .012, .7, { seg: 24 });
  for (let i = 0; i < 5; i++) B(g, MAT.steel, .24, .012, .03, 1.15, .026, .61 + i * .045);
  puddle(g, -.4, .85, 3.6, 1.9); puddle(g, 1.9, 1.35, 2, 1.15, 0x180f30);
  reflectStreak(g, PINK, -.55, .7, 3, 1.25, .34);
  reflectStreak(g, VIOLET, 1.62, .75, 2.6, .75, .3);
  reflectStreak(g, MINT, -.2, .5, 2, .6, .2);
  const motes = dust(g, 210, 0xc4b5fd, [6.6, 3.1, 3.2], .017, .38);
  updaters.push(t => { motes.position.y = Math.sin(t * .21) * .05; });
  // foreground door-frame edges (intimate framing, edges only)
  for (const x of [-1.78, 1.78]) B(scene, MAT.blackMetal, .3, 3.9, .3, x, 1.8, 3.15);
  B(scene, MAT.blackMetal, 3.9, .3, .3, 0, 3.72, 3.15);
  neon(scene, MINT, .035, 3.4, .035, -1.6, 1.8, 3.02, { glow: false, ei: 1.5 });
  neon(scene, VIOLET, .035, 3.4, .035, 1.6, 1.8, 3.02, { glow: false, ei: 1.5 });

  return {
    scene, updaters,
    cam: { pos: [0, 1.78, 5.45], look: [-.1, 1.62, -1.2] },
    zooms: {
      wide:   { pos: [0, 1.78, 5.45], look: [-.1, 1.62, -1.2] },
      keypad: { pos: [1.5, 1.72, .55], look: [1.62, 1.64, -1.14] },
      dial:   { pos: [-.62, 1.45, .75], look: [-.73, 1.32, -1.16] },
      handle: { pos: [.45, 1.42, .8], look: [.27, 1.28, -1.16] },
    },
    hotspots: {
      keypad: [1.62, 1.66, -1.05], dial: [-.73, 1.32, -1.05], handle: [.27, 1.28, -1.05],
      porthole: [-.55, 2.52, -1.15], exit: [-.55, 3.32, -1.5], scanner: [1.62, .62, -1.08],
    },
  };
}

/* ================= runtime: one renderer, four sets ================= */
const BUILDERS = { cell: buildCell, locker: buildLocker, terminal: buildTerminal, door: buildDoor };
const ALIASES = {
  cell: 'cell', celda: 'cell', c07: 'cell',
  locker: 'locker', evidence: 'locker', evidencelocker: 'locker', casillero: 'locker',
  terminal: 'terminal', police: 'terminal', computer: 'terminal',
  door: 'door', keypad: 'door', exit: 'door', puerta: 'door', maindoor: 'door',
};
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * initScenes3D(canvas, opts?) -> controller
 * opts: { scene='cell', alpha=false, parallax=1, pixelRatio, onSceneChange(name),
 *         onHotspot(name, sceneName), onZoom(target, sceneName) }
 * Controller:
 *   setScene(name, {instant})  'cell'|'locker'|'terminal'|'door' (+aliases) -> bool
 *   zoomTo(target, {duration}) 'wide'|'padlock'|'bricks'|'bunk'|'window'|'steve'|
 *                              'dial'|'shelves'|'screen'|'postit'|'keyboard'|'keypad'|'handle'
 *                              (auto-switches scene when the target lives elsewhere) -> bool
 *   resetView({duration})      back to the wide fixed frame of the current scene
 *   highlight(name|null)       pulsing mint reticle on a hotspot of the current scene -> bool
 *   getScene() / scenes / zoomTargets(scene?) / hotspots(scene?)
 *   resize() · pause() · resume() · dispose()
 * Mouse parallax is automatic (window pointermove, works even if the canvas is
 * pointer-events:none under HTML hotspots). Click raycasting fires onHotspot only
 * when the canvas actually receives pointer events.
 */
export function initScenes3D(canvas, opts = {}) {
  if (!canvas) throw new Error('initScenes3D: canvas required');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !!opts.alpha, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (opts.alpha) renderer.setClearColor(0x000000, 0);

  const camera = new THREE.PerspectiveCamera(42, 1, .1, 60);
  const built = {};                       // lazy-built sets, cached forever
  let currentName = null, current = null;
  let camPos = new THREE.Vector3(0, 1.75, 5.5), camLook = new THREE.Vector3(0, 1.55, -1);
  let tween = null;                       // {p0,p1,l0,l1,t0,dur}
  let mouseX = 0, mouseY = 0, parX = 0, parY = 0;
  const parallaxAmt = opts.parallax ?? 1;
  let zoomed = false, raf = 0, running = true, disposed = false;
  const clock = new THREE.Clock();

  // highlight reticle: double ring + diamond, billboarded every frame
  const reticle = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(.21, .012, 8, 48), ringMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(.15, .008, 8, 48),
    new THREE.MeshBasicMaterial({ color: PINK, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(.045),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
  for (let i = 0; i < 4; i++) { // corner ticks
    const a = i * Math.PI / 2 + Math.PI / 4;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(.09, .018, .01), ringMat);
    tick.position.set(Math.cos(a) * .27, Math.sin(a) * .27, 0); tick.rotation.z = a;
    reticle.add(tick);
  }
  reticle.add(ring1, ring2, diamond);
  reticle.visible = false; reticle.renderOrder = 20;
  let highlightName = null;

  function build(name) {
    if (!built[name]) {
      built[name] = BUILDERS[name]();
      // invisible click proxies on every hotspot
      const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
      built[name].hits = Object.entries(built[name].hotspots).map(([hn, p]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(.42, 10, 8), hitMat);
        m.position.set(...p); m.userData.hotspot = hn; built[name].scene.add(m); return m;
      });
    }
    return built[name];
  }
  function flyTo(pos, look, duration = 950) {
    tween = {
      p0: camPos.clone(), p1: new THREE.Vector3(...pos),
      l0: camLook.clone(), l1: new THREE.Vector3(...look),
      t0: performance.now(), dur: Math.max(1, duration),
    };
  }
  function setScene(name, o = {}) {
    const key = ALIASES[norm(name)];
    if (!key) return false;
    if (current && reticle.parent === current.scene) current.scene.remove(reticle);
    currentName = key; current = build(key); zoomed = false; highlightName = null; reticle.visible = false;
    current.scene.add(reticle);
    if (o.instant) {
      camPos.set(...current.cam.pos); camLook.set(...current.cam.look); tween = null;
    } else { // push-in from a touch farther out: reads as stepping into the set
      camPos.set(current.cam.pos[0], current.cam.pos[1] + .14, current.cam.pos[2] + 1.15);
      camLook.set(...current.cam.look);
      flyTo(current.cam.pos, current.cam.look, o.duration ?? 850);
    }
    if (opts.onSceneChange) opts.onSceneChange(key);
    return true;
  }
  function zoomTo(target, o = {}) {
    const t = norm(target);
    if (!t || t === 'wide' || t === 'reset' || t === 'back') return resetView(o);
    // resolve in current scene first, else find the scene that owns the target
    let owner = current && current.zooms[t] ? currentName : null;
    if (!owner) for (const n of SCENE_NAMES) if (ZOOM_TARGETS[n].includes(t)) { owner = n; break; }
    if (!owner) return false;
    if (owner !== currentName) setScene(owner, { instant: true });
    const z = current.zooms[t];
    if (!z) return false;
    zoomed = true;
    flyTo(z.pos, z.look, o.duration ?? 1000);
    if (opts.onZoom) opts.onZoom(t, currentName);
    return true;
  }
  function resetView(o = {}) {
    if (!current) return false;
    zoomed = false;
    flyTo(current.cam.pos, current.cam.look, o.duration ?? 900);
    if (opts.onZoom) opts.onZoom('wide', currentName);
    return true;
  }
  function highlight(name) {
    if (!name) { highlightName = null; reticle.visible = false; return true; }
    const p = current && (current.hotspots[norm(name)] || (current.zooms[norm(name)] || {}).look);
    if (!p) return false;
    highlightName = norm(name);
    reticle.position.set(...p);
    reticle.visible = true;
    return true;
  }

  function resize() {
    const w = canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth) || 1280;
    const h = canvas.clientHeight || (canvas.parentElement && canvas.parentElement.clientHeight) || 720;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.pixelRatio || 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < .75 ? 64 : camera.aspect < 1.1 ? 54 : 42; // keep the set filling portrait frames
    camera.updateProjectionMatrix();
  }
  const onPointer = e => {
    mouseX = (e.clientX / window.innerWidth - .5) * 2;
    mouseY = (e.clientY / window.innerHeight - .5) * 2;
  };
  const raycaster = new THREE.Raycaster();
  const onClick = e => {
    if (!opts.onHotspot || !current) return;
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(current.hits, false)[0];
    if (hit) opts.onHotspot(hit.object.userData.hotspot, currentName);
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('resize', resize);
  canvas.addEventListener('pointerdown', onClick);
  let ro = null;
  if (window.ResizeObserver && canvas.parentElement) { ro = new ResizeObserver(resize); ro.observe(canvas.parentElement); }

  function frame() {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    if (!running || !current) return;
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    if (tween) {
      const k = clamp((performance.now() - tween.t0) / tween.dur, 0, 1), e = easeIO(k);
      camPos.lerpVectors(tween.p0, tween.p1, e);
      camLook.lerpVectors(tween.l0, tween.l1, e);
      if (k >= 1) tween = null;
    }
    parX += (mouseX - parX) * .045; parY += (mouseY - parY) * .045;
    const amp = parallaxAmt * (zoomed ? .05 : .17);
    camera.position.set(camPos.x + parX * amp, camPos.y - parY * amp * .62, camPos.z);
    camera.lookAt(camLook.x + parX * amp * .45, camLook.y - parY * amp * .3, camLook.z);
    for (const u of current.updaters) u(t, dt);
    if (reticle.visible) {
      const s = 1 + Math.sin(t * 4.4) * .13;
      reticle.scale.setScalar(s);
      ring1.rotation.z = t * 1.4; ring2.rotation.z = -t * 2.1;
      diamond.rotation.y = t * 3;
      reticle.lookAt(camera.position);
    }
    renderer.render(current.scene, camera);
  }

  resize();
  setScene(opts.scene || 'cell', { instant: true });
  frame();

  return {
    setScene, zoomTo, resetView, highlight, resize,
    getScene: () => currentName,
    getSceneObject: () => current && current.scene,
    getHighlight: () => highlightName,
    scenes: SCENE_NAMES.slice(),
    zoomTargets: name => (ZOOM_TARGETS[ALIASES[norm(name)] || currentName] || []).slice(),
    hotspots: name => Object.keys(build(ALIASES[norm(name)] || currentName).hotspots),
    pause() { running = false; },
    resume() { running = true; clock.getDelta(); },
    dispose() {
      disposed = true; cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onClick);
      if (ro) ro.disconnect();
      renderer.dispose();
    },
    renderer, camera,
  };
}
export default initScenes3D;
