import { PARKS } from '../core/config';
import type { Leaderboard } from '../online';
import type { PhotoResult } from '../shared/types';
import type { ResultChoice, RoundResult, SaveStore, Sound, Ui } from '../shared/services';
import { svgDataUrl } from './art';
import { drawCover, toPng } from './cover';
import { el, img } from './dom';
import { createHud } from './hud';
import { createMenu } from './menu';
import { ANIMAL_INFO, bestPhoto, CALLOUT, photoPose, RATING_LABEL } from './text';

const REVEAL_MS = 1800;
/** Stops a shutter press that was already on its way from dismissing a new screen. */
const GUARD_MS = 350;
const IGNORED_KEYS = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

export function createUi(root: HTMLElement, store: SaveStore, sound: Sound, leaderboard: Leaderboard): Ui {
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

  const showMenu = createMenu({ button, muteButton, screen }, store, sound, leaderboard);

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
        photo.mood === 'resting' ? 'Resting' : photo.mood === 'charging' ? 'Charging' :
          photo.mood === 'eating' ? 'Snacking' : photo.mood === 'drinking' ? 'Drinking' : '',
        photo.combo ? `Combo x${photo.combo}` : '',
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

  /** Sends the score in the background; the results never wait for it. */
  function rankLine(result: RoundResult): HTMLElement {
    const line = el('p', 'sf-rank');
    line.setAttribute('role', 'status');
    const { board } = result;
    if (!board) {
      line.textContent = !result.scored ? 'Practice run: not scored.'
        : result.speed < 1 ? 'Slower speed: score kept off the leaderboard.' : '';
      return line;
    }
    const name = store.nickname();
    line.textContent = `Sending your score as ${name}…`;
    void leaderboard.submit(board, name, result.score).then((reply) => {
      line.textContent = !reply ? 'Leaderboard unavailable. Your score is saved on this device.'
        : reply.rank === null ? `${name}: keep trying to reach the leaderboard.`
          : `${name}: #${reply.rank} on ${result.daily ? 'today’s' : 'the'} leaderboard (best ${reply.best})`;
    });
    return line;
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
      const daily = result.daily !== null;
      const next = result.won && result.mode === 'trails' && !daily;
      const primary = daily
        ? button('Play again (practice)', () => choose('again'))
        : next
          ? button('Next safari', () => choose('next'))
          : button('One more safari', () => choose('again'));
      const m = result.mission;

      s.node.append(el('div', 'sf-panel sf-wide',
        el('header', '',
          el('p', 'sf-callout', result.won ? 'Hongera!' : 'Pole sana!',
            el('small', '', result.won ? 'Congratulations!' : 'So sorry!')),
          el('h2', '', result.won ? 'Safari complete' : 'Safari over'),
          el('p', 'sf-where', `${daily ? 'Daily Safari · ' : ''}${PARKS[result.park].name}${result.night ? ' · Night' : ''}`),
          el('p', 'sf-score', `${result.score} points`,
            result.newBest && el('span', 'sf-newbest', 'New best!')),
          m && el('p', `sf-result-mission sf-task-${m.status}`, m.status === 'done'
            ? `✓ Mission complete: ${m.text} (+${m.bonus})` : `✗ Mission missed: ${m.text}`),
          result.unlocked && el('p', 'sf-unlocked', `New park unlocked: ${PARKS[result.unlocked].name}!`),
          rankLine(result)),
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
    showMenu: () => {
      hud.hide();
      return showMenu();
    },
    showHud: (data) => hud.show(data),
    hideHud: () => hud.hide(),
    showPause,
    showPhoto,
    showResults,
  };
}
