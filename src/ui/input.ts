import type { Dir, Vec } from '../shared/types';
import type { Input } from '../shared/services';
import { sceneryDataUrl } from './art';
import { el, img, PAUSE_EVENT, setRootClass } from './dom';

const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
};
const VECTORS: Record<Dir, Vec> = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};
const ARROWS: Record<Dir, string> = { up: '▲', down: '▼', left: '◀', right: '▶' };
const SWIPE_PX = 24;

const dominantDir = (x: number, y: number): Dir =>
  Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');

export function createInput(root: HTMLElement): Input {
  let pendingDir: Dir | null = null;
  let shutter = false;
  let pause = false;
  let stop = false;
  let fruit = false;
  let layout: 'dpad' | 'stick' | 'none' = 'none';
  const keys = new Set<string>();
  let padDir: Dir | null = null;
  let stick: Vec = { x: 0, y: 0 };
  let touch = window.matchMedia('(pointer: coarse)').matches;

  /** True while a menu, pause, reveal or results screen is up: keys then belong to the screen. */
  const blocked = (): boolean => root.querySelector('.sf-modal') !== null;

  /* ---- keyboard ---- */
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = KEY_DIRS[e.code];
    if (dir) keys.add(e.code);
    if (blocked()) return;
    if (dir) {
      e.preventDefault();
      if (!e.repeat) pendingDir = dir;
    } else if (e.code === 'KeyX' || e.key === 'Shift') {
      if (!e.repeat) stop = true;
    } else if (e.code === 'KeyF') {
      if (!e.repeat) fruit = true;
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) shutter = true;
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      if (!e.repeat) pause = true;
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  /* ---- losing focus: drop held keys and pause ---- */
  const interrupt = (): void => {
    keys.clear();
    if (layout !== 'none' || root.querySelector('.sf-hud:not([hidden])')) pause = !blocked();
  };
  window.addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
  window.addEventListener(PAUSE_EVENT, () => { if (!blocked()) pause = true; });

  /* ---- swipe on the canvas ---- */
  const swipes = new Map<number, Vec>();
  window.addEventListener('pointerdown', (e) => {
    if (e.target instanceof HTMLCanvasElement) swipes.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  window.addEventListener('pointermove', (e) => {
    const from = swipes.get(e.pointerId);
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.hypot(dx, dy) < SWIPE_PX) return;
    if (!blocked()) pendingDir = dominantDir(dx, dy);
    swipes.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const endSwipe = (e: PointerEvent): void => void swipes.delete(e.pointerId);
  window.addEventListener('pointerup', endSwipe);
  window.addEventListener('pointercancel', endSwipe);

  /* ---- on-screen controls ---- */
  /** Follows one finger from press to release, so two thumbs work independently. */
  function track(node: HTMLElement, move: (e: PointerEvent) => void, end: () => void): void {
    let active: number | null = null;
    node.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (active !== null) return;
      active = e.pointerId;
      try { node.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      move(e);
    });
    node.addEventListener('pointermove', (e) => { if (e.pointerId === active) move(e); });
    const stop = (e: PointerEvent): void => {
      if (e.pointerId !== active) return;
      active = null;
      end();
    };
    node.addEventListener('pointerup', stop);
    node.addEventListener('pointercancel', stop);
    node.addEventListener('lostpointercapture', stop);
  }

  const offset = (node: HTMLElement, e: PointerEvent): Vec => {
    const r = node.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * 2 - 1, y: (e.clientY - r.top) / r.height * 2 - 1 };
  };

  // D-pad: one surface, so a thumb can slide from one arrow to the next.
  const pad = el('div', 'sf-pad');
  pad.setAttribute('aria-label', 'Direction pad');
  const arrows = {} as Record<Dir, HTMLElement>;
  for (const dir of Object.keys(ARROWS) as Dir[]) {
    arrows[dir] = el('span', `sf-arrow sf-arrow-${dir}`, ARROWS[dir]);
    pad.append(arrows[dir]);
  }
  const halt = el('span', 'sf-arrow sf-halt', '■');
  halt.title = 'Stand still';
  pad.append(halt);
  const setPad = (dir: Dir | null): void => {
    if (dir === padDir) return;
    if (padDir) arrows[padDir].classList.remove('sf-on');
    padDir = dir;
    if (dir) {
      arrows[dir].classList.add('sf-on');
      if (!blocked()) pendingDir = dir;
    }
  };
  track(pad, (e) => {
    const o = offset(pad, e);
    // The middle button stops; sliding across it between arrows does not.
    if (Math.max(Math.abs(o.x), Math.abs(o.y)) < 1 / 3) {
      if (e.type !== 'pointerdown' || blocked()) return;
      setPad(null);
      pendingDir = null;
      stop = true;
      halt.classList.add('sf-on');
    } else {
      setPad(dominantDir(o.x, o.y));
    }
  }, () => {
    halt.classList.remove('sf-on');
    setPad(null);
  });

  const knob = el('span', 'sf-knob');
  const base = el('div', 'sf-stick', knob);
  base.setAttribute('aria-label', 'Thumb stick');
  const setStick = (x: number, y: number): void => {
    const len = Math.hypot(x, y);
    const k = len > 1 ? 1 / len : 1;
    stick = len < 0.18 ? { x: 0, y: 0 } : { x: x * k, y: y * k };
    knob.style.transform = `translate(${x * k * 44}px, ${y * k * 44}px)`;
  };
  track(base, (e) => {
    const o = offset(base, e);
    setStick(o.x * 1.3, o.y * 1.3);
    if ((stick.x || stick.y) && !blocked()) pendingDir = dominantDir(stick.x, stick.y);
  }, () => setStick(0, 0));

  const snap = el('button', 'sf-shutter', el('span', 'sf-shutter-ring'));
  snap.type = 'button';
  snap.setAttribute('aria-label', 'Take photo');
  track(snap, (e) => {
    if (e.type !== 'pointerdown') return;
    snap.classList.add('sf-on');
    if (!blocked()) shutter = true;
  }, () => snap.classList.remove('sf-on'));
  // Keyboard and screen reader activation arrives as a click with no pointer.
  snap.addEventListener('click', (e) => { if (e.detail === 0 && !blocked()) shutter = true; });

  const mango = el('button', 'sf-fruit', img(sceneryDataUrl('fruit'), ''), el('b', 'sf-fruitcount', '3'));
  mango.type = 'button';
  mango.setAttribute('aria-label', 'Throw a fruit');
  track(mango, (e) => {
    if (e.type !== 'pointerdown') return;
    mango.classList.add('sf-on');
    if (!blocked()) fruit = true;
  }, () => mango.classList.remove('sf-on'));
  mango.addEventListener('click', (e) => { if (e.detail === 0 && !blocked()) fruit = true; });

  const controls = el('div', 'sf-controls', pad, base, snap, mango);
  controls.addEventListener('contextmenu', (e) => e.preventDefault());
  root.append(controls);

  function render(): void {
    const show = touch && layout !== 'none';
    controls.hidden = !show;
    pad.hidden = layout !== 'dpad';
    base.hidden = layout !== 'stick';
    setRootClass('sf-has-controls', show);
  }
  // Laptops with touch screens: bring the controls up on the first real touch.
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !touch) { touch = true; render(); }
  });
  render();

  return {
    consumeDir() {
      const d = blocked() ? null : pendingDir;
      pendingDir = null;
      return d;
    },
    vector() {
      if (blocked()) return { x: 0, y: 0 };
      let x = stick.x;
      let y = stick.y;
      for (const code of keys) { x += VECTORS[KEY_DIRS[code]].x; y += VECTORS[KEY_DIRS[code]].y; }
      if (padDir) { x += VECTORS[padDir].x; y += VECTORS[padDir].y; }
      const len = Math.hypot(x, y);
      return len > 1 ? { x: x / len, y: y / len } : { x, y };
    },
    consumeShutter() {
      const s = shutter && !blocked();
      shutter = false;
      return s;
    },
    consumeFruit() {
      const f = fruit && !blocked();
      fruit = false;
      return f;
    },
    consumeStop() {
      const s = stop && !blocked();
      stop = false;
      return s;
    },
    consumePause() {
      const p = pause && !blocked();
      pause = false;
      return p;
    },
    setLayout(next) {
      if (next === layout) return;
      layout = next;
      setPad(null);
      setStick(0, 0);
      pendingDir = null;
      shutter = false;
      stop = false;
      fruit = false;
      render();
    },
  };
}
