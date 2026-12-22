/* ============================================================
   CELL 2027 — intro.js
   Cinematic story intro: 5 scenes, Steve / Kora dialogue.
   Chapter 1: The Search (Precinct 9, Neo-Kyoto, 2027).

   Usage (ES module, no network, local assets only):
     <link rel="stylesheet" href="intro.css">
     <script type="module">
       import { startIntro } from './intro.js';
       startIntro((reason) => startGame());   // 'completed' | 'skipped'
     </script>

   Controls: click / Enter / Space / ArrowRight = advance
             (first press finishes the typewriter line)
             SKIP button / Esc = skip straight to the game
   ============================================================ */

const SPEAKERS = {
  steve:     { name: 'STEVE YOUNG', sub: 'DETAINEE 07-4471', img: 'steve.webp',   initial: 'S' },
  kora:      { name: 'KORA',        sub: 'AI COPILOT // EARPIECE LINK', img: 'kora.webp', initial: 'K' },
  officer:   { name: 'OFFICER',     sub: 'NCPD // PRECINCT 9', img: 'officer.webp', initial: 'P9' },
  narration: { name: 'PRECINCT 9',  sub: 'BOOKING // HOLDING B · LEVEL -2', img: null, initial: '▦' },
};

/* 5 scenes. `bg` / `figure` are files inside the assets folder.
   Each scene plays its `lines` one beat at a time. */
const SCENES = [
  {
    id: 'search', pan: 'right',
    kicker: '<b>CELL <span class="m">20</span><span class="v">27</span></b> · CHAPTER 1: THE SEARCH',
    title: 'The <span class="m">Search</span>',
    place: 'Neo-Kyoto · Precinct 9 — Booking // 03 · 19:14',
    bg: 'cell2027-keyart.webp', figure: 'officer.webp', figureTag: 'P9 // BOOKING',
    lines: [
      ['narration', 'Steve Young. Detainee. Booking search, Precinct 9. Rain on the neon, hands on the wall.'],
      ['officer', 'Phone, wallet, keys, transit card. Everything goes in the evidence locker, kid.'],
      ['steve', 'Sure. Take it all. I travel light anyway.'],
      ['narration', 'They took everything they could see. That was the whole plan.'],
    ],
  },
  {
    id: 'earpiece', pan: 'zoom',
    kicker: '<b>CELL <span class="m">20</span><span class="v">27</span></b> · CHAPTER 1: THE SEARCH',
    title: 'What They <span class="v">Missed</span>',
    place: 'Tiny earpiece · skin-tone · undetected',
    bg: 'cell.webp', figure: 'steve.webp', figureTag: 'EARPIECE // LIVE',
    wave: true,
    lines: [
      ['kora', "I'm with you, Steve. Breathe."],
      ['steve', 'Kora? Tell me the search missed it.'],
      ['kora', 'Missed it. Skin-tone, invisible, speaker and mic in one. Noise cancelling on — whisper and I hear you.'],
      ['steve', 'Then I still have my copilot. Good. That was the only thing I could not afford to lose.'],
    ],
  },
  {
    id: 'cell', pan: 'left',
    kicker: '<b>CELL <span class="m">20</span><span class="v">27</span></b> · CHAPTER 1: THE SEARCH',
    title: 'Cell <span class="m">C-07</span>',
    place: 'Holding B · Level -2 · Detention Block C',
    bg: 'cell.webp', figure: null,
    lines: [
      ['narration', 'Cell C-07. One bunk, one padlock, and a wall that has seen better decades.'],
      ['steve', 'Concrete, steel, and a camera with my name on it. Cozy.'],
      ['kora', 'Old cells hide things, Steve. Loose bricks, bent wire, nails somebody left behind. Start with the wall.'],
      ['steve', 'And the padlock?'],
      ['kora', 'Metal plus a hard edge makes a tool. I will teach you. Quietly.'],
    ],
  },
  {
    id: 'shift', pan: 'right',
    kicker: '<b>CELL <span class="m">20</span><span class="v">27</span></b> · CHAPTER 1: THE SEARCH',
    title: 'Shift Change <span class="v">20:27</span>',
    place: 'A clue in plain sight · do not forget',
    bg: 'door.webp', figure: null,
    postit: true,
    lines: [
      ['officer', 'Shift change at 20:27. Do not forget — again.'],
      ['steve', 'Twenty twenty-seven. He just said it out loud. And wrote it on a post-it.'],
      ['kora', 'Logged. Four digits, no colon. Stations love a code nobody has to remember.'],
      ['steve', 'Then we have one hour.'],
      ['kora', 'One hour, one distraction upstairs, and a terminal nobody bothered to secure. Move when I say move.'],
    ],
  },
  {
    id: 'objective', pan: 'zoom',
    kicker: '<b>CELL <span class="m">20</span><span class="v">27</span></b> · CHAPTER 1: THE SEARCH',
    title: 'Out. <span class="m">No Trace.</span>',
    place: 'Objective · escape before the next patrol',
    bg: 'terminal.webp', figure: 'kora.webp', figureTag: 'KORA // ONLINE',
    objectives: [
      'Search cell C-07 — something must be loose',
      'Craft lockpicks, pick the cell padlock',
      'Recover your effects from the evidence locker',
      'Wipe the evidence and the logs — in the right order',
      'Walk out the main door. Leave no fingerprints.',
    ],
    lines: [
      ['kora', 'The job, Steve: get out, get your things back, and erase every trace that you were ever here.'],
      ['steve', 'No evidence, no logs, no fingerprints. Like I was never booked.'],
      ['kora', 'Exactly. I handle recon, logs and the wipe. You handle the locks. Ready?'],
      ['steve', 'Born ready. Open the cell, Kora.'],
    ],
  },
];

const TOTAL_BEATS = SCENES.reduce((n, s) => n + s.lines.length, 0);

let active = null; // single running intro at a time

/**
 * Play the CELL 2027 story intro fullscreen.
 * @param {(reason:'completed'|'skipped')=>void} [onDone]
 *        Called exactly once, after the overlay is removed.
 * @param {object} [options]
 * @param {string} [options.assetBase='assets/'] Folder with the .webp art,
 *        relative to the page (or an absolute path). Local files only.
 * @param {HTMLElement} [options.mount=document.body] Where to attach.
 * @param {boolean} [options.allowSkip=true] Show SKIP / allow Esc.
 * @returns {{next:()=>void, skip:()=>void, destroy:()=>void}}
 *        next() advances one beat; skip() ends via onDone('skipped');
 *        destroy() removes the overlay WITHOUT calling onDone.
 */
export function startIntro(onDone, options = {}) {
  if (active) return active.handle;

  const assetBase = options.assetBase ?? 'assets/';
  const mount = options.mount ?? document.body;
  const allowSkip = options.allowSkip !== false;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Preload local art so scene changes never flash empty.
  for (const s of SCENES) {
    for (const f of [s.bg, s.figure]) if (f) { const i = new Image(); i.src = assetBase + f; }
  }
  for (const s of Object.values(SPEAKERS)) if (s.img) { const i = new Image(); i.src = assetBase + s.img; }

  const root = document.createElement('div');
  root.className = 'cell-intro';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'CELL 2027 story intro. Press Enter to continue, Escape to skip.');
  root.tabIndex = -1;

  const sceneEls = SCENES.map((s, i) => {
    const el = document.createElement('section');
    el.className = 'ci-scene';
    el.dataset.pan = s.pan;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      `<img class="ci-bg" src="${assetBase}${s.bg}" alt="" onerror="this.remove()">` +
      (s.figure
        ? `<div class="ci-figure" data-tag="${s.figureTag || ''}">` +
          `<img src="${assetBase}${s.figure}" alt="" onerror="this.parentNode.remove()"></div>`
        : '') +
      (s.wave
        ? `<div class="ci-wave" aria-hidden="true">${Array.from({ length: 26 }, (_, k) =>
            `<i style="--d:${(k % 9 * 0.07).toFixed(2)}s;--h:${18 + ((k * 37) % 52)}px"></i>`).join('')}</div>` +
          `<div class="ci-ear-tag">KORA — AI LINK // ENCRYPTED · MIC LIVE</div>`
        : '') +
      (s.postit
        ? `<div class="ci-postit">shift change<b>20:27</b><small>don't forget!</small></div>`
        : '') +
      (s.objectives
        ? `<div class="ci-objectives"><h3>OBJECTIVE</h3><ul>` +
          s.objectives.map(o => `<li>${o}</li>`).join('') + `</ul></div>`
        : '');
    return el;
  });

  root.innerHTML =
    `<div class="ci-stage"></div><div class="ci-rain"></div>` +
    `<div class="ci-scan"></div><div class="ci-vig"></div>` +
    `<div class="ci-bar-top"></div><div class="ci-bar-bottom"></div>` +
    `<header class="ci-head"><div class="ci-panel-no">1</div>` +
    `<div class="ci-head-text"><div class="ci-kicker"></div>` +
    `<h2 class="ci-title"></h2><div class="ci-place"></div></div></header>` +
    (allowSkip ? `<button type="button" class="ci-skip">SKIP ▸▸</button>` : '') +
    `<div class="ci-dialogue" data-speaker="narration">` +
      `<div class="ci-avatar"></div>` +
      `<div class="ci-line-wrap"><div class="ci-speaker"></div>` +
      `<p class="ci-line" aria-live="polite"></p>` +
      `<div class="ci-prompt">Click / Enter ▸</div></div></div>` +
    `<div class="ci-progress"><div class="ci-progress-fill"></div>` +
    `<div class="ci-segments">${'<i></i>'.repeat(SCENES.length)}</div></div>` +
    `<div class="ci-count"></div>`;

  const stage = root.querySelector('.ci-stage');
  sceneEls.forEach(el => stage.appendChild(el));
  const head = root.querySelector('.ci-head');
  const panelNo = root.querySelector('.ci-panel-no');
  const kicker = root.querySelector('.ci-kicker');
  const title = root.querySelector('.ci-title');
  const place = root.querySelector('.ci-place');
  const dialogue = root.querySelector('.ci-dialogue');
  const avatar = root.querySelector('.ci-avatar');
  const speakerEl = root.querySelector('.ci-speaker');
  const lineEl = root.querySelector('.ci-line');
  const promptEl = root.querySelector('.ci-prompt');
  const fill = root.querySelector('.ci-progress-fill');
  const count = root.querySelector('.ci-count');
  const skipBtn = root.querySelector('.ci-skip');

  let sceneIdx = -1, lineIdx = 0, beat = 0;
  let typing = false, fullLine = '', typeTimer = 0, finished = false;
  const prevFocus = document.activeElement;

  function setProgress() {
    fill.style.width = `${Math.round((beat / TOTAL_BEATS) * 100)}%`;
    count.textContent = `SCENE ${sceneIdx + 1} / ${SCENES.length}`;
  }

  function showLine() {
    const [who, text] = SCENES[sceneIdx].lines[lineIdx];
    const sp = SPEAKERS[who];
    dialogue.dataset.speaker = who;
    speakerEl.innerHTML = `${sp.name} <small>// ${sp.sub}</small>`;
    avatar.textContent = sp.initial;
    if (sp.img) {
      const img = document.createElement('img');
      img.src = assetBase + sp.img; img.alt = '';
      img.onerror = () => img.remove();
      avatar.appendChild(img);
    }
    const isLast = sceneIdx === SCENES.length - 1 &&
                   lineIdx === SCENES[sceneIdx].lines.length - 1;
    promptEl.textContent = isLast ? '▶ BEGIN ESCAPE' : 'Click / Enter ▸';
    promptEl.classList.toggle('is-final', isLast);
    fullLine = text;
    if (reduced) { lineEl.textContent = text; typing = false; return; }
    typing = true;
    let n = 0;
    lineEl.innerHTML = '<span class="ci-caret"></span>';
    clearInterval(typeTimer);
    typeTimer = setInterval(() => {
      n += 2; // ~2 chars / 24ms: brisk, still readable
      const shown = text.slice(0, n);
      lineEl.textContent = shown;
      if (n < text.length) {
        const c = document.createElement('span');
        c.className = 'ci-caret'; lineEl.appendChild(c);
      } else { clearInterval(typeTimer); typing = false; }
    }, 24);
  }

  function showScene(i) {
    sceneIdx = i; lineIdx = 0;
    const s = SCENES[i];
    sceneEls.forEach((el, k) => {
      el.classList.toggle('is-active', k === i);
      el.setAttribute('aria-hidden', k === i ? 'false' : 'true');
    });
    head.classList.remove('is-shown');
    panelNo.textContent = String(i + 1);
    kicker.innerHTML = s.kicker;
    title.innerHTML = s.title;
    place.textContent = s.place;
    requestAnimationFrame(() => requestAnimationFrame(() => head.classList.add('is-shown')));
    setProgress();
    showLine();
  }

  function next() {
    if (finished) return;
    if (typing) { // first press completes the line
      clearInterval(typeTimer); typing = false;
      lineEl.textContent = fullLine;
      return;
    }
    beat += 1;
    if (lineIdx + 1 < SCENES[sceneIdx].lines.length) {
      lineIdx += 1; setProgress(); showLine();
    } else if (sceneIdx + 1 < SCENES.length) {
      showScene(sceneIdx + 1);
    } else {
      finish('completed');
    }
  }

  function cleanup() {
    clearInterval(typeTimer);
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey, true);
    root.remove();
    if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true });
    active = null;
  }

  function finish(reason) {
    if (finished) return;
    finished = true;
    fill.style.width = '100%';
    root.classList.add('is-out');
    setTimeout(() => {
      cleanup();
      if (typeof onDone === 'function') onDone(reason);
    }, reduced ? 30 : 480);
  }

  function onClick(e) {
    if (skipBtn && e.target.closest('.ci-skip')) return; // handled below
    next();
  }
  function onKey(e) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
      e.preventDefault(); e.stopPropagation(); next();
    } else if (e.key === 'Escape' && allowSkip) {
      e.preventDefault(); e.stopPropagation(); finish('skipped');
    }
  }

  const handle = {
    next,
    skip: () => { if (allowSkip) finish('skipped'); },
    destroy: () => { if (!finished) { finished = true; cleanup(); } },
  };
  active = { handle };

  root.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey, true);
  if (skipBtn) skipBtn.addEventListener('click', e => {
    e.stopPropagation(); finish('skipped');
  });

  mount.appendChild(root);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.classList.add('is-in');
    root.focus({ preventScroll: true });
    showScene(0);
  }));

  return handle;
}

export default startIntro;
