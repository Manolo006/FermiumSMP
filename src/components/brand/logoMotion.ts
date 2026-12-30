/**
 * Fermium logo geometry and motion, ported from the script that rendered
 * Fermium-Ciano-v3.gif. Coordinates live in the original 2048px artboard.
 */

/** [x, y, progress along the line from 0 to 1] */
type Point = [number, number, number];
type Line = Point[];

/** Square crop of the artboard that holds the logo in every frame. */
const VIEW = { x: 164, y: 164, size: 1720 };
const CENTER = { x: 1024, y: 1169 };
const MAX_SEGMENT = 28;
const HUE_STEPS = 16;

/** Length of a full loop, in seconds. */
export const LOOP = 5.2;
/** Moment where the logo is complete and still. */
export const COMPLETE = 2.6;
/** Last still moment before the logo comes apart. */
export const DEPART = 3.45;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

function toLine(points: [number, number][]): Line {
  const dense: [number, number][] = [points[0]];
  for (const [x, y] of points.slice(1)) {
    const [px, py] = dense[dense.length - 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / MAX_SEGMENT));
    for (let i = 1; i <= steps; i++) {
      dense.push([px + ((x - px) * i) / steps, py + ((y - py) * i) / steps]);
    }
  }
  let length = 0;
  const line = dense.map(([x, y], i): Point => {
    if (i) length += Math.hypot(x - dense[i - 1][0], y - dense[i - 1][1]);
    return [x, y, length];
  });
  return line.map(([x, y, l]) => [x, y, l / length]);
}

/** Two numbers draw a straight line, six draw a cubic curve. */
function trace(start: number[], ...segments: number[][]): [number, number][] {
  const points: [number, number][] = [[start[0], start[1]]];
  for (const s of segments) {
    if (s.length === 2) {
      points.push([s[0], s[1]]);
      continue;
    }
    const [x, y] = points[points.length - 1];
    for (let i = 1; i <= 24; i++) {
      const t = i / 24;
      const u = 1 - t;
      const at = (from: number, j: number) =>
        u ** 3 * from + 3 * u * u * t * s[j] + 3 * u * t * t * s[j + 2] + t ** 3 * s[j + 4];
      points.push([at(x, 0), at(y, 1)]);
    }
  }
  return points;
}

/** Rotates a point around the core by `sixths` of a turn. */
function turn(x: number, y: number, sixths: number): number[] {
  const a = (sixths * Math.PI) / 3;
  return [
    CENTER.x + x * Math.cos(a) - y * Math.sin(a),
    CENTER.y + x * Math.sin(a) + y * Math.cos(a),
  ];
}

function shield(
  top: number, a: number, b: number, c: number, d: number,
  e: number, f: number, g: number, h: number, bottom: number
): Line[] {
  const cx = CENTER.x;
  const right = trace(
    [cx, top],
    [cx + a * 0.41, top, cx + a * 0.71, b - a * 0.36, cx + a, b],
    [cx + c, d],
    [cx + e, f],
    [cx + e + 21, f + 56, cx + g + 60, h - 10, cx + g, h]
  );
  const base = trace(
    [cx + g, h],
    [1114, bottom - 8],
    [1054, bottom + 2, 994, bottom + 2, 934, bottom - 8],
    [cx - g, h]
  );
  const left = [...right].reverse().map(([x, y]): [number, number] => [2 * cx - x, y]);
  return [toLine(right), toLine(base), toLine(left)];
}

const sixths = [0, 1, 2, 3, 4, 5];

const gear = toLine(
  sixths.flatMap((j) =>
    trace(
      turn(-98, -406, j),
      turn(-42, -361, j),
      turn(42, -361, j),
      turn(98, -406, j),
      [...turn(213, -465, j), ...turn(-213, -465, j + 1), ...turn(-98, -406, j + 1)]
    ).slice(j ? 1 : 0)
  )
);

const tips = [0, 2, 4].map((j) =>
  toLine(
    trace(
      turn(-98, -406, j),
      turn(-42, -647, j),
      [...turn(-18.9, -742, j), ...turn(18.9, -742, j), ...turn(42, -647, j)],
      turn(98, -406, j)
    )
  )
);

const petals = [1, 3, 5].map((j) =>
  toLine(
    trace(
      turn(-98, -406, j),
      [...turn(-85, -446, j), ...turn(-43, -484, j), ...turn(0, -484, j)],
      [...turn(43, -484, j), ...turn(85, -446, j), ...turn(98, -406, j)]
    )
  )
);

const innerShield = shield(355, 94, 426, 477, 899, 704, 1502, 659, 1597, 1705);
const outerShield = shield(259, 108, 338, 544, 877, 796, 1543, 738, 1669, 1790);

type Rgb = [number, number, number];

export interface LogoStyle {
  ink: Rgb;
  accent: Rgb;
  /** Line weight multiplier: small sizes need heavier lines to stay visible. */
  weight: number;
  /** The thin inner outline, dropped at small sizes where it would clog. */
  detail: boolean;
}

/** Draws the logo at time `t` (seconds) on a square canvas `size` pixels wide. */
export function drawLogo(ctx: CanvasRenderingContext2D, size: number, t: number, style: LogoStyle) {
  const time = t > 3.5 ? t - LOOP : t;
  const spin = smooth((time + 1.05) / 2.52);
  const settle = 1 - smooth((time + 0.24) / 1.62);
  const lift = smooth((time + 1.02) / 0.92);
  const scale = 1 + 0.22 * settle * lift;
  const dy = -145 * settle * lift;
  const cos = Math.cos(2 * Math.PI * spin) * scale;
  const sin = Math.sin(2 * Math.PI * spin) * scale;
  const energy = Math.sin(Math.PI * spin) ** 2;
  const k = size / VIEW.size;

  const color = (step: number) => {
    const h = step / HUE_STEPS;
    const mix = style.ink.map((v, i) => Math.round(v + (style.accent[i] - v) * h));
    return `rgb(${mix.join(' ')})`;
  };
  const hueStep = (h: number) => Math.round(HUE_STEPS * clamp(h));

  const project = (x: number, y: number, moving: boolean): [number, number] => {
    if (moving) {
      const rx = x - CENTER.x;
      const ry = y - CENTER.y;
      x = CENTER.x + cos * rx - sin * ry;
      y = CENTER.y + dy + sin * rx + cos * ry;
    }
    return [(x - VIEW.x) * k, (y - VIEW.y) * k];
  };

  const setWidth = (width: number, moving: boolean) => {
    ctx.lineWidth = width * style.weight * k * (moving ? scale : 1);
  };

  /** Draws the revealed part of a line; its leading end glows in the accent color. */
  const drawLine = (
    line: Line, width: number, hue: number, moving: boolean, reveal: number, fromEnd: boolean
  ) => {
    if (reveal <= 0) return;
    setWidth(width, moving);
    const glow = 0.95 * clamp(((moving ? 0.5 : 1) - reveal) * 10);
    const start = fromEnd ? 1 - reveal : 0;
    const end = fromEnd ? 1 : reveal;
    let current = -1;
    for (let i = 1; i < line.length; i++) {
      const [x0, y0, p0] = line[i - 1];
      const [x1, y1, p1] = line[i];
      const from = Math.max(p0, start);
      const to = Math.min(p1, end);
      if (to <= from) continue;
      const lerp = (p: number) => {
        const u = (p - p0) / (p1 - p0);
        return project(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, moving);
      };
      const distance = Math.abs(reveal - (fromEnd ? 1 - from : to));
      const step = hueStep(hue + glow * Math.exp(-distance * 12));
      if (step !== current) {
        if (current >= 0) ctx.stroke();
        current = step;
        ctx.strokeStyle = color(step);
        ctx.beginPath();
        ctx.moveTo(...lerp(from));
      }
      ctx.lineTo(...lerp(to));
    }
    if (current >= 0) ctx.stroke();
  };

  const drawGroup = (
    lines: Line[], width: number, moving: boolean,
    [inAt, inFor, outAt, outFor]: [number, number, number, number]
  ) => {
    const leaving = smooth((t - outAt) / outFor);
    const p = smooth((t - inAt) / inFor) - leaving;
    for (const line of lines) {
      if (moving) {
        // Grows from both feet and meets at the tip.
        drawLine(line, width, 0.38 * (1 - p), true, p / 2, false);
        drawLine(line, width, 0.38 * (1 - p), true, p / 2, true);
      } else {
        drawLine(line, width, 0.35 * (1 - p), false, p, leaving <= 0);
      }
    }
  };

  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  setWidth(17, true);
  ctx.strokeStyle = color(hueStep(energy * 0.22));
  ctx.beginPath();
  ctx.arc(...project(CENTER.x, CENTER.y, true), 306 * scale * k, 0, 2 * Math.PI);
  ctx.stroke();

  ctx.strokeStyle = color(hueStep(energy * 0.88));
  ctx.beginPath();
  gear.forEach(([x, y], i) => {
    if (i) ctx.lineTo(...project(x, y, true));
    else ctx.moveTo(...project(x, y, true));
  });
  ctx.closePath();
  ctx.stroke();

  drawGroup(petals, 17, true, [1.08, 0.46, 4.14, 0.36]);
  drawGroup(tips, 17, true, [1.17, 0.54, 3.98, 0.49]);
  if (style.detail) drawGroup(innerShield, 11, false, [1.56, 0.81, 3.65, 0.59]);
  drawGroup(outerShield, 17, false, [1.73, 0.86, 3.49, 0.62]);
}
