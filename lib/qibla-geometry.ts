/** The maths behind the Qibla needle, kept free of any device dependency so it can be tested. */
export const QIBLA_TOLERANCE_DEGREES = 3;

/** Shortest signed angle from `from` to `to`, so 359° and 1° are two degrees apart, not 358. */
export function angleDelta(from: number, to: number): number {
  let delta = (to - from) % 360;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta;
}

/** True when the phone points at the Qibla within the tolerance the screen promises. */
export function isAligned(heading: number | null, bearing: number | null, tolerance = QIBLA_TOLERANCE_DEGREES): boolean {
  if (heading === null || bearing === null) return false;
  return Math.abs(angleDelta(heading, bearing)) <= tolerance;
}

/** How far the needle has to turn from where the phone points. */
export function needleRotation(heading: number | null, bearing: number | null): number {
  if (bearing === null) return 0;
  if (heading === null) return bearing;
  return (bearing - heading + 360) % 360;
}
