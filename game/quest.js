// CELL 2027 — guided quest + HUD.
// Self-contained: no network, no assets, no dependencies. Pair with quest.css.
//
//   import { createQuest } from './quest.js';
//   const quest = createQuest({
//     onObjective: ({ step, total, objectiveText }) => {},
//     onComplete:  ({ rank, elapsedMs, mistakes }) => {},
//   });
//   quest.setPrompt('bricks');   // player is near an interactable: show [E]
//   quest.interact('bricks');    // player pressed E / clicked the hotspot
//   quest.state;                 // live state object
//   quest.objectiveText;         // current objective, always up to date
//
// Canonical interact ids: bricks, bunk, padlock, locker, terminal, keypad,
// postit. Common aliases (bench, cot, lock, evidence_locker, door, ...) are
// accepted too, so world/player code does not need to match names exactly.

export const QUEST_TOTAL = 6;
export const WIPE_ORDER = ['evidence.db', 'access.log', 'audit.log'];
export const EXIT_CODE = '2027';

export const QUEST_STEPS = [
  {
    stage: 'bricks', target: 'bricks', title: 'Loose bricks',
    objective: 'Search the loose bricks in the cell wall and take the nails.',
    kora: [
      'Earpiece check — I can hear you, Steve. One step at a time, I will guide you out.',
      'Old cells hide things. Check the loose bricks in the wall and take whatever is behind them.',
    ],
    hint: 'The loose bricks, Steve. Push one aside — someone hid tools there before you.',
  },
  {
    stage: 'craft', target: 'bunk', title: 'Craft lockpicks',
    objective: 'At the bunk, craft two tools: a flattened zigzag pick and an L-shaped tension wrench.',
    kora: [
      'Nails. Perfect. Now the bunk frame is your workbench.',
      'Bend one nail zigzag and hammer it flat, so it slides into the lock. Bend the second into an L — that lever holds tension.',
    ],
    hint: 'Go to the bunk and click HAMMER when the needle crosses the mint zone. Twice: pick first, then the L wrench.',
  },
  {
    stage: 'padlock', target: 'padlock', title: 'Pick the padlock',
    objective: 'Pick the cell padlock: apply tension with the L wrench, then set all 3 spring pins.',
    kora: [
      'Padlock time. L wrench in first — gentle tension, keep it turned.',
      'Then the zigzag pick pushes the spring pins up, one by one, until each one clicks. Three pins, Steve.',
    ],
    hint: 'Click APPLY TENSION first, then PUSH PIN each time the needle crosses the mint zone. Three clicks and you are out.',
  },
  {
    stage: 'locker', target: 'locker', title: 'Evidence locker',
    objective: 'Open the evidence locker and recover your USB toolkit.',
    kora: [
      'You are out of the cell. The station is distracted — move, but stay quiet.',
      'Your confiscated things are in the evidence locker. Without your USB toolkit, that terminal is a brick.',
    ],
    hint: 'Evidence locker, two doors down. Same cheap padlock — one clean pick, then take the USB.',
  },
  {
    stage: 'terminal', target: 'terminal', title: 'Wipe the terminal',
    objective: 'At the police terminal, delete in this exact order: evidence.db, then access.log, then audit.log.',
    kora: [
      'USB in. I am connected. Now we erase you — and leave no trace.',
      'Order matters: evidence.db first, then access.log, then audit.log. Any other order trips the audit alarm.',
    ],
    hint: 'Evidence first, then access.log, then audit.log. Read notes.txt if you want proof.',
  },
  {
    stage: 'keypad', target: 'keypad', title: 'Exit keypad',
    objective: 'Enter the 4-digit code on the main door keypad and walk out.',
    kora: [
      'Clean. No evidence, no logs, no trace. One door left.',
      'Four digits on the keypad. The clue was hiding in plain sight — think shift change.',
    ],
    hint: 'The post-it by the door: shift change 20:27. Four digits, no colon.',
  },
  {
    stage: 'escaped', target: null, title: 'Free',
    objective: 'Free. No trace left behind.',
    kora: ['Walk, Steve. Do not run. I will erase the last camera frame behind you.'],
    hint: 'You are already free.',
  },
];

const ALIASES = {
  brick: 'bricks', loose_bricks: 'bricks', loose_brick: 'bricks', wall: 'bricks', nails: 'bricks',
  bench: 'bunk', cot: 'bunk', bed: 'bunk', catre: 'bunk', workbench: 'bunk', craft: 'bunk', bunk_bench: 'bunk',
  lock: 'padlock', cell_padlock: 'padlock', cell_door: 'padlock', bars: 'padlock',
  evidence_locker: 'locker', evidence: 'locker', box: 'locker', effects: 'locker',
  police_terminal: 'terminal', computer: 'terminal', pc: 'terminal', usb: 'terminal',
  exit_keypad: 'keypad', door: 'keypad', main_door: 'keypad', exit: 'keypad', exit_door: 'keypad',
  post_it: 'postit', post: 'postit', note: 'postit', clue: 'postit',
};

const TARGET_LABELS = {
  bricks: 'Search the loose bricks',
  bunk: 'Craft lockpicks at the bunk',
  padlock: 'Pick the cell padlock',
  locker: 'Open the evidence locker',
  terminal: 'Use the police terminal',
  keypad: 'Use the exit keypad',
  postit: 'Read the post-it',
};

const LOCKED_LINES = {
  bunk: 'You need something to file first. Loose bricks, Steve — find the nails.',
  padlock: 'Bare hands will not open that. Craft your picks at the bunk first.',
  locker: 'The locker is beyond the bars. Padlock first, Steve.',
  terminal: 'Not yet. Cell first, then your USB from the evidence locker.',
  keypad: 'Leaving evidence behind is not an escape. Finish the current step first.',
};

const DONE_LINES = {
  bricks: 'Only dust left between the bricks.',
  bunk: 'Your picks are ready. No need to file anything else.',
  padlock: 'The cell door stands open.',
  locker: 'Your box is empty. Everything useful is on you.',
  terminal: 'Wiped clean. Nothing left to delete.',
  keypad: 'The door is open, Steve. Walk.',
};

function normalizeId(id) {
  const key = String(id == null ? '' : id).toLowerCase().trim().replace(/[\s-]+/g, '_');
  return ALIASES[key] || key;
}

function formatTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function rankFor(ms) {
  if (ms < 240000) return 'S — Ghost';
  if (ms < 420000) return 'A — Professional';
  if (ms < 600000) return 'B — Clean getaway';
  return 'C — Lucky, but free';
}

export function createQuest(options) {
  const opts = options || {};
  const onObjective = typeof opts.onObjective === 'function' ? opts.onObjective : null;
  const onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : null;
  const onDialogue = typeof opts.onDialogue === 'function' ? opts.onDialogue : null;
  const onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : null;
  const hasDom = typeof document !== 'undefined' && !!document.body;
  const useUi = hasDom && opts.ui !== false;
  const showMinimap = opts.minimap !== false;

  const state = {
    step: 0,                       // 0..5 playable steps, 6 = escaped
    stage: QUEST_STEPS[0].stage,
    objectiveText: QUEST_STEPS[0].objective,
    inventory: [{ id: 'earpiece', icon: '🎧', name: 'Invisible earpiece' }],
    flags: { nails: false, pick: false, wrench: false, padlockOpen: false, usb: false, wiped: false, clueSeen: false },
    craft: { hits: 0 },
    lock: { pins: 0, tension: false },
    lockerOpened: false,
    filesRemaining: WIPE_ORDER.slice(),
    deleted: [],
    code: '',
    mistakes: 0,
    hintsUsed: 0,
    started: false,
    startedAt: null,
    completedAt: null,
    elapsedMs: 0,
    rank: null,
    promptTarget: null,
    panel: null,                   // 'craft' | 'lock' | 'locker' | 'terminal' | 'keypad' | 'end' | null
    panelMessage: '',
    dialogue: '',
    dialogueLines: [],
  };

  let root = null, els = {}, needleTimer = null, clockTimer = null, speakTimer = null;
  let tensionLatch = false, tensionHeld = false;
  const needle = { pos: 0, dir: 1, speed: 55, zone: [62, 78], last: 0 };
  const NEEDLES = {
    craft: { speed: 52, zone: [62, 78] },
    lock: { speed: 68, zone: [44, 58] },
    locker: { speed: 58, zone: [52, 68] },
  };

  // ------------------------------------------------------------- callbacks
  function fire(fn, payload) {
    if (!fn) return;
    try { fn(payload); } catch (e) { if (typeof console !== 'undefined') console.error('[quest] callback error', e); }
  }
  function objectivePayload() {
    const s = QUEST_STEPS[state.step];
    return {
      step: state.step, total: QUEST_TOTAL, stage: s.stage, title: s.title,
      target: s.target, objectiveText: s.objective, state,
    };
  }
  function changed() { fire(onStateChange, state); }

  // -------------------------------------------------------------- dialogue
  function say(lines) {
    const list = (Array.isArray(lines) ? lines : [lines]).filter(Boolean);
    if (!list.length) return;
    state.dialogueLines = list;
    state.dialogue = list[list.length - 1];
    list.forEach((line) => fire(onDialogue, { who: 'KORA', text: line, state }));
    renderDialogue();
    if (els.kora) {
      els.kora.classList.add('q-speaking');
      clearTimeout(speakTimer);
      speakTimer = setTimeout(() => els.kora && els.kora.classList.remove('q-speaking'), 3200);
      if (speakTimer && speakTimer.unref) speakTimer.unref();
    }
    changed();
  }

  // ------------------------------------------------------------- inventory
  function addItem(id, icon, name) {
    if (!state.inventory.some((i) => i.id === id)) state.inventory.push({ id, icon, name });
    renderInventory();
  }
  function removeItem(id) {
    state.inventory = state.inventory.filter((i) => i.id !== id);
    renderInventory();
  }

  // ------------------------------------------------------------ step flow
  function advance(step, koraLines) {
    state.step = step;
    state.stage = QUEST_STEPS[step].stage;
    state.objectiveText = QUEST_STEPS[step].objective;
    renderObjective(true);
    renderMinimap();
    fire(onObjective, objectivePayload());
    say(koraLines || QUEST_STEPS[step].kora);
    changed();
  }

  function result(ok, action, message) {
    return { ok, action, message: message || '', step: state.step, stage: state.stage, objectiveText: state.objectiveText, state };
  }

  function locked(id) {
    const line = LOCKED_LINES[id] || QUEST_STEPS[state.step].hint;
    say([line, 'Current objective: ' + state.objectiveText]);
    return result(false, 'locked', line);
  }
  function alreadyDone(id) {
    const line = DONE_LINES[id] || 'Nothing more to do here.';
    say(line);
    return result(false, 'already-done', line);
  }

  function interact(rawId) {
    const id = normalizeId(rawId);
    if (!TARGET_LABELS[id]) {
      if (typeof console !== 'undefined') console.warn('[quest] unknown interact id:', rawId);
      return result(false, 'unknown', 'Unknown interactable: ' + rawId);
    }
    if (!state.started) start();
    if (state.step >= 6) return alreadyDone(id);

    if (id === 'postit') {
      state.flags.clueSeen = true;
      say(state.step >= 5
        ? 'Post-it, in plain sight: "shift change 20:27". Four digits, no colon. You know what to do.'
        : 'Post-it on the wall: "shift change 20:27 — don\'t forget!" Remember that time, Steve. It will matter at the door.');
      renderPanel();
      changed();
      return result(true, 'clue', 'Shift change 20:27.');
    }

    switch (state.step) {
      case 0:
        if (id !== 'bricks') return locked(id);
        state.flags.nails = true;
        addItem('nails', '🔩', 'Nails (3 sizes)');
        addItem('wire', '🧵', 'Bent wire');
        advance(1, [
          'Three nails and a length of wire, hidden between the bricks. Someone planned this before you.',
          'Now the bunk. Bend one nail zigzag and hammer it flat — that is your pick. Bend the second into an L for tension.',
        ]);
        return result(true, 'nails', 'Nails and wire recovered.');
      case 1:
        if (id === 'bricks') return alreadyDone(id);
        if (id !== 'bunk') return locked(id);
        openPanel('craft', 'Stop the needle in the mint zone. First the zigzag pick, then the L wrench.');
        say('Workbench rules: click HAMMER IT FLAT when the needle crosses the mint zone. Zigzag pick first, L wrench second.');
        return result(true, 'open-craft', 'Crafting at the bunk.');
      case 2:
        if (id === 'bricks' || id === 'bunk') return alreadyDone(id);
        if (id !== 'padlock') return locked(id);
        state.lock.pins = 0;
        setTension(false);
        openPanel('lock', 'Apply tension with the L wrench, then push each pin in the mint zone.');
        say('L wrench in first — click APPLY TENSION and keep it turned. Then PUSH PIN in the mint zone, three times.');
        return result(true, 'open-lock', 'Picking the cell padlock.');
      case 3:
        if (id !== 'locker') return (id === 'terminal' || id === 'keypad') ? locked(id) : alreadyDone(id);
        if (state.lockerOpened) return completeLocker();
        openPanel('locker', 'Same cheap padlock as your cell. One clean pick in the mint zone.');
        say('STEVE — PERSONAL EFFECTS. That is your box. One clean pick, Steve.');
        return result(true, 'open-locker', 'Picking the evidence locker.');
      case 4:
        if (id !== 'terminal') return id === 'keypad' ? locked(id) : alreadyDone(id);
        openPanel('terminal', 'Delete in order: evidence.db → access.log → audit.log.');
        say('USB mounted, skills online: recon, logs, wipe. Delete evidence.db, then access.log, then audit.log — in that order.');
        return result(true, 'open-terminal', 'At the police terminal.');
      case 5:
        if (id !== 'keypad') return alreadyDone(id);
        state.code = '';
        openPanel('keypad', state.flags.clueSeen
          ? 'Four digits. Shift change, no colon.'
          : 'Four digits. Someone left a clue in plain sight — check the post-it.');
        say('Main door keypad. Four digits, Steve. Think shift change.');
        return result(true, 'open-keypad', 'At the exit keypad.');
      default:
        return alreadyDone(id);
    }
  }

  // ------------------------------------------------------------- minigames
  function openPanel(kind, message) {
    state.panel = kind;
    state.panelMessage = message || '';
    const cfg = NEEDLES[kind];
    if (cfg) {
      needle.pos = 0; needle.dir = 1; needle.speed = cfg.speed; needle.zone = cfg.zone.slice();
      startNeedle();
    } else stopNeedle();
    renderPanel();
    changed();
  }
  function closePanel() {
    state.panel = null;
    state.panelMessage = '';
    stopNeedle();
    setTension(false);
    renderPanel();
    changed();
  }
  function startNeedle() {
    stopNeedle();
    needle.last = Date.now();
    needleTimer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.05, (now - needle.last) / 1000);
      needle.last = now;
      needle.pos += needle.dir * needle.speed * dt;
      if (needle.pos >= 100) { needle.pos = 100; needle.dir = -1; }
      if (needle.pos <= 0) { needle.pos = 0; needle.dir = 1; }
      if (els.needle) els.needle.style.left = needle.pos + '%';
    }, 16);
    if (needleTimer && needleTimer.unref) needleTimer.unref();
  }
  function stopNeedle() { if (needleTimer) { clearInterval(needleTimer); needleTimer = null; } }

  function setTension(on) {
    tensionLatch = !!on;
    state.lock.tension = tensionLatch || tensionHeld;
    if (els.tensionBtn) {
      els.tensionBtn.classList.toggle('q-on', state.lock.tension);
      els.tensionBtn.textContent = state.lock.tension ? 'TENSION ON — L WRENCH TURNED ↻' : 'APPLY TENSION (L WRENCH)';
    }
    if (els.tensionMeter) els.tensionMeter.style.width = state.lock.tension ? '72%' : '0%';
  }

  function miss(line) {
    state.mistakes++;
    state.panelMessage = line;
    say(line);
    renderPanel(true);
    changed();
    return result(false, 'miss', line);
  }

  function hit() { return hitAt(needle.pos); }
  function hitAt(pos) {
    const kind = state.panel;
    if (!kind || !NEEDLES[kind]) return result(false, 'no-minigame', 'No timing minigame is open.');
    needle.pos = Math.max(0, Math.min(100, Number(pos) || 0));
    const inZone = needle.pos >= needle.zone[0] && needle.pos <= needle.zone[1];

    if (kind === 'craft') {
      if (!inZone) return miss('The nail screeches — too loud. Aim for the mint zone, Steve.');
      state.craft.hits++;
      if (state.craft.hits === 1) {
        state.flags.pick = true;
        state.panelMessage = 'Zigzag pick bent and hammered flat. One more: bend the second nail into an L.';
        say('Flat zigzag pick — that slides into the lock. Now the L wrench: one more clean hit.');
        renderPanel();
        changed();
        return result(true, 'craft-pick', state.panelMessage);
      }
      state.flags.wrench = true;
      removeItem('nails'); removeItem('wire');
      addItem('pick', '🗝️', 'Zigzag pick (flattened)');
      addItem('wrench', '⌐', 'L tension wrench');
      closePanel();
      advance(2, [
        'Tension wrench plus zigzag pick. Textbook, Steve.',
        'Padlock next: L wrench holds tension, pick sets the three spring pins. One click at a time.',
      ]);
      return result(true, 'craft-complete', 'Lockpicks crafted.');
    }

    if (kind === 'lock') {
      if (!state.lock.tension) {
        state.panelMessage = 'No tension, no click. Apply the L wrench first, then push the pin.';
        say('Tension first, Steve. Click APPLY TENSION — the L wrench keeps the lock turned while you pick.');
        renderPanel(true);
        return result(false, 'no-tension', state.panelMessage);
      }
      if (!inZone) return miss('A pin slips back. Steady — mint zone only, keep the tension on.');
      state.lock.pins++;
      if (state.lock.pins < 3) {
        state.panelMessage = 'Click. Pin ' + state.lock.pins + ' of 3 set. Keep the tension, next pin.';
        say('Click. Pin ' + state.lock.pins + ' set. ' + (3 - state.lock.pins) + ' to go.');
        renderPanel();
        changed();
        return result(true, 'pin', state.panelMessage);
      }
      state.flags.padlockOpen = true;
      closePanel();
      advance(3, [
        'CLICK. Padlock open — and upstairs an alarm pulls every officer away. Move, Steve.',
        'Evidence locker, two doors down. Your USB toolkit is in your box. Without it, no wipe.',
      ]);
      return result(true, 'padlock-open', 'Cell padlock picked.');
    }

    // locker: one clean pick
    if (!inZone) return miss('The pick slips. Easy, Steve — mint zone.');
    state.lockerOpened = true;
    state.panelMessage = 'Box open: phone, USB cable, transit card — and your Kora USB toolkit.';
    say('Box open. Take everything, especially the USB toolkit.');
    stopNeedle();
    renderPanel();
    changed();
    return result(true, 'locker-open', state.panelMessage);
  }

  function completeLocker() {
    if (state.step !== 3 || !state.lockerOpened) return result(false, 'locked', 'Open the locker box first.');
    state.flags.usb = true;
    addItem('phone', '📱', 'Phone');
    addItem('cable', '🔌', 'USB cable');
    addItem('usb', '💾', 'Kora USB toolkit');
    addItem('transit', '🪪', 'Transit card');
    closePanel();
    advance(4, [
      'Got your life back in a plastic box. The phone is for tools — I live in your ear.',
      'Now the police terminal. Delete evidence.db, then access.log, then audit.log. In that order, Steve.',
    ]);
    return result(true, 'usb-recovered', 'USB toolkit recovered.');
  }

  function deleteFile(name) {
    if (state.step !== 4) return locked('terminal');
    const file = String(name || '').trim();
    if (!WIPE_ORDER.includes(file)) {
      state.panelMessage = file + ': no such file. The targets are evidence.db, access.log, audit.log.';
      renderPanel(true);
      return result(false, 'no-file', state.panelMessage);
    }
    if (!state.filesRemaining.includes(file)) {
      state.panelMessage = file + ' is already deleted.';
      renderPanel();
      return result(false, 'already-deleted', state.panelMessage);
    }
    const next = WIPE_ORDER.find((f) => state.filesRemaining.includes(f));
    if (file !== next) {
      state.mistakes++;
      state.panelMessage = 'AUDIT ALARM RISK: wrong order. ' + next + ' must go first.';
      say('Stop. Wrong order trips the audit alarm. ' + next + ' first, Steve.');
      renderPanel(true);
      changed();
      return result(false, 'wrong-order', state.panelMessage);
    }
    state.filesRemaining = state.filesRemaining.filter((f) => f !== file);
    state.deleted.push(file);
    if (state.filesRemaining.length) {
      state.panelMessage = 'Deleted ' + file + '. Next: ' + state.filesRemaining[0] + '.';
      say(file + ' gone. Next: ' + state.filesRemaining[0] + '.');
      renderPanel();
      changed();
      return result(true, 'deleted', state.panelMessage);
    }
    state.flags.wiped = true;
    closePanel();
    advance(5, [
      'Evidence gone. Logs gone. No trace, Steve.',
      'Main door keypad: four digits. The post-it said shift change 20:27 — no colon.',
    ]);
    return result(true, 'wiped', 'Terminal wiped clean.');
  }

  function enterDigit(d) {
    if (state.step !== 5) return locked('keypad');
    const key = String(d);
    if (key === 'C') state.code = '';
    else if (key === '⌫' || key === 'Backspace') state.code = state.code.slice(0, -1);
    else if (/^[0-9]$/.test(key) && state.code.length < 4) state.code += key;
    else return result(false, 'bad-key', 'Keypad takes four digits.');
    state.panelMessage = state.code.length < 4 ? 'Enter the 4-digit code.' : state.panelMessage;
    renderPanel();
    changed();
    if (state.code.length === 4) return submitCode(state.code);
    return result(true, 'digit', state.code);
  }

  function submitCode(code) {
    if (state.step !== 5) return locked('keypad');
    const entered = String(code == null ? state.code : code);
    if (entered !== EXIT_CODE) {
      state.mistakes++;
      state.code = '';
      state.panelMessage = 'Wrong code. The clue is in plain sight — shift change, four digits.';
      say('Wrong code. Breathe. The post-it, Steve: shift change 20:27.');
      renderPanel(true);
      changed();
      return result(false, 'wrong-code', state.panelMessage);
    }
    state.code = entered;
    state.completedAt = Date.now();
    state.elapsedMs = state.startedAt ? state.completedAt - state.startedAt : 0;
    state.rank = rankFor(state.elapsedMs);
    state.step = 6;
    state.stage = QUEST_STEPS[6].stage;
    state.objectiveText = QUEST_STEPS[6].objective;
    renderObjective(true);
    renderMinimap();
    fire(onObjective, objectivePayload());
    say([
      'Door open. Walk into the rain, Steve — do not run.',
      'No evidence, no logs, no trace. Rank ' + state.rank + ', time ' + formatTime(state.elapsedMs) + '.',
    ]);
    openPanel('end', '');
    fire(onComplete, { rank: state.rank, elapsedMs: state.elapsedMs, timeText: formatTime(state.elapsedMs), mistakes: state.mistakes, state });
    changed();
    return result(true, 'escaped', 'Escaped. Rank ' + state.rank + '.');
  }

  function hint() {
    state.hintsUsed++;
    const line = QUEST_STEPS[Math.min(state.step, 5)].hint;
    say(line);
    changed();
    return line;
  }

  // ---------------------------------------------------------------- prompt
  function setPrompt(rawId, label) {
    if (rawId == null) return clearPrompt();
    const id = normalizeId(rawId);
    state.promptTarget = TARGET_LABELS[id] ? id : null;
    if (els.prompt) {
      if (state.promptTarget) {
        els.promptLabel.textContent = label || TARGET_LABELS[id];
        els.prompt.hidden = false;
      } else els.prompt.hidden = true;
    }
    changed();
    return state.promptTarget;
  }
  function clearPrompt() {
    state.promptTarget = null;
    if (els.prompt) els.prompt.hidden = true;
    changed();
  }

  // ------------------------------------------------------------------ HUD
  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function buildDom() {
    root = el(
      '<div class="q-root">' +
        '<section class="q-objective" aria-live="polite">' +
          '<div class="q-objective-top"><span class="q-objective-tag">OBJECTIVE</span>' +
          '<span class="q-step" data-q="step"></span><span class="q-clock" data-q="clock">00:00</span></div>' +
          '<div class="q-objective-text" data-q="objective"></div>' +
          '<div class="q-progress" data-q="progress"></div>' +
        '</section>' +
        (showMinimap
          ? '<aside class="q-minimap" data-q="minimap" aria-label="Minimap">' +
              '<div class="q-minimap-title">BLOCK C</div><div class="q-map-track">' +
              ['CELL', 'LOCKER', 'TERMINAL', 'EXIT'].map((n, i) =>
                '<span class="q-map-node" data-node="' + i + '"><i></i>' + n + '</span>').join('<span class="q-map-line"></span>') +
              '</div></aside>'
          : '') +
        '<section class="q-kora" data-q="kora" aria-live="polite">' +
          '<div class="q-kora-head"><span class="q-avatar">K</span>' +
          '<span class="q-kora-name">KORA<small>EARPIECE // AI COPILOT</small></span>' +
          '<span class="q-wave">' + '<i></i>'.repeat(14) + '</span>' +
          '<button type="button" class="q-hint-btn" data-act="hint">ASK KORA (H)</button></div>' +
          '<div class="q-dialogue" data-q="dialogue"></div>' +
        '</section>' +
        '<section class="q-inventory" aria-label="Inventory"><span class="q-inv-label">INVENTORY</span>' +
          '<div class="q-slots" data-q="slots"></div></section>' +
        '<div class="q-prompt" data-q="prompt" hidden><kbd>E</kbd><span data-q="promptLabel"></span></div>' +
        '<div class="q-modal" data-q="modal" hidden><div class="q-card" role="dialog" aria-modal="true" data-q="card"></div></div>' +
      '</div>'
    );
    (opts.mount || document.body).appendChild(root);
    els = {
      objective: root.querySelector('[data-q="objective"]'),
      objectiveBox: root.querySelector('.q-objective'),
      step: root.querySelector('[data-q="step"]'),
      clock: root.querySelector('[data-q="clock"]'),
      progress: root.querySelector('[data-q="progress"]'),
      minimap: root.querySelector('[data-q="minimap"]'),
      kora: root.querySelector('[data-q="kora"]'),
      dialogue: root.querySelector('[data-q="dialogue"]'),
      slots: root.querySelector('[data-q="slots"]'),
      prompt: root.querySelector('[data-q="prompt"]'),
      promptLabel: root.querySelector('[data-q="promptLabel"]'),
      modal: root.querySelector('[data-q="modal"]'),
      card: root.querySelector('[data-q="card"]'),
      needle: null, tensionBtn: null, tensionMeter: null,
    };
    root.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
  }

  function onClick(e) {
    const btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn || !root.contains(btn)) return;
    const act = btn.getAttribute('data-act');
    if (act === 'hint') hint();
    else if (act === 'close') closePanel();
    else if (act === 'hit') hit();
    else if (act === 'tension') setTension(!tensionLatch);
    else if (act === 'take-locker') completeLocker();
    else if (act === 'delete-file') deleteFile(btn.getAttribute('data-file'));
    else if (act === 'read-notes') {
      state.panelMessage = 'IT note: wipe order = evidence.db → access.log → audit.log. Any other order trips the audit alarm.';
      say('Their own note confirms it: evidence, access, audit. In that order.');
      renderPanel();
    } else if (act === 'key') enterDigit(btn.getAttribute('data-key'));
    else if (act === 'restart') {
      if (typeof opts.onRestart === 'function') opts.onRestart();
      else closePanel();
    }
  }

  function onKeyDown(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (state.panel) {
      if (e.key === 'Escape' && state.panel !== 'end') { closePanel(); return; }
      if (e.key === ' ' && NEEDLES[state.panel]) { e.preventDefault(); if (!e.repeat) hit(); return; }
      if (key === 't' && state.panel === 'lock' && !e.repeat) { tensionHeld = true; setTension(tensionLatch); return; }
      if (state.panel === 'keypad') {
        if (/^[0-9]$/.test(e.key)) enterDigit(e.key);
        else if (e.key === 'Backspace') enterDigit('⌫');
      }
      return;
    }
    if (key === 'e' && state.promptTarget && !e.repeat) interact(state.promptTarget);
    else if (key === 'h' && !e.repeat) hint();
    else if (key === 'm' && els.minimap && !e.repeat) els.minimap.hidden = !els.minimap.hidden;
  }
  function onKeyUp(e) {
    if (e.key.toLowerCase() === 't' && tensionHeld) { tensionHeld = false; setTension(tensionLatch); }
  }

  function renderObjective(pulse) {
    if (!root) return;
    els.objective.textContent = state.objectiveText;
    els.step.textContent = state.step >= 6 ? 'ESCAPED' : 'STEP ' + (state.step + 1) + ' / ' + QUEST_TOTAL;
    els.progress.innerHTML = '';
    for (let i = 0; i < QUEST_TOTAL; i++) {
      const d = document.createElement('i');
      d.className = i < state.step ? 'q-done' : i === state.step ? 'q-now' : '';
      els.progress.appendChild(d);
    }
    if (pulse) {
      els.objectiveBox.classList.remove('q-pulse');
      void els.objectiveBox.offsetWidth;
      els.objectiveBox.classList.add('q-pulse');
    }
  }
  function renderDialogue() {
    if (!root) return;
    els.dialogue.innerHTML = '';
    state.dialogueLines.forEach((line) => {
      const p = document.createElement('p');
      p.textContent = line;
      els.dialogue.appendChild(p);
    });
  }
  function renderInventory() {
    if (!root) return;
    els.slots.innerHTML = '';
    const total = Math.max(8, state.inventory.length);
    for (let i = 0; i < total; i++) {
      const item = state.inventory[i];
      const slot = document.createElement('div');
      slot.className = 'q-slot' + (item ? ' q-filled' : ' q-empty');
      const icon = document.createElement('span');
      icon.className = 'q-slot-icon';
      icon.textContent = item ? item.icon : '＋';
      slot.appendChild(icon);
      slot.appendChild(document.createTextNode(item ? item.name : 'EMPTY'));
      els.slots.appendChild(slot);
    }
  }
  function renderMinimap() {
    if (!root || !els.minimap) return;
    const active = state.step <= 2 ? 0 : state.step === 3 ? 1 : state.step === 4 ? 2 : 3;
    els.minimap.querySelectorAll('.q-map-node').forEach((node, i) => {
      node.classList.toggle('q-here', i === active);
      node.classList.toggle('q-cleared', i < active || state.step >= 6);
    });
  }
  function renderClock() {
    if (!root || !state.startedAt) return;
    const ms = (state.completedAt || Date.now()) - state.startedAt;
    state.elapsedMs = ms;
    els.clock.textContent = formatTime(ms);
  }

  function needleBar(kind) {
    const z = NEEDLES[kind].zone;
    return '<div class="q-bar"><div class="q-zone" style="left:' + z[0] + '%;width:' + (z[1] - z[0]) + '%"></div>' +
      '<div class="q-needle" data-q="needle" style="left:' + needle.pos + '%"></div></div>';
  }
  function panelShell(tag, title, body, actions) {
    return '<div class="q-panel-tag">' + tag + '</div><h2>' + title + '</h2>' + body +
      '<p class="q-panel-msg">' + state.panelMessage + '</p><div class="q-actions">' + actions + '</div>';
  }

  function renderPanel(shake) {
    if (!root) return;
    if (!state.panel) { els.modal.hidden = true; els.card.innerHTML = ''; els.needle = null; return; }
    els.modal.hidden = false;
    const kind = state.panel;
    if (kind === 'craft') {
      const pickDone = state.craft.hits >= 1;
      els.card.innerHTML = panelShell('ZOOM // BUNK FRAME — WORKBENCH', 'Craft your lockpicks',
        '<div class="q-craft-grid">' +
          '<div class="q-tool' + (pickDone ? ' q-tool-done' : '') + '"><b>1 · THE PICK ' + (pickDone ? '✓' : '') + '</b>' +
            '<svg viewBox="0 0 300 70"><path d="M8 28 H58 M8 18 v20" stroke="#c7d6e2" stroke-width="6" stroke-linecap="round" fill="none"/>' +
            '<text x="8" y="56" fill="#9fb8b5" font-size="12">nail</text>' +
            '<path d="M92 28 l16 -14 l16 28 l16 -28 l16 14 H196" stroke="#2EE6C8" stroke-width="6" fill="none" stroke-linecap="round"/>' +
            '<text x="92" y="56" fill="#9fb8b5" font-size="12">bend it zigzag</text>' +
            '<path d="M222 28 l11 -7 l11 14 l11 -14 l11 7 H296" stroke="#8B5CF6" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
            '<text x="218" y="56" fill="#9fb8b5" font-size="12">hammer flat</text></svg>' +
            '<span>Flat, so it slides into the lock and pushes the pins.</span></div>' +
          '<div class="q-tool"><b>2 · THE L TENSION WRENCH</b>' +
            '<svg viewBox="0 0 300 70"><path d="M8 28 H66 M8 18 v20" stroke="#c7d6e2" stroke-width="6" stroke-linecap="round" fill="none"/>' +
            '<text x="8" y="56" fill="#9fb8b5" font-size="12">second nail</text>' +
            '<path d="M140 12 V42 H228" stroke="#FF2E88" stroke-width="7" fill="none" stroke-linecap="round"/>' +
            '<text x="140" y="62" fill="#9fb8b5" font-size="12">bend it in an L. Done.</text></svg>' +
            '<span>The L lever turns the lock while the pick works.</span></div>' +
        '</div>' + needleBar('craft'),
        '<button type="button" class="q-primary" data-act="hit">HAMMER IT FLAT! (' + state.craft.hits + '/2)</button>' +
        '<button type="button" data-act="close">Step back (Esc)</button>');
    } else if (kind === 'lock') {
      const pins = [0, 1, 2].map((i) =>
        '<span class="q-pin' + (i < state.lock.pins ? ' q-pin-set' : '') + '">' + (i < state.lock.pins ? '●' : '○') + '</span>').join('');
      els.card.innerHTML = panelShell('ZOOM // CELL PADLOCK — 3 SPRING PINS', 'Pick the cell padlock',
        '<p class="q-how"><b>1.</b> Apply tension with the L wrench and keep it on. ' +
        '<b>2.</b> Push each pin when the needle crosses the mint zone. <b>3.</b> Three clicks open the lock.</p>' +
        '<div class="q-pins">' + pins + '<small>' + state.lock.pins + ' / 3 PINS SET</small></div>' +
        '<div class="q-tension"><span>TENSION</span><div class="q-tension-track"><i data-q="tensionMeter"></i></div></div>' +
        needleBar('lock'),
        '<button type="button" data-act="tension" data-q="tensionBtn">APPLY TENSION (L WRENCH)</button>' +
        '<button type="button" class="q-primary" data-act="hit">PUSH PIN ↑ (Space)</button>' +
        '<button type="button" data-act="close">Step back (Esc)</button>');
    } else if (kind === 'locker') {
      els.card.innerHTML = state.lockerOpened
        ? panelShell('ZOOM // EVIDENCE LOCKER — PERSONAL EFFECTS', 'Your box is open',
            '<div class="q-loot"><span>📱 Phone</span><span>🔌 USB cable</span>' +
            '<span class="q-loot-key">💾 Kora USB toolkit</span><span>🪪 Transit card</span></div>',
            '<button type="button" class="q-primary" data-act="take-locker">TAKE EVERYTHING</button>')
        : panelShell('ZOOM // EVIDENCE LOCKER — PERSONAL EFFECTS', 'Pick your evidence box',
            '<p class="q-how">One label reads <b>STEVE — PERSONAL EFFECTS</b>. Same cheap padlock as the cell. ' +
            'Your USB toolkit is inside. One clean pick in the mint zone.</p>' + needleBar('locker'),
            '<button type="button" class="q-primary" data-act="hit">PICK THE BOX LOCK (Space)</button>' +
            '<button type="button" data-act="close">Step back (Esc)</button>');
    } else if (kind === 'terminal') {
      const rows = WIPE_ORDER.map((f, i) => {
        const gone = !state.filesRemaining.includes(f);
        const isNext = state.filesRemaining[0] === f;
        return '<div class="q-file' + (gone ? ' q-file-gone' : '') + (isNext ? ' q-file-next' : '') + '">' +
          '<span class="q-file-order">' + (i + 1) + '</span><code>' + f + '</code>' +
          (gone ? '<span class="q-file-state">DELETED ✓</span>'
                : '<button type="button" data-act="delete-file" data-file="' + f + '">DELETE</button>') + '</div>';
      }).join('');
      els.card.innerHTML = panelShell('ZOOM // POLICE TERMINAL — KORA USB MOUNTED', 'Wipe the evidence',
        '<p class="q-how">Kora skills online: <b>recon · logs · wipe</b>. Delete in the numbered order — ' +
        'any other order trips the audit alarm.</p><div class="q-files">' + rows + '</div>',
        '<button type="button" data-act="read-notes">READ notes.txt</button>' +
        '<button type="button" data-act="close">Step away (Esc)</button>');
    } else if (kind === 'keypad') {
      const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '⌫'].map((k) =>
        '<button type="button" data-act="key" data-key="' + k + '">' + k + '</button>').join('');
      els.card.innerHTML = panelShell('ZOOM // MAIN DOOR — EXIT KEYPAD', 'Enter the exit code',
        '<div class="q-code">' + (state.code + '____').slice(0, 4).split('').join(' ') + '</div>' +
        '<div class="q-pad">' + keys + '</div>',
        '<button type="button" data-act="close">Step back (Esc)</button>');
    } else if (kind === 'end') {
      els.card.innerHTML =
        '<div class="q-panel-tag">CELL 2027 // ESCAPE COMPLETE</div>' +
        '<div class="q-free">FREE<span>.</span></div>' +
        '<p class="q-how">Steve walks into the rain. Kora erases the last camera frame.<br>' +
        'No evidence, no logs, no trace.</p>' +
        '<div class="q-rank"><small>RANK</small><b>' + state.rank + '</b>' +
        '<span>TIME ' + formatTime(state.elapsedMs) + ' · MISTAKES ' + state.mistakes + '</span></div>' +
        '<div class="q-actions q-actions-center"><button type="button" class="q-primary" data-act="restart">' +
        (typeof opts.onRestart === 'function' ? 'PLAY AGAIN' : 'CLOSE') + '</button></div>';
    }
    els.needle = els.card.querySelector('[data-q="needle"]');
    els.tensionBtn = els.card.querySelector('[data-q="tensionBtn"]');
    els.tensionMeter = els.card.querySelector('[data-q="tensionMeter"]');
    if (kind === 'lock') setTension(tensionLatch);
    if (shake) {
      els.card.classList.remove('q-shake');
      void els.card.offsetWidth;
      els.card.classList.add('q-shake');
    }
    const primary = els.card.querySelector('.q-primary') || els.card.querySelector('button');
    if (primary && document.activeElement && !els.card.contains(document.activeElement)) primary.focus();
  }

  // -------------------------------------------------------------- lifecycle
  function start() {
    if (state.started) return api;
    state.started = true;
    state.startedAt = typeof opts.startedAt === 'number' ? opts.startedAt : Date.now();
    if (root) root.hidden = false;
    renderObjective(false);
    renderInventory();
    renderMinimap();
    renderClock();
    fire(onObjective, objectivePayload());
    say(QUEST_STEPS[0].kora);
    changed();
    return api;
  }

  function destroy() {
    stopNeedle();
    if (clockTimer) clearInterval(clockTimer);
    clearTimeout(speakTimer);
    if (root) {
      root.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      root.remove();
      root = null;
    }
  }

  const api = {
    interact,
    state,
    get objectiveText() { return state.objectiveText; },
    get step() { return state.step; },
    // Extra integration helpers (the three above are the required API):
    start, destroy, hint, setPrompt, clearPrompt, closePanel,
    hit, hitAt, setTension, deleteFile, enterDigit, submitCode,
    takeLocker: completeLocker,
  };

  if (useUi) {
    buildDom();
    renderObjective(false);
    renderInventory();
    renderMinimap();
    clockTimer = setInterval(renderClock, 500);
    if (clockTimer && clockTimer.unref) clockTimer.unref();
  }
  if (opts.autoStart !== false) start();
  else if (root) root.hidden = true;

  return api;
}

export default createQuest;
if (typeof globalThis !== 'undefined') globalThis.createQuest = createQuest;
