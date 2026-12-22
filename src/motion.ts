/*
 * The arithmetic of movement, kept pure so scripts/test.mjs can run it in Node:
 * a spring that can be redirected mid-flight, the glide after a pan, how fast
 * the view scrolls at its edge, and an index that finds overlapping labels.
 */

/** A value on a spring: where it is and how fast it is going (per millisecond). */
export interface Spring { x: number; v: number }

/** Angular frequency, per ms, of a critically damped spring that takes about `response` ms to arrive. */
export const springRate = (response: number): number => Math.PI * 2 / response;

/**
 * Move a critically damped spring on by `dt` ms towards `to`. Exact for any
 * step, so a slow frame lands where many quick ones would. It never overshoots
 * from rest, and given a new target it carries its speed over, so changing
 * course has no jolt.
 */
export function stepSpring(s: Spring, to: number, rate: number, dt: number): Spring {
  const d = s.x - to, j = (s.v + rate * d) * dt, e = Math.exp(-rate * dt);
  return { x: to + (d + j) * e, v: (s.v - rate * j) * e };
}

export interface TrailPoint { t: number; x: number; y: number }

/** Drop the points older than `windowMs`, keeping at least two. */
export function trimTrail(trail: TrailPoint[], now: number, windowMs: number): void {
  while (trail.length > 2 && now - trail[0].t > windowMs) trail.shift();
}

/** Speed along a trail in units per ms. Zero if it is too short, or the pointer had stopped by `now`. */
export function trailSpeed(trail: TrailPoint[], now: number, restMs = 50): [number, number] {
  if (trail.length < 2) return [0, 0];
  const a = trail[0], b = trail[trail.length - 1], ms = b.t - a.t;
  if (ms < 8 || now - b.t > restMs) return [0, 0];
  return [(b.x - a.x) / ms, (b.y - a.y) / ms];
}

/**
 * Keep some of a range [lo, hi] on a screen `size` wide: how far it has to
 * move so that at least `keep` pixels of it show.
 */
export function bringBack(lo: number, hi: number, size: number, keep: number): number {
  const k = Math.min(keep, (hi - lo) / 2, size / 2);
  if (hi < k) return k - hi;
  if (lo > size - k) return size - k - lo;
  return 0;
}

/**
 * Scroll speed (px per ms, signed the way the view moves) for a pointer at `at`
 * on an axis `size` long: none in the middle, faster the nearer the edge.
 */
export function edgeSpeed(at: number, size: number, zone: number, max: number): number {
  const z = Math.min(zone, size / 4);
  const near = at < z ? (z - at) / z : at > size - z ? (at - (size - z)) / z : 0;
  const p = Math.min(1, near);
  return (at < z ? 1 : -1) * p * p * max;
}

export type Box = [number, number, number, number];

/** Rectangles bucketed on a grid, so "does this overlap anything?" need not look at all of them. */
export class BoxIndex {
  private cells = new Map<number, { box: Box; owner: string }[]>();
  constructor(private size = 72) {}

  private each(b: Box, fn: (key: number) => boolean): boolean {
    const x1 = Math.floor(b[2] / this.size), y1 = Math.floor(b[3] / this.size);
    for (let x = Math.floor(b[0] / this.size); x <= x1; x++) {
      for (let y = Math.floor(b[1] / this.size); y <= y1; y++) if (fn(x * 100003 + y)) return true;
    }
    return false;
  }

  add(box: Box, owner = ''): void {
    this.each(box, key => {
      const c = this.cells.get(key);
      if (c) c.push({ box, owner }); else this.cells.set(key, [{ box, owner }]);
      return false;
    });
  }

  /** Whether `b` overlaps a box that is not `owner`'s own. */
  hits(b: Box, owner = ''): boolean {
    return this.each(b, key => {
      const c = this.cells.get(key);
      return !!c && c.some(o => (!owner || o.owner !== owner) &&
        b[0] < o.box[2] && b[2] > o.box[0] && b[1] < o.box[3] && b[3] > o.box[1]);
    });
  }
}
