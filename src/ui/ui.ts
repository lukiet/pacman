import { ANIMALS, type PhotoResult } from '../shared/types';
import type { Mode, ResultChoice, RoundResult, SaveStore, Sound, Ui } from '../shared/services';
import { svgDataUrl } from './art';
import { drawCover, toPng } from './cover';
import { el, img } from './dom';
import { createHud } from './hud';
import { ANIMAL_INFO, bestPhoto, CALLOUT, photoPose, RATING_LABEL } from './text';

const REVEAL_MS = 1800;
/** Stops a shutter press that was already on its way from dismissing a new screen. */
const GUARD_MS = 350;
const IGNORED_KEYS = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

export function createUi(root: HTMLElement, store: SaveStore, sound: Sound): Ui {
  sound.setMuted(store.get().muted);
  const unlock = (): void => sound.unlock();
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });

  const hud = createHud(root);

  function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
    const b = el('button', `sf-btn ${className}`, label);
    b.type = 'button';
    b.addEventListener('click', () => {
      sound.unlock();
      sound.play('click');
      onClick();
    });
    return b;
  }

  function muteButton(): HTMLButtonElement {
    const label = (): string => (sound.muted ? 'Sound: off' : 'Sound: on');
    const b = button(label(), () => {
      sound.setMuted(!sound.muted);
      store.setMuted(sound.muted);
      b.textContent = label();
    }, 'sf-quiet');
    return b;
  }

  /** A full-screen layer. While one is up the input layer ignores game controls. */
  function screen(name: string, label: string) {
    const node = el('div', `sf-screen sf-modal sf-${name}`);
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-label', label);
    const cleanups: (() => void)[] = [];
    root.append(node);
    return {
      node,
      onKey(handler: (e: KeyboardEvent) => void): void {
        window.addEventListener('keydown', handler);
        cleanups.push(() => window.removeEventListener('keydown', handler));
      },
      close(): void {
        cleanups.forEach((fn) => fn());
        node.remove();
      },
    };
  }

  function albumCards(): HTMLElement {
    const { album } = store.get();
    return el('ul', 'sf-album', ...ANIMALS.map((id) => {
      const shot = album[id];
      const info = ANIMAL_INFO[id];
      return el('li', shot ? '' : 'sf-locked',
        img(svgDataUrl(id, 'rest'), shot ? info.name : `${info.name}, not yet photographed`),
        el('div', '',
          el('h3', '', `${info.name} · ${info.swahili}`),
          el('p', 'sf-shot', shot ? `Best: ${RATING_LABEL[shot.rating]} · ${shot.score} pts` : 'Not photographed yet'),
          el('p', '', shot ? info.fact : 'Photograph it to unlock a field note.')));
    }));
  }

  function showMenu(): Promise<Mode> {
    hud.hide();
    return new Promise((resolve) => {
      const s = screen('menu', 'Main menu');
      const pick = (mode: Mode): void => { s.close(); resolve(mode); };
      let inAlbum = false;

      const home = (): void => {
        inAlbum = false;
        const { bestScore, album } = store.get();
        const mode = (m: Mode, part: string, name: string, blurb: string): HTMLButtonElement => {
          const b = button('', () => pick(m), 'sf-mode');
          b.append(el('small', '', part), el('strong', '', name), el('span', '', blurb),
            el('small', '', bestScore[m] ? `Best ${bestScore[m]}` : 'Not played yet'));
          return b;
        };
        const trails = mode('trails', 'Part 1', 'Trails', 'Maze paths through the bush');
        s.node.replaceChildren(el('div', 'sf-panel',
          el('header', 'sf-title',
            img(`${import.meta.env.BASE_URL}assets/explorer.png`, '', 'sf-explorer'),
            el('div', '', el('h1', '', 'Safari Adventure'), el('p', '', 'Snap the Big Five'))),
          el('div', 'sf-modes', trails, mode('park', 'Part 2', 'Open Park', 'Roam the open savanna')),
          el('ul', 'sf-howto',
            el('li', '', 'Photograph every target animal before sunset. Closer scores more.'),
            el('li', '', "Stay out of their sight too long and they charge. Tall grass hides you."),
            el('li', '', 'Move: arrows, WASD, swipe or thumb. Photo: Space or the big button. Pause: Esc or P.'),
            el('li', '', 'Trails: stand still with X, Shift or the middle button. The rhino only hears movement.')),
          el('div', 'sf-row',
            button(`Album ${Object.keys(album).length}/${ANIMALS.length}`, showAlbum, 'sf-quiet'),
            muteButton())));
        trails.focus({ preventScroll: true });
      };

      const showAlbum = (): void => {
        inAlbum = true;
        const back = button('Back', home);
        s.node.replaceChildren(el('div', 'sf-panel', el('h2', '', 'Photo album'), albumCards(),
          el('div', 'sf-actions', back)));
        s.node.scrollTop = 0;
        back.focus({ preventScroll: true });
      };

      s.onKey((e) => { if (inAlbum && e.code === 'Escape') home(); });
      home();
    });
  }

  function showPause(): Promise<'resume' | 'menu'> {
    return new Promise((resolve) => {
      const s = screen('pause', 'Paused');
      const done = (choice: 'resume' | 'menu'): void => { s.close(); resolve(choice); };
      const resume = button('Resume', () => done('resume'));
      s.node.append(el('div', 'sf-panel sf-small',
        el('h2', '', 'Paused'),
        el('p', '', 'Take a breath. The animals are waiting.'),
        resume, muteButton(), button('Menu', () => done('menu'), 'sf-quiet')));
      resume.focus({ preventScroll: true });
      s.onKey((e) => {
        if (e.repeat || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
        e.preventDefault();
        done('resume');
      });
    });
  }

  function showPhoto(photo: PhotoResult): Promise<void> {
    return new Promise((resolve) => {
      const s = screen('reveal', 'Your photo');
      const info = ANIMAL_INFO[photo.animal];
      const callout = CALLOUT[photo.rating];
      const animal = img(svgDataUrl(photo.animal, photoPose(photo)), info.name, 'sf-subject');
      animal.style.width = `${Math.round(Math.max(50, 96 - photo.distance * 9))}%`;
      const notes = [
        photo.facingCamera ? 'Looking at you' : '',
        photo.mood === 'resting' ? 'Resting' : photo.mood === 'charging' ? 'Charging' : '',
      ].filter(Boolean).join(' · ');
      s.node.append(
        el('figure', `sf-print sf-rating-${photo.rating}`,
          el('div', 'sf-picture', animal, el('span', `sf-stamp`, RATING_LABEL[photo.rating])),
          el('figcaption', '',
            el('strong', '', `${info.name} · ${info.swahili}`),
            el('span', 'sf-points', `+${photo.score}`),
            notes && el('span', 'sf-notes', notes))),
        el('p', 'sf-callout', callout.word, el('small', '', callout.meaning)),
        el('p', 'sf-hint', 'Tap or press a key'),
        el('div', 'sf-flash'));

      const openedAt = performance.now();
      let done = false;
      const dismiss = (): void => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        s.close();
        resolve();
      };
      const early = (): boolean => performance.now() - openedAt < GUARD_MS;
      const timer = setTimeout(dismiss, REVEAL_MS);
      s.node.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!early()) dismiss(); });
      s.onKey((e) => {
        if (IGNORED_KEYS.has(e.key)) return;
        e.preventDefault();
        if (!e.repeat && !early()) dismiss();
      });
    });
  }

  /** The cover image with Save and, where the browser can share files, Share. */
  function coverBlock(photo: PhotoResult, roundScore: number): HTMLElement {
    const frame = el('div', 'sf-cover');
    const actions = el('div', 'sf-row');
    void drawCover(photo, roundScore).then(async (canvas) => {
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Magazine cover of your best ${ANIMAL_INFO[photo.animal].name} photo`);
      frame.append(canvas);
      const blob = await toPng(canvas);
      if (!blob) return;
      const name = `safari-${photo.animal}-${photo.score}.png`;
      actions.append(button('Save picture', () => {
        const link = el('a');
        link.href = URL.createObjectURL(blob);
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      }, 'sf-quiet'));
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        actions.append(button('Share', () => {
          // Rejects when the player closes the share sheet; nothing to do then.
          navigator.share({ files: [file], title: 'Safari Adventure' }).catch(() => {});
        }, 'sf-quiet'));
      }
    });
    return el('div', 'sf-coverblock', frame, actions);
  }

  function showResults(result: RoundResult): Promise<ResultChoice> {
    return new Promise((resolve) => {
      const s = screen('results', 'Round results');
      const openedAt = performance.now();
      const choose = (choice: ResultChoice): void => {
        // A player still hammering the shutter must not skip the results.
        if (performance.now() - openedAt < GUARD_MS * 2) return;
        s.close();
        resolve(choice);
      };
      const best = bestPhoto(result.photos);
      const next = result.won && result.mode === 'trails';
      const primary = next
        ? button('Next safari', () => choose('next'))
        : button('One more safari', () => choose('again'));

      s.node.append(el('div', 'sf-panel sf-wide',
        el('header', '',
          el('p', 'sf-callout', result.won ? 'Hongera!' : 'Pole sana!',
            el('small', '', result.won ? 'Congratulations!' : 'So sorry!')),
          el('h2', '', result.won ? 'Safari complete' : 'Safari over'),
          el('p', 'sf-score', `${result.score} points`,
            result.newBest && el('span', 'sf-newbest', 'New best!'))),
        best ? coverBlock(best, result.score) : el('p', 'sf-empty', 'No photos this time. Creep closer and try again.'),
        result.photos.length > 0 && el('ul', 'sf-photos', ...result.photos.map((p) =>
          el('li', '',
            img(svgDataUrl(p.animal, photoPose(p)), ANIMAL_INFO[p.animal].name),
            el('span', '', RATING_LABEL[p.rating]),
            el('b', '', `${p.score}`)))),
        el('div', 'sf-actions',
          primary,
          next && button('One more safari', () => choose('again'), 'sf-quiet'),
          button('Menu', () => choose('menu'), 'sf-quiet'))));
      primary.focus({ preventScroll: true });
    });
  }

  return {
    showMenu,
    showHud: (data) => hud.show(data),
    hideHud: () => hud.hide(),
    showPause,
    showPhoto,
    showResults,
  };
}
