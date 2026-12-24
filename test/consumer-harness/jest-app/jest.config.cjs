// Jest in its default CommonJS mode. The harness writes `library.config.cjs`, the config that
// `docs/using-a-library.md` gives to applications that use a library.
const library = { ...require("./library.config.cjs"), rootDir: __dirname };

module.exports = {
  projects: [
    {
      // It has no mapper for `dx-styles/runtime`: the `default` condition resolves it.
      ...library,
      displayName: "packed library",
      testMatch: ["<rootDir>/button.test.cjs"],
    },
    {
      ...library,
      displayName: "test-support",
      moduleNameMapper: { "^dx-styles$": "dx-styles/test-support" },
      testMatch: ["<rootDir>/test-support.test.cjs"],
    },
  ],
};
