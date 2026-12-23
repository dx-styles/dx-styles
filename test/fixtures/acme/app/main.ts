// An application that loads each style module of the library on demand, so the build splits them
// into chunks with CSS files of their own.
const loadStyles = [
  () => import("../src/range.styles"),
  () => import("../src/range.atomic"),
  () => import("../src/select.styles"),
  () => import("../src/button.styles"),
  () => import("../src/direction.styles"),
  () => import("../src/tile.styles"),
];

void Promise.all(loadStyles.map((load) => load()));
