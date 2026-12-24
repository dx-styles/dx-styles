/** Random styles in which sides, shorthands, flow-relative properties and nested keys meet. */

type RandomStyle = { [key: string]: number | string | RandomStyle };

const SIDES = ["left", "right", "marginLeft", "marginRight", "paddingLeft", "paddingRight"];
const OTHERS = [
  "margin",
  "padding",
  "inset",
  "marginInlineStart",
  "paddingInlineEnd",
  "insetInline",
  "marginTop",
  "top",
];
/** The keys that an element with the class `h`, its child `c` and an ancestor `d` answer to. */
const KEYS = [
  "&.h",
  "&:where(.h)",
  ".d &",
  "&::before",
  "& .c",
  "@media (min-width: 600px)",
  "@supports (display: grid)",
];

/** A generator of the numbers 0 to 1 that gives the same row for the same seed. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** `count` styles, each without the `$rtl` marker. */
export function generateRtlStyles(seed: number, count: number): RandomStyle[] {
  const random = createRandom(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  let value = 0;

  const readValue = () => {
    value = (value % 40) + 1;
    return `${value}px${random() < 0.12 ? " !important" : ""}`;
  };

  const generateLevel = (depth: number): RandomStyle => {
    const level: RandomStyle = {};

    for (let left = 2 + Math.floor(random() * 3); left > 0; left -= 1) {
      const kind = random();
      if (kind < 0.55) level[pick(SIDES)] = readValue();
      else if (kind < 0.7) level[pick(OTHERS)] = readValue();
      else if (kind < 0.8) level.textAlign = pick(["left", "right", "center", "start"]);
      else if (depth < 2) level[pick(KEYS)] = generateLevel(depth + 1);
    }

    return level;
  };

  return Array.from({ length: count }, () => ({ position: "absolute", ...generateLevel(0) }));
}
