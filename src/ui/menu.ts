/** The main menu and its pages: park picker, daily safari, field journal, leaderboard and settings. */
import { dailyChallenge, type DailyChallenge } from '../core/daily';
import { PARKS } from '../core/config';
import { dailyBoard, type Board } from '../online/boards';
import type { Leaderboard } from '../online';
import type { Mode, RoundConfig, SaveStore, Sound } from '../shared/services';
import { ANIMALS, type ParkId } from '../shared/types';
import { svgDataUrl } from './art';
import { el, img } from './dom';
import { PARK_ORDER, unlockedParks } from './store';
import { ANIMAL_INFO, factsUnlocked, PARK_TWIST, RATING_LABEL, TRAILS_TWIST } from './text';
import type { Kit } from './kit';

const SPEEDS = [0.6, 0.7, 0.8, 0.9, 1];
const MODE_NAME: Record<Mode, string> = { trails: 'Trails', park: 'Open Park' };
/** The daily safari follows the UTC date, the same one the daily board uses. */
const today = (): string => dailyBoard().slice('daily-'.length);

const percent = (speed: number): string => `${Math.round(speed * 100)}%`;

export function createMenu(kit: Kit, store: SaveStore, sound: Sound, leaderboard: Leaderboard) {
  const { button, screen, muteButton } = kit;

  function journalCards(): HTMLElement {
    const { album } = store.get();
    return el('ul', 'sf-album', ...ANIMALS.map((id) => {
      const shot = album[id];
      const info = ANIMAL_INFO[id];
      const known = factsUnlocked(shot?.rating);
      const nextStep = known === 0 ? 'Photograph it to unlock a field note.'
        : known === 1 ? 'Take a Great shot for another note.'
          : known === 2 ? 'Take a Cover shot for the last note.' : '';
      return el('li', shot ? '' : 'sf-locked',
        img(svgDataUrl(id, 'rest'), shot ? info.name : `${info.name}, not yet photographed`),
        el('div', '',
          el('h3', '', `${info.name} · ${info.swahili}`),
          el('p', 'sf-shot', shot
            ? `Best: ${RATING_LABEL[shot.rating]} · ${shot.score} pts · ${known}/3 notes`
            : 'Not photographed yet'),
          ...info.facts.slice(0, known).map((fact) => el('p', 'sf-fact', fact)),
          nextStep && el('p', 'sf-nextfact', nextStep)));
    }));
  }

  return (): Promise<RoundConfig> => new Promise((resolve) => {
    const s = screen('menu', 'Main menu');
    let page = 'home';
    /** Guards against a slow leaderboard reply filling a page already left. */
    let visit = 0;

    const start = (config: RoundConfig): void => { s.close(); resolve(config); };

    const show = (name: string, ...children: (Node | false | '')[]): HTMLElement => {
      page = name;
      visit += 1;
      const panel = el('div', `sf-panel sf-page-${name}`, ...children);
      s.node.replaceChildren(panel);
      s.node.scrollTop = 0;
      return panel;
    };

    /** A sub-page with a heading and a Back button. */
    const subPage = (name: string, title: string, ...children: (Node | false | '')[]): void => {
      const back = button('Back', home, 'sf-quiet');
      show(name, el('h2', '', title), ...children, el('div', 'sf-actions', back));
      back.focus({ preventScroll: true });
    };

    const home = (): void => {
      const { bestScore, album, wins, park, night } = store.get();
      const open = unlockedParks(wins);

      const parks = el('div', 'sf-parks', ...PARK_ORDER.map((id: ParkId, i) => {
        const locked = !open.includes(id);
        const b = button(PARKS[id].name, () => { store.setPark(id); home(); },
          `sf-chip ${id === park ? 'sf-selected' : ''}`);
        b.dataset.park = id;
        b.disabled = locked;
        b.setAttribute('aria-pressed', String(id === park));
        if (locked) b.setAttribute('aria-label', `${PARKS[id].name}: win a safari in ${PARKS[PARK_ORDER[i - 1]!].name} to unlock`);
        return b;
      }));
      const nextLocked = PARK_ORDER.find((id) => !open.includes(id));
      const twist = TRAILS_TWIST[park] ? `${PARK_TWIST[park].replace(/\.$/, '')} (Open Park).` : PARK_TWIST[park];
      // Say how the next park opens.
      const unlock = nextLocked
        ? ` Win a safari in ${PARKS[PARK_ORDER[PARK_ORDER.indexOf(nextLocked) - 1]!].name} to unlock ${PARKS[nextLocked].name}.`
        : '';
      const nightButton = button(night ? 'Night: on' : 'Night: off',
        () => { store.setNight(!night); home(); }, `sf-chip sf-night ${night ? 'sf-selected' : ''}`);
      nightButton.setAttribute('aria-pressed', String(night));

      const mode = (m: Mode, part: string, blurb: string): HTMLButtonElement => {
        const b = button('', () => start({ mode: m, park, night, daily: null, scored: true }), `sf-mode sf-mode-${m}`);
        b.append(el('small', '', part), el('strong', '', MODE_NAME[m]), el('span', '', blurb),
          el('small', '', bestScore[m] ? `Best ${bestScore[m]}` : 'Not played yet'));
        return b;
      };
      const trails = mode('trails', 'Part 1', 'Paths through the bush');

      const daily = store.get().daily;
      show('home',
        el('header', 'sf-title',
          img(`${import.meta.env.BASE_URL}assets/explorer.png`, '', 'sf-explorer'),
          el('div', '', el('h1', '', 'Safari Adventure'), el('p', '', 'Snap the Big Five'))),
        parks,
        el('p', 'sf-parknote', twist + unlock),
        nightButton,
        el('div', 'sf-modes', trails, mode('park', 'Part 2', 'Roam in the open')),
        button(daily?.date === today() ? 'Daily Safari ✓ played today' : 'Daily Safari: new today!', showDaily, 'sf-daily'),
        el('div', 'sf-row',
          button(`Journal ${Object.keys(album).length}/${ANIMALS.length}`, showJournal, 'sf-quiet sf-journalbtn'),
          button('Leaderboard', () => showBoard('trails'), 'sf-quiet sf-boardbtn')),
        el('div', 'sf-row',
          button('How to play', showHelp, 'sf-quiet sf-helpbtn'),
          button('Settings', showSettings, 'sf-quiet sf-settingsbtn')));
      trails.focus({ preventScroll: true });
    };

    const showHelp = (): void => subPage('help', 'How to play',
      el('ul', 'sf-howto',
        ...[
          'Photograph every target animal before sunset. Closer scores more.',
          'Linger in their sight and they charge. Tall grass hides you.',
          'Move: arrows, WASD, swipe or thumb. Photo: Space or the big button. Pause: Esc or P.',
          'Throw fruit with F or the mango button: an animal will stop to eat it.',
          'Trails: stand still with X, Shift or the middle button. The rhino only hears movement.',
          'Sharp photos of different animals in a row make a combo, up to three times the points.',
          'Each safari has a mission for bonus points. Look under the score.',
          'Elephants flatten bushes. At night your torch is as far as the camera reaches.',
        ].map((line) => el('li', '', line))));

    const showJournal = (): void => subPage('journal', 'Field journal', journalCards());

    const showSettings = (): void => {
      const { speed } = store.get();
      const speeds = el('div', 'sf-row sf-speeds', ...SPEEDS.map((value) => {
        const b = button(percent(value), () => { store.setSpeed(value); showSettings(); },
          `sf-chip ${Math.abs(value - speed) < 0.01 ? 'sf-selected' : ''}`);
        b.setAttribute('aria-pressed', String(Math.abs(value - speed) < 0.01));
        return b;
      }));
      subPage('settings', 'Settings',
        el('h3', '', 'Sound'), muteButton(),
        el('h3', '', 'Game speed'), speeds,
        el('p', 'sf-small-print', 'Slower gives you more time to think. Scores made below 100% are not sent to the leaderboard.'));
    };

    const showDaily = (): void => {
      const challenge: DailyChallenge = dailyChallenge(today());
      const { daily, speed } = store.get();
      const used = daily?.date === challenge.date;
      const go = (scored: boolean): void => {
        if (scored) store.startDaily(challenge.date);
        start({ mode: challenge.mode, park: challenge.park, night: challenge.night, daily: challenge, scored });
      };
      subPage('daily', 'Daily Safari',
        el('p', 'sf-dailyinfo',
          `${challenge.date} · ${MODE_NAME[challenge.mode]} · ${PARKS[challenge.park].name} · ` +
          `Level ${challenge.level}${challenge.night ? ' · Night' : ''}`),
        el('p', '', 'Everyone gets the same safari today. A new one arrives at midnight UTC.'),
        used
          ? el('p', 'sf-score', daily.score === null
            ? 'Today’s scored try was left unfinished.' : `Your score today: ${daily.score}`)
          : el('p', '', 'Only your first try counts. Leaving part way through uses it up.'),
        speed < 1 && el('p', 'sf-small-print', `At ${percent(speed)} speed your score stays off the leaderboard.`),
        button(used ? 'Play again (practice)' : 'Start: this one counts', () => go(!used), 'sf-go'),
        button('Today’s leaderboard', () => showBoard(dailyBoard()), 'sf-quiet'));
    };

    const showBoard = (board: Board): void => {
      const tabs: [Board, string][] = [['trails', 'Trails'], ['park', 'Open Park'], [dailyBoard(), 'Today']];
      const list = el('ol', 'sf-board');
      const status = el('p', 'sf-boardstatus', 'Loading…');
      status.setAttribute('role', 'status');
      const me = el('b', '', store.nickname());
      subPage('board', 'Leaderboard',
        el('div', 'sf-row', ...tabs.map(([id, label]) =>
          button(label, () => showBoard(id), `sf-chip ${id === board ? 'sf-selected' : ''}`))),
        el('p', '', 'Your safari name: ', me),
        button('Give me a new name', () => {
          me.textContent = store.rerollNickname();
          for (const row of list.children) row.classList.toggle('sf-me', row.firstChild?.textContent === me.textContent);
        }, 'sf-quiet sf-reroll'),
        status, list);
      const asked = visit;
      void leaderboard.top(board).then((entries) => {
        if (asked !== visit || page !== 'board') return;
        if (!entries) {
          status.textContent = 'The leaderboard is unavailable right now. Your best scores are still saved on this device.';
          const { bestScore } = store.get();
          status.append(el('span', 'sf-ownbest', `Trails ${bestScore.trails} · Open Park ${bestScore.park}`));
          return;
        }
        status.textContent = entries.length ? '' : 'No scores here yet. Be the first!';
        list.append(...entries.map(({ name, score }) =>
          el('li', name === store.nickname() ? 'sf-me' : '', el('span', '', name), el('b', '', `${score}`))));
      });
    };

    s.onKey((e) => {
      if (page !== 'home' && e.code === 'Escape') { sound.play('click'); home(); }
    });
    home();
  });
}
