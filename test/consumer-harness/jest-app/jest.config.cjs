// Jest in its default CommonJS mode. dx-styles and the library ship ES modules
// only, so Babel transforms them: `transformIgnorePatterns` lets both through.
const shared = {
  rootDir: __dirname,
  testEnvironment: "jsdom",
  transform: { "\\.[cm]?js$": "babel-jest" },
  transformIgnorePatterns: ["/node_modules/(?!(dx-styles|acme)/)"],
};

module.exports = {
  projects: [
    {
      ...shared,
      displayName: "packed library",
      // No mapper for `dx-styles/runtime`: its `default` condition resolves it.
      moduleNameMapper: { "\\.css$": "<rootDir>/style-stub.cjs" },
      testMatch: ["<rootDir>/button.test.cjs"],
    },
    {
      ...shared,
      displayName: "test-support",
      moduleNameMapper: { "^dx-styles$": "dx-styles/test-support" },
      testMatch: ["<rootDir>/test-support.test.cjs"],
    },
  ],
};
