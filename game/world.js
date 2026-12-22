// CELL 2027 — explorable connected world (Three.js r160, vendored locally).
// One walkable place, not four sets: cell -> neon corridor -> evidence locker
// (west) / security terminal (east) -> exit vestibule with keypad door.
// Fully offline: every texture is painted on a <canvas> at runtime; the bars,
// cot, locker, padlock and keypad are procedural replicas of the assets3d GLB
// props (same dimensions / palette), so no GLTFLoader or network is needed.
//
//   import * as THREE from './vendor/three.min.js';
//   import { buildWorld, SPAWN } from './world.js';
//   const world = buildWorld(THREE, scene);
//   world.setDoorOpen('cell', true);      // 'cell' | 'exit' (aliases below)
//   world.update(clock.getElapsedTime()); // seconds, every frame
//
// Coordinates: metres, Y up, north = -Z. Player spawns in the cell facing the
// bars (-Z) and progresses north. Colliders are axis-aligned boxes
// { id, min:{x,y,z}, max:{x,y,z} }; door colliders are mutated in place when a
// door opens (parked below the floor), so a controller holding the array
// reference always sees the current state. Interactives are
// { id, position:{x,y,z}, radius, label } in world space.

export const SPAWN = { position: { x: 0, y: 1.62, z: 6.9 }, yaw: 0 }; // rotation.y = 0 faces -Z (the bars)
export const LAYOUT = {
  cell:     { min: { x: -2.6, z: 3.0 },  max: { x: 2.6, z: 8.0 } },
  corridor: { min: { x: -1.2, z: -3.0 }, max: { x: 1.2, z: 3.0 } },
  locker:   { min: { x: -5.8, z: -3.0 }, max: { x: -1.2, z: 0.5 } },
  terminal: { min: { x: 1.2, z: -3.0 },  max: { x: 5.2, z: 0.5 } },
  exit:     { min: { x: -1.7, z: -6.5 }, max: { x: 1.7, z: -3.0 } },
};

const INK = 0x05070a, MINT = 0x2ee6c8, VIOLET = 0x8b5cf6, PINK = 0xff2e88;
const MINT_CSS = '#2EE6C8', VIOLET_CSS = '#8B5CF6', PINK_CSS = '#FF2E88';
const WALL_H = 3.3;

// deterministic rng so every load composes identically
let _s = 2027;
const rnd = (a = 1, b) => { _s = (_s * 16807) % 2147483647; const r = (_s - 1) / 2147483646; return b === undefined ? r * a : a + r * (b - a); };
const pick = arr => arr[Math.floor(rnd(arr.length)) % arr.length];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function buildWorld(THREE, scene) {
  _s = 2027;
  const group = new THREE.Group();
  group.name = 'cell2027-world';
  scene.add(group);
  scene.background = new THREE.Color(INK);
  scene.fog = new THREE.FogExp2(INK, 0.026);

  const colliders = [];
  const interactives = [];
  const animated = { flicker: [], leds: [], streaks: [] };
  let holo = null, holoRings = [], scanBar = null, rain = null, rainPos = null;
  let windowStreaks = null, exitLight = null, padlockLed = null;

  /* ---------------- procedural canvas textures ---------------- */
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }
  function speckle(g, w, h, n, cols, aMax = 0.16, sMax = 3) {
    for (let i = 0; i < n; i++) {
      g.globalAlpha = rnd(aMax); g.fillStyle = pick(cols);
      g.fillRect(rnd(w), rnd(h), rnd(1, sMax), rnd(1, sMax));
    }
    g.globalAlpha = 1;
  }
  function grime(g, w, h, n, aMax = 0.2) { // vertical rain / damp runs
    for (let i = 0; i < n; i++) {
      const x = rnd(w), y = rnd(h * 0.5), len = rnd(40, h * 0.6);
      const gr = g.createLinearGradient(0, y, 0, y + len);
      gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = rnd(0.05, aMax); g.fillStyle = gr;
      g.fillRect(x, y, rnd(1, 5), len);
    }
    g.globalAlpha = 1;
  }

  const brickDraw = (g, w, h) => {
    g.fillStyle = '#0d1118'; g.fillRect(0, 0, w, h);
    const bh = 42, bw = 128;
    for (let row = 0; row * bh < h; row++) {
      const off = (row % 2) * bw / 2;
      for (let x = -bw; x < w + bw; x += bw) {
        g.fillStyle = pick(['#2a2f3a', '#232936', '#2e2a33', '#1f2733', '#33262e', '#26303c', '#2b3038']);
        g.fillRect(x + off + 3, row * bh + 3, bw - 6, bh - 6);
        g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x + off + 3, row * bh + 3, bw - 6, 3);
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + off + 3, row * bh + bh - 7, bw - 6, 4);
      }
    }
    speckle(g, w, h, 2600, ['#000', '#3d4656', '#151a22', '#4a3a42'], 0.2);
    grime(g, w, h, 46, 0.26);
    const damp = g.createLinearGradient(0, h * 0.62, 0, h);
    damp.addColorStop(0, 'rgba(0,0,0,0)'); damp.addColorStop(1, 'rgba(2,10,10,0.55)');
    g.fillStyle = damp; g.fillRect(0, h * 0.62, w, h * 0.38);
  };
  const brickTex = canvasTex(1024, 512, brickDraw, [2, 1]);
  const brickBump = canvasTex(512, 256, (g, w, h) => { // mortar grooves only
    g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, w, h);
    const bh = 21, bw = 64;
    g.fillStyle = '#222';
    for (let row = 0; row * bh < h; row++) {
      g.fillRect(0, row * bh, w, 3);
      const off = (row % 2) * bw / 2;
      for (let x = -bw; x < w + bw; x += bw) g.fillRect(x + off, row * bh, 3, bh);
    }
    speckle(g, w, h, 1500, ['#555', '#aaa', '#333'], 0.3);
  }, [2, 1]);

  const concreteTex = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#1a2029'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { // panel tonal patches
      g.globalAlpha = rnd(0.04, 0.12);
      g.fillStyle = pick(['#232b38', '#141a23', '#1f2733', '#26222e']);
      g.fillRect(rnd(w), rnd(h), rnd(60, 320), rnd(40, 200));
    }
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 3;
    for (let x = 0; x <= w; x += 256) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.fillStyle = 'rgba(190,220,225,0.28)'; // rivets
    for (let x = 18; x < w; x += 256) for (let y = 18; y < h; y += h / 2 - 18) {
      g.beginPath(); g.arc(x, y, 3, 0, 7); g.arc(x + 220, y, 3, 0, 7); g.fill();
    }
    speckle(g, w, h, 3200, ['#000', '#39434f', '#10151d'], 0.18);
    grime(g, w, h, 60, 0.3);
  }, [3, 1]);

  const floorTex = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#11161f'; g.fillRect(0, 0, w, h);
    const t = 128;
    for (let y = 0; y < h; y += t) for (let x = 0; x < w; x += t) {
      g.fillStyle = pick(['#161c26', '#131922', '#18202c', '#12161f', '#171b28']);
      g.fillRect(x + 2, y + 2, t - 4, t - 4);
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x + 2, y + 2, t - 4, 3);
    }
    speckle(g, w, h, 5200, ['#000', '#2c3644', '#0a0e14', '#23303a'], 0.22, 4);
    for (let i = 0; i < 26; i++) { // wet blotches
      const x = rnd(w), y = rnd(h), r = rnd(40, 170);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(4,12,16,0.5)'); gr.addColorStop(1, 'rgba(4,12,16,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(46,230,200,0.05)'; g.lineWidth = 10; // faint worn guide line
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  }, [6, 8]);

  const metalTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#232a35'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { // brushed streaks
      g.globalAlpha = rnd(0.03, 0.1);
      g.fillStyle = pick(['#39434f', '#171d27', '#2c3542']);
      g.fillRect(0, rnd(h), w, rnd(1, 2));
    }
    g.globalAlpha = 1;
    speckle(g, w, h, 900, ['#000', '#454f5e', '#3a2c30'], 0.16);
    grime(g, w, h, 22, 0.22);
  }, [1, 1]);

  const signTex = (title, sub, color) => canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = '#070b11'; g.fillRect(0, 0, w, h);
    g.strokeStyle = color; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = color; g.fillRect(10, 10, 90, 8);
    g.textAlign = 'center';
    g.shadowColor = color; g.shadowBlur = 22;
    g.fillStyle = '#E8F6F3';
    g.font = '900 74px Arial, sans-serif';
    g.fillText(title, w / 2, sub ? 96 : 122);
    if (sub) { g.shadowBlur = 10; g.fillStyle = color; g.font = '700 34px monospace'; g.fillText(sub, w / 2, 152); }
    speckle(g, w, h, 260, ['#000'], 0.25);
  });

  const screenTex = canvasTex(1024, 640, (g, w, h) => {
    g.fillStyle = '#03120f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(46,230,200,0.16)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 42) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 42) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = MINT_CSS; g.font = '900 52px monospace'; g.textAlign = 'left';
    g.shadowColor = MINT_CSS; g.shadowBlur = 16;
    g.fillText('NEO-DETENTION OS', 44, 78);
    g.shadowBlur = 0; g.font = '28px monospace'; g.fillStyle = '#9fe8da';
    const lines = ['BLOCK C ......... ONLINE', 'CELL 07 ......... OCCUPIED', 'EVIDENCE ........ SEALED',
      'EXIT GATE ....... LOCKED', 'CAM 04 .......... REC ●', '', '> awaiting operator key_'];
    lines.forEach((l, i) => g.fillText(l, 48, 150 + i * 46));
    g.strokeStyle = VIOLET_CSS; g.lineWidth = 4; g.strokeRect(w - 330, 120, 270, 270);
    g.strokeStyle = MINT_CSS; g.beginPath(); g.arc(w - 195, 255, 88, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(w - 195, 255, 88, 34, 0, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(w - 195, 255, 34, 88, 0, 0, 7); g.stroke();
    g.fillStyle = PINK_CSS; g.font = '900 34px monospace';
    g.fillText('!! LOCKDOWN', w - 322, 452);
    for (let y = 0; y < h; y += 5) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, y, w, 2); }
  });

  const cityTex = canvasTex(1024, 640, (g, w, h) => { // rainy neon skyline outside the cell window
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0a1626'); sky.addColorStop(0.55, '#12283c'); sky.addColorStop(1, '#1b1030');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const glow = (x, y, r, col) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    };
    glow(w * 0.78, h * 0.3, 300, 'rgba(255,46,136,0.34)');
    glow(w * 0.2, h * 0.42, 280, 'rgba(46,230,200,0.30)');
    glow(w * 0.52, h * 0.2, 220, 'rgba(139,92,246,0.30)');
    for (let i = 0; i < 26; i++) { // towers
      const bw = rnd(46, 130), bh = rnd(h * 0.3, h * 0.92), x = rnd(-30, w);
      g.fillStyle = pick(['#060b13', '#0a111c', '#0d0f1c']);
      g.fillRect(x, h - bh, bw, bh);
      for (let wy = h - bh + 14; wy < h - 16; wy += 22)
        for (let wx = x + 8; wx < x + bw - 10; wx += 18)
          if (rnd() > 0.55) {
            g.globalAlpha = rnd(0.25, 0.95);
            g.fillStyle = pick(['#bff5ea', MINT_CSS, '#ffd9ec', VIOLET_CSS, '#ffe9b0']);
            g.fillRect(wx, wy, 7, 10);
          }
      g.globalAlpha = 1;
    }
    g.fillStyle = 'rgba(3,6,10,0.88)'; g.fillRect(0, h - 46, w, 46); // street
    for (let i = 0; i < 60; i++) { // wet street reflections
      g.globalAlpha = rnd(0.15, 0.6);
      g.fillStyle = pick([MINT_CSS, PINK_CSS, VIOLET_CSS]);
      g.fillRect(rnd(w), h - rnd(42), rnd(2, 5), rnd(6, 30));
    }
    g.globalAlpha = 1;
  });

  const rainGlassTex = canvasTex(512, 512, (g, w, h) => { // droplets + runs on glass (scrolled in update)
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      g.globalAlpha = rnd(0.1, 0.55); g.fillStyle = '#cfeef2';
      g.beginPath(); g.arc(rnd(w), rnd(h), rnd(0.8, 2.6), 0, 7); g.fill();
    }
    for (let i = 0; i < 70; i++) {
      const x = rnd(w), y = rnd(h), len = rnd(30, 170);
      const gr = g.createLinearGradient(0, y, 0, y + len);
      gr.addColorStop(0, 'rgba(210,245,250,0)'); gr.addColorStop(0.85, 'rgba(210,245,250,0.55)');
      gr.addColorStop(1, 'rgba(230,255,255,0.9)');
      g.globalAlpha = rnd(0.35, 0.9); g.fillStyle = gr;
      g.fillRect(x, y, rnd(1.4, 3), len);
      g.beginPath(); g.arc(x + 1, y + len, rnd(2, 3.6), 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }, [1, 1]);

  const labelTex = (title, sub, color) => canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#c9c2b2'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 700, ['#8f8875', '#e4ddca', '#6e6857'], 0.3);
    g.fillStyle = color; g.fillRect(0, 0, w, 58);
    g.fillStyle = '#0b0e13'; g.font = '900 38px monospace'; g.textAlign = 'center';
    g.fillText(title, w / 2, 42);
    g.fillStyle = '#22262e'; g.font = '700 34px monospace';
    g.fillText(sub, w / 2, 128);
    g.font = '24px monospace'; g.fillStyle = '#4a4f58';
    g.fillText('CHAIN OF CUSTODY · 2027', w / 2, 176);
    for (let x = 70; x < w - 70; x += rnd(5, 13)) g.fillRect(x, 200, rnd(2, 6), 36); // barcode
  });

  const posterTex = canvasTex(512, 720, (g, w, h) => {
    g.fillStyle = '#10141d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = VIOLET_CSS; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32);
    g.textAlign = 'center'; g.fillStyle = '#E8F6F3';
    g.font = '900 72px Arial, sans-serif';
    g.fillText('STAY', w / 2, 150); g.fillText('QUIET.', w / 2, 232);
    g.fillStyle = MINT_CSS; g.font = '900 44px monospace';
    g.fillText('STAY COUNTED.', w / 2, 330);
    g.strokeStyle = PINK_CSS; g.lineWidth = 10;
    g.beginPath(); g.arc(w / 2, 490, 92, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(w / 2 - 66, 556); g.lineTo(w / 2 + 66, 424); g.stroke();
    g.fillStyle = '#8fa5a2'; g.font = '26px monospace';
    g.fillText('BLOCK C REGULATIONS §7', w / 2, 660);
    speckle(g, w, h, 900, ['#000', '#2a3242'], 0.3);
    grime(g, w, h, 18, 0.3);
  });

  const tallyTex = canvasTex(512, 384, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(232,246,243,0.82)'; g.lineWidth = 6; g.lineCap = 'round';
    let x = 40, y = 60;
    for (let group5 = 0; group5 < 23; group5++) {
      for (let i = 0; i < 4; i++) {
        g.beginPath(); g.moveTo(x + i * 16 + rnd(-2, 2), y); g.lineTo(x + i * 16 + rnd(-2, 2), y + 54); g.stroke();
      }
      g.beginPath(); g.moveTo(x - 8, y + 46); g.lineTo(x + 62, y + 8); g.stroke();
      x += 92; if (x > w - 90) { x = 40; y += 96; }
    }
    g.fillStyle = 'rgba(255,46,136,0.9)'; g.font = '900 40px monospace';
    g.fillText('DAY 117?', 40, h - 26);
  });

  const blanketTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#33255c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) { g.fillStyle = y % 128 ? '#3d2c6e' : '#2a1f4c'; g.fillRect(0, y, w, 32); }
    g.fillStyle = MINT_CSS; g.fillRect(0, h - 42, w, 10);
    speckle(g, w, h, 2400, ['#1d1538', '#4a3790', '#241a45'], 0.35, 2);
  }, [1, 2]);

  const hazardTex = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#14100a'; g.fillRect(0, 0, w, h);
    g.fillStyle = PINK_CSS;
    for (let x = -h; x < w + h; x += 72) {
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + 36, h); g.lineTo(x + 36 + h, 0); g.lineTo(x + h, 0); g.fill();
    }
    speckle(g, w, h, 800, ['#000'], 0.4);
  }, [3, 1]);

  const streakTex = canvasTex(128, 512, (g, w, h) => { // fake wet-floor neon reflection
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const fade = g.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,0.92)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = fade; g.fillRect(0, 0, w, h);
  });

  const keypadTex = canvasTex(256, 384, (g, w, h) => {
    g.fillStyle = '#0a0f16'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#03150f'; g.fillRect(22, 20, w - 44, 74);
    g.strokeStyle = MINT_CSS; g.lineWidth = 3; g.strokeRect(22, 20, w - 44, 74);
    g.fillStyle = MINT_CSS; g.font = '900 44px monospace'; g.textAlign = 'center';
    g.shadowColor = MINT_CSS; g.shadowBlur = 12; g.fillText('• • • •', w / 2, 72);
    g.shadowBlur = 0;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    keys.forEach((k, i) => {
      const x = 30 + (i % 3) * 68, y = 116 + Math.floor(i / 3) * 56;
      g.fillStyle = i === 4 ? '#2a1c52' : '#18202c'; g.fillRect(x, y, 56, 44);
      g.strokeStyle = i === 4 ? VIOLET_CSS : 'rgba(46,230,200,0.5)'; g.lineWidth = 2;
      g.strokeRect(x, y, 56, 44);
      g.fillStyle = '#E8F6F3'; g.font = '900 28px monospace'; g.fillText(k, x + 28, y + 33);
    });
    g.fillStyle = PINK_CSS; g.fillRect(30, h - 38, w - 60, 20);
  });

  /* ---------------- materials ---------------- */
  const std = o => new THREE.MeshStandardMaterial(o);
  const MAT = {
    brick: std({ map: brickTex, bumpMap: brickBump, bumpScale: 0.6, roughness: 0.94, metalness: 0.02 }),
    concrete: std({ map: concreteTex, roughness: 0.88, metalness: 0.08 }),
    // wet floor: low roughness + metalness reads as reflective under the neon point lights
    floor: std({ map: floorTex, roughness: 0.16, metalness: 0.62, envMapIntensity: 0.7 }),
    ceiling: std({ color: 0x0c1017, roughness: 0.95, metalness: 0.15 }),
    steel: std({ map: metalTex, roughness: 0.38, metalness: 0.85 }),
    darkSteel: std({ color: 0x1a212c, roughness: 0.45, metalness: 0.82 }),
    blackMetal: std({ color: 0x0d1118, roughness: 0.5, metalness: 0.7 }),
    chrome: std({ color: 0x9fb4c0, roughness: 0.18, metalness: 0.95 }),
    mattress: std({ color: 0x5d6a72, roughness: 0.96 }),
    pillow: std({ color: 0xb9c4c2, roughness: 0.98 }),
    blanket: std({ map: blanketTex, roughness: 0.97 }),
    crate: std({ color: 0x2c3138, roughness: 0.85, metalness: 0.2 }),
    cardboard: std({ color: 0x6b5b43, roughness: 0.95 }),
    puddle: std({ color: 0x0a1a24, roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.88 }),
    glass: std({ color: 0x9fd8dd, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.16 }),
  };
  const glowMat = (color, intensity = 2.4) => std({
    color: 0x0a0d12, emissive: color, emissiveIntensity: intensity, roughness: 0.4,
  });
  const neonMint = glowMat(MINT, 2.8), neonViolet = glowMat(VIOLET, 2.5), neonPink = glowMat(PINK, 2.6);
  const neonFlicker = glowMat(MINT, 2.8); // one faulty corridor tube
  animated.flicker.push(neonFlicker);

  /* ---------------- build helpers ---------------- */
  function addCollider(id, minX, minY, minZ, maxX, maxY, maxZ) {
    const c = { id, min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ } };
    colliders.push(c);
    return c;
  }
  function box(parent, w, h, d, x, y, z, mat, opts = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    if (opts.collider) {
      const swap = Math.abs(Math.sin(opts.ry || 0)) > 0.7;
      const hw = (swap ? d : w) / 2, hd = (swap ? w : d) / 2;
      addCollider(opts.collider, x - hw, y - h / 2, z - hd, x + hw, y + h / 2, z + hd);
    }
    return m;
  }
  function cyl(parent, r, h, x, y, z, mat, opts = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, opts.seg || 14), mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.rz) m.rotation.z = opts.rz;
    if (opts.ry) m.rotation.y = opts.ry;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function plane(parent, w, h, x, y, z, mat, opts = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.rz) m.rotation.z = opts.rz;
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    return m;
  }
  const basic = (tex, extra = {}) => new THREE.MeshBasicMaterial({ map: tex, ...extra });
  function sign(parent, tex, w, x, y, z, ry = 0) {
    const h = w * 192 / 1024;
    box(parent, w + 0.06, h + 0.06, 0.05, x, y, z, MAT.blackMetal, { ry, cast: false });
    const off = 0.032;
    plane(parent, w, h, x + Math.sin(ry) * off, y, z + Math.cos(ry) * off, basic(tex), { ry, receive: false });
  }
  // wall segment: axis-aligned box from (x1,z1) to (x2,z2), thickness t, y in [y0,y1]
  function wall(x1, z1, x2, z2, mat = MAT.concrete, y0 = 0, y1 = WALL_H, t = 0.24, id = 'wall') {
    const w = Math.abs(x2 - x1) || t, d = Math.abs(z2 - z1) || t;
    const x = (x1 + x2) / 2, z = (z1 + z2) / 2, h = y1 - y0;
    box(group, w, h, d, x, y0 + h / 2, z, mat, { cast: false });
    addCollider(id, x - w / 2, y0, z - d / 2, x + w / 2, y1, z + d / 2);
  }
  function neonStrip(x, y, z, len, mat, alongZ = true) {
    box(group, alongZ ? 0.05 : len, 0.05, alongZ ? len : 0.05, x, y, z, mat, { cast: false, receive: false });
    box(group, alongZ ? 0.12 : len, 0.03, alongZ ? len : 0.12, x, y + 0.05, z, MAT.blackMetal, { cast: false });
  }
  function floorStreak(x, z, w, len, color, opacity = 0.34, ry = 0) {
    const m = plane(group, w, len, x, 0.012, z,
      new THREE.MeshBasicMaterial({ map: streakTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }),
      { rx: -Math.PI / 2, ry, receive: false });
    animated.streaks.push({ mat: m.material, base: opacity, phase: rnd(6.28) });
    return m;
  }
  function puddle(x, z, r) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 26), MAT.puddle);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.008, z);
    m.scale.set(1, rnd(0.55, 0.85), 1);
    m.receiveShadow = true;
    group.add(m);
  }
  function pipe(x, y, z, len, alongZ = true, r = 0.055) {
    cyl(group, r, len, x, y, z, MAT.steel, alongZ ? { rx: Math.PI / 2 } : { rz: Math.PI / 2 });
    const n = Math.max(2, Math.floor(len / 1.6));
    for (let i = 0; i < n; i++) { // flange rings
      const p = -len / 2 + (i + 0.5) * len / n;
      cyl(group, r * 1.45, 0.05, alongZ ? x : x + p, y, alongZ ? z + p : z, MAT.darkSteel,
        alongZ ? { rx: Math.PI / 2 } : { rz: Math.PI / 2 });
    }
  }
  function cable(points, r = 0.022, mat = MAT.blackMetal) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, r, 6), mat);
    m.castShadow = false;
    group.add(m);
    return m;
  }
  function light(color, intensity, x, y, z, distance = 9) {
    const l = new THREE.PointLight(color, intensity, distance, 1.7);
    l.position.set(x, y, z);
    group.add(l);
    return l;
  }

  /* ---------------- shell: floor, ceiling, walls ---------------- */
  const floor = plane(group, 13.5, 18.5, -0.2, 0, 0.4, MAT.floor, { rx: -Math.PI / 2 });
  floor.receiveShadow = true;
  plane(group, 13.5, 18.5, -0.2, WALL_H, 0.4, MAT.ceiling, { rx: Math.PI / 2, receive: false });
  // ceiling beams + cable trays running the length of the block
  for (let z = 7.4; z >= -6.2; z -= 1.7) box(group, 5.4, 0.16, 0.18, 0, WALL_H - 0.08, z, MAT.darkSteel, { cast: false });
  box(group, 0.34, 0.06, 14.6, 0.92, WALL_H - 0.24, 0.6, MAT.blackMetal, { cast: false });

  // CELL (brick)  x[-2.6,2.6] z[3,8]
  wall(-2.6, 8, 2.6, 8, MAT.brick);
  wall(-2.6, 3, -2.6, 8, MAT.brick);
  wall(2.6, 3, 2.6, 8, MAT.brick);
  wall(-2.6, 3, -1.2, 3, MAT.brick);
  wall(1.2, 3, 2.6, 3, MAT.brick);
  wall(-1.2, 3, 1.2, 3, MAT.concrete, 2.45, WALL_H); // header above the bars
  // CORRIDOR  x[-1.2,1.2] z[-3,3], doorways west/east at z[-1.6,-0.4]
  for (const sx of [-1.2, 1.2]) {
    wall(sx, -3, sx, -1.6);
    wall(sx, -0.4, sx, 3);
    wall(sx, -1.6, sx, -0.4, MAT.concrete, 2.4, WALL_H); // doorway header
  }
  // EVIDENCE LOCKER (west)  x[-5.8,-1.2] z[-3,0.5]
  wall(-5.8, -3, -5.8, 0.5);
  wall(-5.8, -3, -1.2, -3);
  wall(-5.8, 0.5, -1.2, 0.5);
  // SECURITY TERMINAL (east)  x[1.2,5.2] z[-3,0.5]
  wall(5.2, -3, 5.2, 0.5);
  wall(1.2, -3, 5.2, -3);
  wall(1.2, 0.5, 5.2, 0.5);
  // EXIT VESTIBULE  x[-1.7,1.7] z[-6.5,-3]
  wall(-1.7, -6.5, -1.7, -3);
  wall(1.7, -6.5, 1.7, -3);
  wall(-1.7, -6.5, -0.68, -6.5);
  wall(0.68, -6.5, 1.7, -6.5);
  wall(-0.68, -6.5, 0.68, -6.5, MAT.concrete, 2.35, WALL_H);
  // short glowing tunnel beyond the exit door
  wall(-1.25, -8.6, -1.25, -6.5, MAT.concrete);
  wall(1.25, -8.6, 1.25, -6.5, MAT.concrete);
  wall(-1.25, -8.6, 1.25, -8.6, MAT.concrete);
  plane(group, 2.3, 3.1, 0, 1.55, -8.45,
    new THREE.MeshBasicMaterial({ color: 0xbdf3e6, transparent: true, opacity: 0.92 }), { receive: false });
  sign(group, signTex('FREEDOM', 'NO SIGNAL BEYOND THIS POINT', MINT_CSS), 1.7, 0, 2.5, -8.4, 0);

  // skirting + wall base grime strip around the main route
  box(group, 2.4, 0.14, 0.04, 0, 0.07, 2.86, MAT.blackMetal, { cast: false });
  box(group, 0.04, 0.14, 6, -1.06, 0.07, 0, MAT.blackMetal, { cast: false });
  box(group, 0.04, 0.14, 6, 1.06, 0.07, 0, MAT.blackMetal, { cast: false });

  /* ---------------- lights (one motivated source per space) ---------------- */
  group.add(new THREE.HemisphereLight(0x35506a, 0x0a0c12, 0.55));
  const cellSpot = new THREE.SpotLight(0xbfeee4, 55, 11, 1.05, 0.55, 1.6);
  cellSpot.position.set(0, WALL_H - 0.15, 5.6);
  cellSpot.target.position.set(0, 0, 5.4);
  cellSpot.castShadow = true;
  cellSpot.shadow.mapSize.set(1024, 1024);
  cellSpot.shadow.bias = -0.0004;
  group.add(cellSpot, cellSpot.target);
  light(MINT, 14, -0.9, 2.35, 7.2, 7);          // rainy window spill
  light(MINT, 16, 0, 2.95, 1.4, 8);             // corridor north
  light(VIOLET, 15, 0, 2.95, -2.2, 8);          // corridor south
  light(VIOLET, 20, -3.6, 2.9, -1.2, 9);        // evidence locker
  light(MINT, 18, 3.4, 2.9, -1.2, 9);           // terminal room
  exitLight = light(PINK, 17, 0, 2.8, -5.2, 8); // exit vestibule
  light(MINT, 22, 0, 2.2, -7.6, 7);             // freedom tunnel

  /* ---------------- CELL ---------------- */
  // barred window, south wall: city backdrop + rain glass + steel bars
  const winX = -0.95, winY = 2.28;
  box(group, 1.56, 1.06, 0.1, winX, winY, 7.9, MAT.darkSteel, { cast: false });
  plane(group, 1.42, 0.92, winX, winY, 7.86, basic(cityTex), { ry: Math.PI, receive: false });
  windowStreaks = plane(group, 1.42, 0.92, winX, winY, 7.82,
    new THREE.MeshBasicMaterial({ map: rainGlassTex, transparent: true, opacity: 0.85, depthWrite: false }),
    { ry: Math.PI, receive: false });
  for (let i = 0; i < 6; i++) cyl(group, 0.021, 0.98, winX - 0.6 + i * 0.24, winY, 7.78, MAT.chrome);
  cyl(group, 0.021, 1.44, winX, winY, 7.78, MAT.chrome, { rz: Math.PI / 2 });
  box(group, 1.66, 0.07, 0.22, winX, winY - 0.58, 7.82, MAT.concrete, { cast: false }); // sill
  floorStreak(winX, 6.9, 1.15, 1.9, MINT, 0.2);

  // rain falling outside the window
  {
    const N = 650;
    rainPos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      rainPos[i * 3] = winX + rnd(-0.85, 0.85);
      rainPos[i * 3 + 1] = rnd(1.55, 3.05);
      rainPos[i * 3 + 2] = rnd(8.15, 8.75);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    rain = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xa8dfe8, size: 0.016, transparent: true, opacity: 0.75, depthWrite: false,
    }));
    group.add(rain);
  }

  // loose bricks (interactive) — west wall, one brick proud of the course
  plane(group, 0.95, 0.8, -2.46, 1.18, 6.45,
    std({ color: 0x05070a, roughness: 1 }), { ry: Math.PI / 2, receive: false });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const proud = (r === 1 && c === 1);
    box(group, 0.13, 0.16, 0.3, -2.44 + (proud ? 0.09 : rnd(0.005)), 0.92 + r * 0.185,
      6.14 + c * 0.315 + (r % 2) * 0.05,
      std({ color: pick([0x39404e, 0x2e3542, 0x42363e]), roughness: 0.95 }),
      { ry: proud ? 0.16 : rnd(-0.02, 0.02), rz: proud ? 0.05 : 0 });
  }
  box(group, 0.13, 0.16, 0.3, -2.28, 0.08, 6.72, std({ color: 0x333b48, roughness: 0.95 }), { ry: 0.7 }); // fallen brick
  plane(group, 1.15, 0.86, -2.47, 2.05, 6.45,
    new THREE.MeshBasicMaterial({ map: tallyTex, transparent: true, opacity: 0.9 }),
    { ry: Math.PI / 2, receive: false });
  interactives.push({ id: 'bricks', position: { x: -2.32, y: 1.18, z: 6.45 }, radius: 1.7, label: 'Examine the loose bricks' });

  // bunk / cot (interactive) — east wall, GLB cot footprint 1.99 x 0.82
  {
    const bunk = new THREE.Group(); bunk.position.set(2.02, 0, 6.25); group.add(bunk);
    box(bunk, 0.92, 0.09, 2.0, 0, 0.42, 0, MAT.darkSteel);
    box(bunk, 0.86, 0.17, 1.94, 0, 0.55, 0, MAT.mattress);
    box(bunk, 0.88, 0.07, 1.28, 0, 0.66, -0.3, MAT.blanket);
    box(bunk, 0.58, 0.13, 0.38, 0, 0.68, 0.72, MAT.pillow, { ry: 0.06 });
    for (const [lx, lz] of [[-0.4, -0.92], [0.4, -0.92], [-0.4, 0.92], [0.4, 0.92]]) {
      cyl(bunk, 0.032, 0.46, lx, 0.23, lz, MAT.steel);
      box(bunk, 0.07, 0.035, 0.07, lx, 0.018, lz, neonMint, { cast: false, receive: false });
    }
    for (let i = 0; i < 5; i++) cyl(bunk, 0.02, 0.62, -0.36 + i * 0.18, 0.72, 0.97, MAT.steel); // headboard
    cyl(bunk, 0.02, 0.8, 0, 1.02, 0.97, MAT.steel, { rz: Math.PI / 2 });
    box(bunk, 0.5, 0.34, 0.7, 0, 0.18, -0.45, MAT.crate); // under-bunk crate
    addCollider('bunk', 1.52, 0, 5.2, 2.52, 0.85, 7.3);
    interactives.push({ id: 'bunk', position: { x: 1.95, y: 0.7, z: 6.25 }, radius: 1.8, label: 'Search the bunk' });
  }

  // steel sink + stool, north-west corner; poster on the east wall
  box(group, 0.62, 0.14, 0.5, -2.18, 0.86, 3.62, MAT.steel, { collider: 'sink' });
  cyl(group, 0.05, 0.86, -2.18, 0.43, 3.62, MAT.darkSteel);
  cyl(group, 0.028, 0.3, -2.38, 1.06, 3.62, MAT.chrome);
  cyl(group, 0.024, 0.26, -2.26, 1.2, 3.62, MAT.chrome, { rz: Math.PI / 2 });
  box(group, 0.34, 0.05, 0.34, -1.55, 0.48, 4.35, MAT.darkSteel, { collider: 'stool' });
  cyl(group, 0.035, 0.48, -1.55, 0.24, 4.35, MAT.steel);
  plane(group, 0.72, 1.0, 2.47, 1.95, 4.35, basic(posterTex), { ry: -Math.PI / 2 });
  sign(group, signTex('CELL 07', 'BLOCK C · MAXIMUM OBSERVATION', MINT_CSS), 1.7, 0, 2.78, 3.16, 0);
  puddle(-1.7, 5.1, 0.55); puddle(0.7, 4.1, 0.42);

  /* ---------------- cell bars + gate (padlock interactive) ---------------- */
  const doors = {};
  function barsPanel(cx, width) { // fixed barred panel centred cx on z=3
    const g = new THREE.Group(); g.position.set(cx, 0, 3); group.add(g);
    const n = Math.max(2, Math.round(width / 0.16));
    for (let i = 0; i <= n; i++)
      cyl(g, 0.026, 2.45, -width / 2 + i * width / n, 1.225, 0, MAT.steel);
    box(g, width, 0.09, 0.07, 0, 2.42, 0, MAT.darkSteel);
    box(g, width, 0.09, 0.07, 0, 0.06, 0, MAT.darkSteel);
    box(g, width, 0.06, 0.05, 0, 1.24, 0, MAT.darkSteel);
    addCollider('bars', cx - width / 2, 0, 2.93, cx + width / 2, 2.45, 3.07);
    return g;
  }
  barsPanel(-0.925, 0.55);
  barsPanel(0.925, 0.55);
  { // swinging gate, hinge at x=-0.65, opens north into the corridor
    const pivot = new THREE.Group(); pivot.position.set(-0.65, 0, 3); group.add(pivot);
    const W = 1.3;
    for (let i = 0; i <= 8; i++) cyl(pivot, 0.026, 2.45, i * W / 8, 1.225, 0, MAT.steel);
    box(pivot, W, 0.1, 0.08, W / 2, 2.42, 0, MAT.darkSteel);
    box(pivot, W, 0.1, 0.08, W / 2, 0.07, 0, MAT.darkSteel);
    box(pivot, W, 0.07, 0.06, W / 2, 1.24, 0, MAT.darkSteel);
    box(pivot, 0.045, 2.3, 0.045, W / 2, 1.22, 0.045, neonMint, { cast: false, receive: false }); // energy bar
    // padlock (GLB padlock 0.10 x 0.17) on the latch side
    const lock = new THREE.Group(); lock.position.set(W - 0.1, 1.14, 0.09); pivot.add(lock);
    box(lock, 0.11, 0.13, 0.045, 0, 0, 0, MAT.darkSteel);
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.013, 10, 20, Math.PI), MAT.chrome);
    shackle.position.y = 0.065; shackle.castShadow = true; lock.add(shackle);
    padlockLed = box(lock, 0.032, 0.032, 0.012, 0, 0.01, 0.03, glowMat(PINK, 3), { cast: false, receive: false });
    box(pivot, 0.2, 0.26, 0.05, W - 0.1, 1.16, -0.045, MAT.blackMetal); // lockbox plate
    const col = addCollider('cellDoor', -0.65, 0, 2.93, 0.65, 2.45, 3.07);
    doors.cell = { pivot, collider: col, open: false, angle: 0, target: 0, openAngle: -1.85,
      closed: { ...col.min }, closedMax: { ...col.max } };
    interactives.push({ id: 'padlock', position: { x: 0.55, y: 1.14, z: 3.0 }, radius: 1.7, label: 'Inspect the padlock' });
  }

  /* ---------------- CORRIDOR ---------------- */
  neonStrip(-0.98, 3.02, 0, 5.9, neonMint, true);
  neonStrip(0.98, 3.02, 0, 5.9, neonFlicker, true);
  neonStrip(0, 3.14, 0, 5.9, neonViolet, true);
  floorStreak(-0.62, 0, 0.55, 5.6, MINT, 0.3);
  floorStreak(0.62, 0, 0.55, 5.6, VIOLET, 0.26);
  pipe(-1.02, 2.72, 0, 6, true, 0.06);
  pipe(1.02, 2.58, 0, 6, true, 0.045);
  cable([[0.92, 3.06, 2.9], [0.86, 2.82, 1.2], [0.94, 3.0, -0.6], [0.88, 2.8, -2.9]]);
  sign(group, signTex('BLOCK C', 'CELLS 01 — 12 · KEEP MOVING', VIOLET_CSS), 1.8, 0, 2.72, 2.86, Math.PI);
  sign(group, signTex('EVIDENCE', 'AUTHORIZED ACCESS ONLY', VIOLET_CSS), 1.55, -1.05, 2.72, -1.0, Math.PI / 2);
  sign(group, signTex('TERMINAL', 'SECURITY OPERATIONS', MINT_CSS), 1.55, 1.05, 2.72, -1.0, -Math.PI / 2);
  plane(group, 0.66, 0.92, -1.07, 1.72, 1.7, basic(posterTex), { ry: Math.PI / 2 });
  // fake neighbouring cell doors, north stretch of both corridor walls
  for (const sx of [-1, 1]) {
    box(group, 0.08, 2.3, 1.0, sx * 1.1, 1.15, 2.05, MAT.darkSteel, { cast: false });
    box(group, 0.04, 0.34, 0.5, sx * 1.05, 1.72, 2.05, MAT.glass, { cast: false, receive: false });
    for (let i = 0; i < 4; i++) cyl(group, 0.016, 0.36, sx * 1.03, 1.72, 1.88 + i * 0.115, MAT.chrome);
    box(group, 0.05, 0.05, 0.3, sx * 1.04, 1.05, 1.68, sx < 0 ? neonViolet : neonPink, { cast: false, receive: false });
  }
  // security camera with blinking pink eye, vent, floor drain, puddles
  box(group, 0.16, 0.12, 0.3, -0.95, 2.92, -2.75, MAT.blackMetal, { ry: 0.5 });
  const camLed = box(group, 0.04, 0.04, 0.03, -0.88, 2.9, -2.62, glowMat(PINK, 3), { cast: false, receive: false });
  animated.leds.push({ mat: camLed.material, speed: 2.4, phase: 0 });
  box(group, 0.05, 0.5, 0.8, 1.08, 2.45, -2.4, MAT.darkSteel, { cast: false });
  for (let i = 0; i < 5; i++) box(group, 0.03, 0.045, 0.72, 1.05, 2.28 + i * 0.09, -2.4, MAT.blackMetal, { cast: false });
  cyl(group, 0.17, 0.02, 0.35, 0.012, 0.9, MAT.darkSteel);
  puddle(-0.45, 1.9, 0.6); puddle(0.5, -1.9, 0.52); puddle(0, -2.75, 0.66);

  /* ---------------- EVIDENCE LOCKER (west) ---------------- */
  neonStrip(-3.6, 3.05, -1.25, 4.0, neonViolet, false);
  neonStrip(-5.55, 2.9, -1.25, 3.2, neonMint, true);
  floorStreak(-3.6, -1.25, 0.8, 3.4, VIOLET, 0.28, Math.PI / 2);
  // locker cabinets along the west wall (GLB locker 0.57 x 1.85, repeated)
  for (let i = 0; i < 4; i++) {
    const z = -2.35 + i * 0.82, g = new THREE.Group();
    g.position.set(-5.48, 0, z); g.rotation.y = Math.PI / 2; group.add(g);
    box(g, 0.72, 1.85, 0.46, 0, 0.925, 0, MAT.steel);
    box(g, 0.62, 1.68, 0.04, 0, 0.95, 0.24, MAT.darkSteel);
    for (let v = 0; v < 4; v++) box(g, 0.4, 0.035, 0.02, 0, 1.55 - v * 0.09, 0.27, MAT.blackMetal, { cast: false });
    box(g, 0.04, 0.3, 0.05, 0.24, 0.95, 0.28, MAT.chrome);
    box(g, 0.3, 0.12, 0.02, -0.08, 1.32, 0.27, i % 2 ? neonViolet : neonMint, { cast: false, receive: false });
    box(g, 0.62, 0.035, 0.02, 0, 0.18, 0.27, neonMint, { cast: false, receive: false });
  }
  addCollider('lockers', -5.75, 0, -2.8, -5.2, 1.85, 0.32);
  // shelving with labelled evidence boxes, north wall
  {
    const shelf = new THREE.Group(); shelf.position.set(-3.55, 0, -2.68); group.add(shelf);
    for (const sx of [-1.45, 1.45]) box(shelf, 0.07, 2.25, 0.5, sx, 1.125, 0, MAT.darkSteel);
    const cases = [['EVIDENCE', 'CASE 07-A', MINT_CSS], ['EVIDENCE', 'CASE 07-B', VIOLET_CSS],
      ['SEALED', 'DO NOT OPEN', PINK_CSS], ['EVIDENCE', 'CASE 12-C', MINT_CSS],
      ['ARCHIVE', '2026 · Q4', VIOLET_CSS], ['EVIDENCE', 'CASE 03-F', MINT_CSS]];
    let ci = 0;
    for (let level = 0; level < 3; level++) {
      const y = 0.42 + level * 0.72;
      box(shelf, 3.0, 0.06, 0.52, 0, y, 0, MAT.steel);
      for (let i = 0; i < 4; i++) {
        if (level === 1 && i === 2) continue; // gap where the interactive box sits
        const [t1, t2, col] = cases[ci++ % cases.length];
        const bx = -1.08 + i * 0.72;
        box(shelf, 0.62, 0.5, 0.44, bx, y + 0.28, 0, rnd() > 0.4 ? MAT.cardboard : MAT.crate,
          { ry: rnd(-0.03, 0.03) });
        plane(shelf, 0.5, 0.25, bx, y + 0.3, 0.225, basic(labelTex(t1, t2, col)), { receive: false });
      }
    }
    box(shelf, 3.0, 0.06, 0.52, 0, 2.28, 0, MAT.steel);
    addCollider('shelves', -5.05, 0, -2.95, -2.05, 2.3, -2.4);
    // the interactive evidence box: lid ajar, keycard glowing inside
    const eb = new THREE.Group(); eb.position.set(-3.55 + 0.36, 1.14, -2.68); group.add(eb);
    box(eb, 0.62, 0.42, 0.44, 0, 0.21, 0, MAT.cardboard);
    box(eb, 0.64, 0.05, 0.46, 0, 0.5, -0.14, MAT.cardboard, { rx: -0.85 }); // lid flipped back
    plane(eb, 0.5, 0.25, 0, 0.24, 0.225, basic(labelTex('EVIDENCE', 'CASE 07 · KEYCARD', PINK_CSS)), { receive: false });
    const card = box(eb, 0.2, 0.012, 0.13, 0.05, 0.45, 0.02, glowMat(MINT, 2.2), { ry: 0.4, cast: false, receive: false });
    animated.leds.push({ mat: card.material, speed: 1.6, phase: 1.3 });
    interactives.push({ id: 'lockerBox', position: { x: -3.19, y: 1.35, z: -2.6 }, radius: 1.8, label: 'Open the evidence box' });
  }
  // central table, crates, barrel
  box(group, 1.7, 0.08, 0.85, -3.5, 0.9, -0.7, MAT.steel, { collider: 'lockerTable' });
  for (const [lx, lz] of [[-4.25, -1.02], [-2.75, -1.02], [-4.25, -0.38], [-2.75, -0.38]])
    cyl(group, 0.04, 0.9, lx, 0.45, lz, MAT.darkSteel);
  box(group, 0.55, 0.4, 0.55, -3.95, 1.14, -0.7, MAT.crate, { ry: 0.15 });
  plane(group, 0.44, 0.22, -3.95, 1.16, -0.41, basic(labelTex('SEALED', 'CASE 09-D', VIOLET_CSS)), { receive: false });
  box(group, 0.7, 0.7, 0.7, -2.0, 0.35, 0.05, MAT.crate, { ry: 0.2, collider: 'crate' });
  box(group, 0.55, 0.55, 0.55, -2.05, 0.98, 0.02, MAT.cardboard, { ry: -0.12 });
  cyl(group, 0.31, 0.92, -5.25, 0.46, 0.05, MAT.darkSteel);
  cyl(group, 0.325, 0.06, -5.25, 0.72, 0.05, neonViolet, { cast: false, receive: false });
  addCollider('barrel', -5.56, 0, -0.26, -4.94, 0.92, 0.36);
  puddle(-3.1, -1.85, 0.5);

  /* ---------------- SECURITY TERMINAL (east) ---------------- */
  neonStrip(3.3, 3.05, -1.25, 3.6, neonMint, false);
  neonStrip(4.95, 2.9, -1.25, 3.2, neonViolet, true);
  floorStreak(3.6, -1.25, 0.85, 3.2, MINT, 0.3, Math.PI / 2);
  {
    // desk against the east wall, operator faces +X, screen faces the player (-X)
    box(group, 0.85, 0.08, 2.1, 4.68, 0.78, -1.0, MAT.darkSteel, { collider: 'terminalDesk' });
    box(group, 0.7, 0.72, 0.12, 4.72, 0.38, -1.92, MAT.blackMetal);
    box(group, 0.7, 0.72, 0.12, 4.72, 0.38, -0.08, MAT.blackMetal);
    box(group, 0.05, 0.035, 2.1, 4.27, 0.76, -1.0, neonMint, { cast: false, receive: false });
    // main screen, slightly tilted back
    const scr = new THREE.Group(); scr.position.set(4.92, 1.52, -1.0); scr.rotation.y = -Math.PI / 2; group.add(scr);
    box(scr, 1.72, 1.08, 0.07, 0, 0, 0, MAT.blackMetal);
    plane(scr, 1.6, 0.98, 0, 0, 0.045, basic(screenTex), { receive: false });
    scanBar = plane(scr, 1.6, 0.09, 0, 0.4, 0.055,
      new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }),
      { receive: false });
    box(scr, 1.72, 0.04, 0.04, 0, -0.57, 0.02, neonViolet, { cast: false, receive: false });
    cyl(group, 0.045, 0.5, 4.92, 1.0, -1.0, MAT.darkSteel);
    // side monitor
    const scr2 = new THREE.Group(); scr2.position.set(4.78, 1.34, -2.18); scr2.rotation.y = -Math.PI / 2 + 0.5; group.add(scr2);
    box(scr2, 0.78, 0.52, 0.05, 0, 0, 0, MAT.blackMetal);
    plane(scr2, 0.7, 0.45, 0, 0, 0.035, basic(screenTex), { receive: false });
    // keyboard + mug + sticky note
    box(group, 0.34, 0.035, 0.95, 4.5, 0.84, -1.0, MAT.blackMetal, { ry: 0.04 });
    for (let r = 0; r < 4; r++) for (let c = 0; c < 11; c++)
      box(group, 0.05, 0.018, 0.065, 4.42 + r * 0.065, 0.865, -1.4 + c * 0.082,
        (r === 1 && c === 5) ? neonViolet : MAT.darkSteel, { cast: false });
    cyl(group, 0.045, 0.11, 4.62, 0.88, -0.32, std({ color: 0xd8e2de, roughness: 0.6 }));
    plane(group, 0.13, 0.13, 4.87, 1.18, -0.32,
      std({ color: 0xffd94d, roughness: 0.9 }), { ry: -Math.PI / 2, rz: 0.12, receive: false });
    // chair
    cyl(group, 0.04, 0.55, 3.95, 0.28, -1.0, MAT.chrome);
    box(group, 0.52, 0.08, 0.52, 3.95, 0.58, -1.0, MAT.blackMetal, { collider: 'chair' });
    box(group, 0.08, 0.62, 0.5, 3.72, 0.98, -1.0, MAT.blackMetal, { rz: 0.1 });
    // hologram: wire globe + orbit rings above the desk (interactive anchor)
    holo = new THREE.Group(); holo.position.set(4.45, 1.78, -1.0); group.add(holo);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12),
      new THREE.MeshBasicMaterial({ color: MINT, wireframe: true, transparent: true, opacity: 0.5 }));
    holo.add(globe);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42 + i * 0.07, 0.006, 6, 48),
        new THREE.MeshBasicMaterial({ color: i === 1 ? PINK : VIOLET, transparent: true, opacity: 0.75 }));
      ring.rotation.set(rnd(3), rnd(3), rnd(3));
      holo.add(ring); holoRings.push(ring);
    }
    cyl(group, 0.16, 0.05, 4.45, 0.85, -1.0, MAT.darkSteel); // projector puck
    cyl(group, 0.05, 0.03, 4.45, 0.89, -1.0, neonMint, { cast: false, receive: false });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.85, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(4.45, 1.32, -1.0); group.add(beam);
    interactives.push({ id: 'terminal', position: { x: 4.45, y: 1.45, z: -1.0 }, radius: 1.9, label: 'Use the security terminal' });
  }
  // server racks along the south wall, blinking LEDs
  for (let i = 0; i < 3; i++) {
    const x = 2.1 + i * 0.85;
    box(group, 0.78, 2.15, 0.55, x, 1.075, 0.12, MAT.blackMetal, { collider: 'serverRack' });
    for (let u = 0; u < 7; u++) {
      box(group, 0.66, 0.2, 0.03, x, 0.35 + u * 0.27, -0.17, MAT.darkSteel, { cast: false });
      for (let d = 0; d < 4; d++) {
        const led = box(group, 0.03, 0.03, 0.015, x - 0.24 + d * 0.09, 0.35 + u * 0.27, -0.19,
          glowMat(pick([MINT, VIOLET, PINK]), 2.6), { cast: false, receive: false });
        if (rnd() > 0.55) animated.leds.push({ mat: led.material, speed: rnd(1.2, 3.4), phase: rnd(6.28) });
      }
    }
  }
  cable([[4.9, 2.1, -1.9], [4.6, 2.5, -1.2], [4.95, 2.2, -0.2], [4.7, 1.4, 0.1]], 0.018);
  cable([[2.2, 2.2, 0.1], [2.9, 2.62, -0.5], [4.2, 2.5, -0.9]], 0.02, glowMat(VIOLET, 0.7));
  puddle(2.6, -1.7, 0.48);

  /* ---------------- EXIT VESTIBULE + keypad door ---------------- */
  neonStrip(-1.5, 2.95, -4.75, 3.4, neonPink, true);
  neonStrip(1.5, 2.95, -4.75, 3.4, neonPink, true);
  floorStreak(0, -5.1, 1.0, 2.6, PINK, 0.34);
  plane(group, 3.2, 0.55, 0, 0.014, -5.95,
    new THREE.MeshBasicMaterial({ map: hazardTex, transparent: true, opacity: 0.85 }),
    { rx: -Math.PI / 2, receive: false });
  // scanner arch
  for (const sx of [-1.28, 1.28]) {
    box(group, 0.16, 2.5, 0.3, sx, 1.25, -4.15, MAT.darkSteel, { collider: 'scanner' });
    box(group, 0.05, 2.2, 0.06, sx * 0.93, 1.25, -4.15, neonMint, { cast: false, receive: false });
  }
  box(group, 2.72, 0.18, 0.3, 0, 2.56, -4.15, MAT.darkSteel, { cast: false });
  box(group, 2.4, 0.045, 0.05, 0, 2.45, -4.15, neonPink, { cast: false, receive: false });
  sign(group, signTex('EXIT', 'GATE 01 · KEYCARD + CODE', PINK_CSS), 1.6, 0, 2.78, -6.34, 0);
  { // armoured exit door, hinge at x=-0.68, opens north into the tunnel
    const pivot = new THREE.Group(); pivot.position.set(-0.68, 0, -6.5); group.add(pivot);
    const W = 1.36;
    box(pivot, W, 2.35, 0.11, W / 2, 1.175, 0, MAT.steel);
    box(pivot, W - 0.24, 2.1, 0.04, W / 2, 1.18, 0.07, MAT.darkSteel, { cast: false });
    cyl(pivot, 0.21, 0.05, W / 2, 1.68, 0.08, MAT.blackMetal, { rx: Math.PI / 2 }); // porthole rim
    cyl(pivot, 0.17, 0.055, W / 2, 1.68, 0.08,
      std({ color: 0x9fe8da, emissive: MINT, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.3 }),
      { rx: Math.PI / 2, cast: false, receive: false });
    for (let i = 0; i < 3; i++) cyl(pivot, 0.014, 0.34, W / 2 - 0.1 + i * 0.1, 1.68, 0.11, MAT.chrome);
    box(pivot, 0.05, 0.62, 0.06, W - 0.18, 1.08, 0.13, MAT.chrome); // pull handle
    box(pivot, W - 0.3, 0.07, 0.04, W / 2, 0.32, 0.08, neonPink, { cast: false, receive: false });
    box(pivot, 0.34, 0.2, 0.03, W / 2, 2.08, 0.09, MAT.blackMetal, { cast: false });
    const col = addCollider('exitDoor', -0.68, 0, -6.58, 0.68, 2.35, -6.42);
    doors.exit = { pivot, collider: col, open: false, angle: 0, target: 0, openAngle: -1.9,
      closed: { ...col.min }, closedMax: { ...col.max } };
  }
  // keypad (GLB keypad 0.17 x 0.26) on the wall right of the door
  {
    const kp = new THREE.Group(); kp.position.set(1.08, 1.38, -6.34); group.add(kp);
    box(kp, 0.24, 0.36, 0.06, 0, 0, 0, MAT.blackMetal);
    plane(kp, 0.19, 0.3, 0, 0, 0.035, basic(keypadTex), { receive: false });
    box(kp, 0.24, 0.03, 0.065, 0, 0.2, 0, neonPink, { cast: false, receive: false });
    const kpLed = box(kp, 0.035, 0.035, 0.02, 0.085, 0.145, 0.04, glowMat(PINK, 3), { cast: false, receive: false });
    animated.leds.push({ mat: kpLed.material, speed: 3.2, phase: 0.6 });
    cable([[1.08, 1.18, -6.36], [1.16, 0.7, -6.38], [1.08, 0.25, -6.36]], 0.016);
    interactives.push({ id: 'keypadDoor', position: { x: 0.75, y: 1.35, z: -6.35 }, radius: 1.8, label: 'Enter the exit code' });
  }
  puddle(-0.8, -4.9, 0.55); puddle(0.85, -3.55, 0.45);

  /* ---------------- doors API + animation ---------------- */
  const DOOR_ALIASES = {
    cell: 'cell', bars: 'cell', gate: 'cell', padlock: 'cell', cellDoor: 'cell',
    exit: 'exit', door: 'exit', keypad: 'exit', keypadDoor: 'exit', exitDoor: 'exit',
  };
  function setDoorOpen(id, open) {
    const door = doors[DOOR_ALIASES[id]];
    if (!door) return false;
    door.open = !!open;
    door.target = door.open ? door.openAngle : 0;
    if (door.open) { // park the collider below the floor, in place
      door.collider.min.y = -10; door.collider.max.y = -9.9;
    } else {
      Object.assign(door.collider.min, door.closed);
      Object.assign(door.collider.max, door.closedMax);
    }
    if (door === doors.cell && padlockLed) {
      padlockLed.material.emissive.setHex(door.open ? MINT : PINK);
    }
    return true;
  }

  let lastT = null;
  function update(t) { // t in seconds (e.g. THREE.Clock elapsed)
    const dt = lastT === null ? 0 : clamp(t - lastT, 0, 0.05);
    lastT = t;
    for (const door of Object.values(doors)) {
      door.angle += (door.target - door.angle) * Math.min(1, dt * 3.2);
      if (Math.abs(door.target - door.angle) < 0.001) door.angle = door.target;
      door.pivot.rotation.y = door.angle;
    }
    if (rain && dt > 0) { // rain falls outside the cell window
      const p = rainPos;
      for (let i = 0; i < p.length; i += 3) {
        p[i + 1] -= dt * 2.6;
        p[i] -= dt * 0.35; // wind slant
        if (p[i + 1] < 1.5) { p[i + 1] = 3.05; p[i] = winX + rnd(-0.85, 0.85); }
      }
      rain.geometry.attributes.position.needsUpdate = true;
    }
    if (windowStreaks) windowStreaks.material.map.offset.y = -(t * 0.045) % 1;
    if (holo) {
      holo.rotation.y = t * 0.55;
      holo.position.y = 1.78 + Math.sin(t * 1.4) * 0.035;
      holoRings.forEach((ring, i) => {
        ring.rotation.x += dt * (0.5 + i * 0.23);
        ring.rotation.y += dt * (0.34 + i * 0.17);
      });
    }
    if (scanBar) scanBar.position.y = 0.42 - ((t * 0.22) % 1) * 0.84;
    // faulty corridor tube: mostly steady, occasional dropouts
    const flick = (Math.sin(t * 47) > 0.92 || Math.sin(t * 13.7) > 0.985) ? 0.35 : 1;
    for (const m of animated.flicker) m.emissiveIntensity = 2.8 * flick * (0.92 + 0.08 * Math.sin(t * 90));
    for (const led of animated.leds)
      led.mat.emissiveIntensity = 1.1 + 1.9 * (0.5 + 0.5 * Math.sin(t * led.speed + led.phase));
    for (const s of animated.streaks)
      s.mat.opacity = s.base * (0.86 + 0.14 * Math.sin(t * 1.7 + s.phase));
    if (exitLight) exitLight.intensity = 17 + Math.sin(t * 2.1) * 2.2;
  }

  return {
    group,
    colliders,
    interactives,
    setDoorOpen,
    update,
    spawn: SPAWN,
    layout: LAYOUT,
    isDoorOpen: id => {
      const door = doors[DOOR_ALIASES[id]];
      return door ? door.open : false;
    },
  };
}
