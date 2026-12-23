import config from "./vite.config.ts";

// The same application with WyW's plugin first in `plugins`.
const plugins = config.plugins ?? [];

export default {
  ...config,
  plugins: [plugins.at(-1), ...plugins.slice(0, -1)],
};
