import type { AnimalId } from '../shared/types';
import type { HudData } from '../shared/services';
import { svgDataUrl } from './art';
import { el, img, PAUSE_EVENT, setRootClass } from './dom';
import { ANIMAL_INFO } from './text';

const LOW_MS = 15000;

export function createHud(root: HTMLElement) {
  const score = el('b');
  const lives = el('span', 'sf-lives');
  const film = el('b');
  const level = el('span', 'sf-level');
  const seconds = el('span', 'sf-seconds');
  const sun = el('span', 'sf-sun');
  const fill = el('span', 'sf-timefill');
  const bar = el('div', 'sf-time', fill, sun);
  bar.setAttribute('role', 'timer');
  const task = el('span', 'sf-task');
  const fruit = el('b');
  const targets = el('ul', 'sf-targets');
  targets.setAttribute('aria-label', 'Animals to photograph');
  const pause = el('button', 'sf-hudpause', '❚❚');
  pause.type = 'button';
  pause.setAttribute('aria-label', 'Pause');
  pause.addEventListener('click', () => {
    pause.blur();
    window.dispatchEvent(new Event(PAUSE_EVENT));
  });

  const hud = el('div', 'sf-hud',
    el('div', 'sf-hudrow', el('span', 'sf-stat', 'Score ', score), bar, seconds, pause),
    el('div', 'sf-hudrow',
      targets, level,
      el('span', 'sf-stat', 'Film ', film), lives),
    el('div', 'sf-missionrow', task, el('span', 'sf-stat sf-fruitstat', 'Fruit (F) ', fruit)));
  hud.hidden = true;
  root.append(hud);

  // showHud runs every frame, so the DOM is only touched when a value changes.
  const last: Record<string, string> = {};
  const changed = (key: string, value: string): boolean => {
    if (last[key] === value) return false;
    last[key] = value;
    return true;
  };
  let roundMs = 0;

  return {
    show(data: HudData): void {
      if (hud.hidden) {
        hud.hidden = false;
        setRootClass('sf-has-hud', true);
      }
      if (changed('score', `${data.score}`)) score.textContent = `${data.score}`;
      if (changed('film', `${data.filmLeft}`)) film.textContent = `${data.filmLeft}`;
      if (changed('level', `${data.level}`)) level.textContent = `Lv ${data.level}`;
      if (changed('fruit', `${data.fruitLeft}`)) {
        fruit.textContent = `${data.fruitLeft}`;
        // The touch button lives with the other controls.
        const button = root.querySelector<HTMLElement>('.sf-fruit');
        button?.classList.toggle('sf-empty-fruit', data.fruitLeft === 0);
        const count = button?.querySelector('.sf-fruitcount');
        if (count) count.textContent = `${data.fruitLeft}`;
      }
      const m = data.mission;
      if (changed('mission', m ? `${m.id}|${m.status}` : '')) {
        task.className = `sf-task sf-task-${m?.status ?? 'open'}`;
        const mark = m?.status === 'done' ? '✓ Done: ' : m?.status === 'failed' ? '✗ Missed: ' : '★ ';
        task.textContent = m ? `${mark}${m.text} (+${m.bonus})` : '';
      }
      if (changed('lives', `${data.lives}`)) {
        lives.textContent = '♥'.repeat(Math.max(0, data.lives)) || '♡';
        lives.setAttribute('aria-label', `${data.lives} lives`);
      }

      roundMs = Math.max(roundMs, data.timeLeftMs);
      const left = roundMs > 0 ? Math.max(0, data.timeLeftMs) / roundMs : 0;
      const permille = `${Math.round(left * 1000)}`;
      if (changed('time', permille)) {
        const gone = 100 - Number(permille) / 10;
        fill.style.width = `${100 - gone}%`;
        sun.style.left = `${gone}%`;
        sun.style.top = `${30 + gone * 0.45}%`; // the sun sinks as the round runs out
      }
      const secs = `${Math.max(0, Math.ceil(data.timeLeftMs / 1000))}`;
      if (changed('secs', secs)) {
        seconds.textContent = `${secs}s`;
        bar.setAttribute('aria-label', `${secs} seconds until sunset`);
        hud.classList.toggle('sf-low', data.timeLeftMs <= LOW_MS);
      }

      if (changed('targets', `${data.targets.join()}|${data.photographed.join()}`)) {
        targets.replaceChildren(...data.targets.map((id: AnimalId) => {
          const done = data.photographed.includes(id);
          const name = ANIMAL_INFO[id].name;
          return el('li', done ? 'sf-done' : '',
            img(svgDataUrl(id, 'walk0'), `${name}${done ? ', photographed' : ', still to find'}`),
            done && el('span', 'sf-tick', '✓'));
        }));
      }
    },
    hide(): void {
      hud.hidden = true;
      roundMs = 0;
      for (const key of Object.keys(last)) delete last[key];
      setRootClass('sf-has-hud', false);
    },
  };
}
