/**
 * Calls of `checkCascade()` with an option it does not know, each with its message. The browser
 * suite and the Bun tests without a DOM run the same list: the options are checked before the
 * environment, so a DOM changes nothing.
 */

/** A `cascade` config of a build, which a library may be tempted to spread into the call. */
const cascade = {
  layer: "acme",
  sublayers: ["tokens", "themes", "components"],
} as const;
const anchors = {
  after: ["theme", "base"],
  before: ["components", "utilities"],
} as const;

export interface OptionError {
  readonly name: string;
  readonly options: object;
  readonly message: string;
}

export const optionErrors: readonly OptionError[] = [
  {
    message:
      'dx-styles: checkCascade() got an unknown option "anchor". Its options are layer, anchors, root and output.',
    name: "an unknown option",
    options: { anchor: anchors, layer: "acme" },
  },
  {
    message:
      'dx-styles: checkCascade() got an unknown key "afer" in anchors. Its keys are after and before.',
    name: "an unknown key of anchors",
    options: { anchors: { afer: ["theme", "base"] }, layer: "acme" },
  },
  {
    message:
      'dx-styles: checkCascade() got output "warn". Its values are "console" and "return".',
    name: "an output outside its values",
    options: { anchors, layer: "acme", output: "warn" },
  },
  {
    message:
      'dx-styles: checkCascade() got an unknown option "sublayers". Its options are layer, anchors, root and output.',
    name: "a cascade config spread into the call",
    options: { ...cascade, anchors },
  },
];
