import { cx } from "dx-styles";

import { ink, press } from "./Mark.styles";
import { cover } from "./Cover.styles";

const PLATES = ["yellow", "pink", "blue"] as const;

/** FNV-1a: one slug always gives one picture, on every machine. */
const hash = (text: string): number => {
  let value = 0x811c9dc5;
  for (const char of text) {
    value = Math.imul(value ^ (char.codePointAt(0) ?? 0), 0x01000193);
  }
  return value >>> 0;
};

const createRandom = (seed: number): (() => number) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

type Shape = (x: number, y: number, size: number) => string;

const SHAPES: readonly Shape[] = [
  (x, y, s) => `M${x} ${y}h${s}v${s}h${-s}z`,
  (x, y, s) => `M${x} ${y + s / 2}a${s / 2} ${s / 2} 0 1 0 ${s} 0a${s / 2} ${s / 2} 0 1 0 ${-s} 0z`,
  (x, y, s) => `M${x} ${y}a${s} ${s} 0 0 1 ${s} ${s}h${-s}z`,
  (x, y, s) => `M${x} ${y + s}a${s} ${s} 0 0 1 ${s} ${-s}v${s}z`,
  (x, y, s) => `M${x} ${y + s * 0.75}a${s / 2} ${s / 2} 0 0 1 ${s} 0z`,
  (x, y, s) =>
    [0, 1, 2, 3].map((row) => `M${x} ${y + (row * s) / 4}h${s}v${s / 8}h${-s}z`).join(""),
];

export interface CoverProps {
  readonly slug: string;
  readonly width: number;
  readonly height: number;
  readonly className?: string;
}

/** A picture of three plates that the slug alone decides. */
export const Cover = ({ slug, width, height, className }: CoverProps): JSX.Element => {
  const random = createRandom(hash(slug));
  const shapes = [...SHAPES];
  // Everything stands on a grid of six rows, so edges either meet or clearly do not.
  const unit = height / 6;
  const start = Math.round(width / unit / 2 - 5 + random() * 2);
  return (
    <svg
      className={cx(cover, className)}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <g className={press}>
        {PLATES.map((plate, index) => {
          const [shape] = shapes.splice(Math.floor(random() * shapes.length), 1);
          const size = 4 + Math.floor(random() * 2);
          const column = start + index * 3 - Math.floor(random() * 2);
          const row = Math.floor(random() * (7 - size));
          return (
            <path
              key={plate}
              className={ink[plate]}
              d={shape(column * unit, row * unit, size * unit)}
            />
          );
        })}
      </g>
    </svg>
  );
};
