import { registerHooks } from "node:module";

// Gives Vitest the jsdom 31 that this repository installs under another name.
registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier === "jsdom" ? "jsdom-31.3" : specifier, context),
});
