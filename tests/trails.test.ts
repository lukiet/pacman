import { describe, expect, it } from 'vitest';
import { createTrailsWorld } from '../src/core';
import { TRAIL_MAPS } from '../src/core/maps';
import { put, rng, trails } from './helpers';

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

describe('maps', () => {
  it.each(TRAIL_MAPS.map((m, i) => [i, m] as const))('map %i is sound', (_, map) => {
    expect(map).toHaveLength(19);
    for (const row of map) expect(row).toHaveLength(15);
    expect(map[0]).toBe('#'.repeat(15));
    expect(map[18]).toBe('#'.repeat(15));
    for (const row of map) expect(row[0]! + row[14]!).toBe('##');
    expect(map.join('').split('P')).toHaveLength(2);

    // Bushes count as closed: the map must be complete without an elephant.
    const open = (x: number, y: number) => map[y]![x] !== '#' && map[y]![x] !== 'B';
    const cells: [number, number][] = [];
    map.forEach((r, y) => [...r].forEach((_c, x) => open(x, y) && cells.push([x, y])));
    const seen = new Set([cells[0]!.join()]);
    const queue = [cells[0]!];
    for (const [x, y] of queue) {
      for (const [dx, dy] of NEIGHBOURS) {
        const next: [number, number] = [x + dx, y + dy];
        if (open(...next) && !seen.has(next.join())) {
          seen.add(next.join());
          queue.push(next);
        }
      }
    }
    expect(seen.size).toBe(cells.length);
    const deadEnds = cells.filter(([x, y]) => NEIGHBOURS.filter(([dx, dy]) => open(x + dx, y + dy)).length < 2);
    expect(deadEnds).toHaveLength(0);
  });
});

describe('movement', () => {
  // Riverbend: the start is (7,17); the row is open to the left as far as (6,17).
  const world = () => {
    const w = trails();
    for (const a of w.animals) a.calmMs = 1e9;
    for (const a of w.animals) put(a, 1.5, 1.5);
    return w;
  };

  it('stands until told to move, then moves smoothly by time', () => {
    const w = world();
    w.update(500);
    expect([w.explorer.x, w.explorer.y]).toEqual([7.5, 17.5]);
    expect(w.explorer.moving).toBe(false);
    w.queueDir('left');
    w.update(100);
    expect(w.explorer.x).toBeCloseTo(7.1);
    expect(w.explorer.moving).toBe(true);
  });

  it('remembers a turn until it becomes possible', () => {
    const w = world();
    put(w.explorer, 1.5, 10.5);
    w.queueDir('right');
    w.update(100);
    w.queueDir('down'); // first opening below this row is column 1
    w.update(100);
    expect(w.explorer.y).toBe(10.5);
    w.update(600);
    expect(w.explorer.x).toBe(4.5);
    expect(w.explorer.y).toBeGreaterThan(10.5);
  });

  it('reverses immediately', () => {
    const w = world();
    w.queueDir('left');
    w.update(100);
    const x = w.explorer.x;
    w.queueDir('right');
    w.update(50);
    expect(w.explorer.x).toBeGreaterThan(x);
  });

  it('accepts a turn pressed just too late', () => {
    const w = world();
    put(w.explorer, 3.5, 10.5);
    w.queueDir('right');
    w.update(270); // a little past (4,10)
    expect(w.explorer.x).toBeGreaterThan(4.5);
    w.queueDir('down');
    w.update(100);
    expect(w.explorer.x).toBe(4.5);
    expect(w.explorer.y).toBeGreaterThan(10.5);
  });

  it('stops at walls without tunnelling at a huge dt, and can be stopped', () => {
    const w = world();
    w.queueDir('left');
    w.update(30_000);
    expect(w.explorer.x).toBe(6.5);
    expect(w.walls.has('6,17')).toBe(false);
    expect(w.walls.has('5,17')).toBe(true);
    w.queueDir('right');
    w.update(100);
    w.stop();
    const x = w.explorer.x;
    w.update(500);
    expect(w.explorer.x).toBe(x);
  });

  it('turns to face a blocked direction while standing', () => {
    const w = world();
    w.queueDir('down');
    w.update(50);
    expect(w.explorer.facing).toEqual({ x: 0, y: 1 });
    expect(w.explorer.moving).toBe(false);
  });

  it('collects dots for points and hides in grass', () => {
    const w = world();
    const dots = w.dots.size;
    w.queueDir('left');
    const events = w.update(250);
    expect(events).toContainEqual({ type: 'dot' });
    expect(w.dots.size).toBeLessThan(dots);
    expect(w.score).toBeGreaterThan(0);
    put(w.explorer, 6.5, 1.5);
    w.stop();
    w.update(20);
    expect(w.explorer.hidden).toBe(true);
  });

  it('starts animals well away, on open tiles, for any level', () => {
    for (let seed = 0; seed < 100; seed++) {
      const w = createTrailsWorld(1 + (seed % 7), rng(seed));
      expect(w.animals).toHaveLength(Math.min(5, 1 + (seed % 7)));
      for (const a of w.animals) {
        expect(Math.hypot(a.x - w.explorer.x, a.y - w.explorer.y)).toBeGreaterThanOrEqual(8);
        expect(w.walls.has(`${Math.floor(a.x)},${Math.floor(a.y)}`)).toBe(false);
      }
    }
  });
});
