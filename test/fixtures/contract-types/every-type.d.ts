// The declarations of a kit that names each type that dx-styles exports, with its parameters
// written out, and once without those that have a default. They stand for the declarations of
// a library that is published already: a line that compiles goes on compiling in every 2.x.
// Add lines, for a type or a parameter that is new, and change none.
import type {
  AnyPart,
  Block,
  BlockMeta,
  CascadeOptions,
  CascadeProblem,
  CascadeReport,
  CheckCascadeOptions,
  ContractLeaf,
  ContractObject,
  ContractShape,
  ContractValues,
  CssClassName,
  CssEmptyValue,
  CssValue,
  CssVar,
  DxStylesProcessorOptions,
  Extension,
  ExtensionMeta,
  GlobalThemeOptions,
  KeyframeFrame,
  KeyframesConfig,
  KeyframesName,
  Part,
  PartialContractValues,
  PartialThemeValuesOf,
  PartialValuesOf,
  PartSpec,
  PartSpecs,
  Recipe,
  RecipeConfig,
  RecipeStyleHandles,
  RecipeVariantProps,
  SlotRecipe,
  SlotRecipeConfig,
  SlotRecipeStyleHandles,
  SlotVariantDefinitions,
  SlotVariantSelection,
  Stability,
  StateEntry,
  StateSelectors,
  StateVocabulary,
  StyleHandle,
  StyleObject,
  StylePart,
  ThemeAtRules,
  ThemeExtra,
  ThemeOptions,
  ThemeProperties,
  ThemeValuesOf,
  TokenContract,
  TokenContractOptions,
  VarAssignments,
  VariantAttributes,
  VariantDefinitions,
  VariantSelection,
} from "dx-styles";
import type { StylingManifest } from "dx-styles/manifest";

type Shape = { readonly bg: null; readonly gap: { readonly $default: "4px" } };
type States = { readonly open: true; readonly side: readonly ["top", "bottom"] };
type Specs = { readonly root: { readonly states: readonly ["open"] } };
type Variants = { size: { lg: { gap: number }; sm: { gap: number } } };
type SlotVariants = { size: { sm: { root: { gap: number } } } };

// Contracts and themes.
export declare const contractLeaf: ContractLeaf;
export declare const contractObject: ContractObject;
export declare const contractShape: ContractShape;
export declare const contractValues: ContractValues<Shape>;
export declare const cssEmptyValue: CssEmptyValue;
export declare const cssValue: CssValue;
export declare const cssVar: CssVar;
export declare const globalThemeOptions: GlobalThemeOptions;
export declare const partialContractValues: PartialContractValues<Shape>;
export declare const partialThemeValuesOf: PartialThemeValuesOf<TokenContract<Shape>>;
export declare const partialValuesOf: PartialValuesOf<TokenContract<Shape>>;
export declare const stability: Stability;
export declare const themeAtRules: ThemeAtRules;
export declare const themeExtra: ThemeExtra;
export declare const themeOptions: ThemeOptions;
export declare const themeProperties: ThemeProperties;
export declare const themeValuesOf: ThemeValuesOf<TokenContract<Shape>>;
export declare const tokenContract: TokenContract<Shape>;
export declare const tokenContractOptions: TokenContractOptions;
export declare const varAssignments: VarAssignments;

// Parts and states.
export declare const anyPart: AnyPart;
export declare const block: Block<"acme", States, Specs>;
export declare const blockMeta: BlockMeta<"acme", States, Specs>;
export declare const extension: Extension<typeof block, Specs, { readonly busy: true }>;
export declare const extensionWithoutStates: Extension<typeof block, Specs>;
export declare const extensionWithNoStates: Extension<typeof block, Specs, {}>;
export declare const extensionMeta: ExtensionMeta<"acme">;
export declare const part: Part<States, "open">;
export declare const partSpec: PartSpec<"open">;
export declare const anyPartSpec: PartSpec;
export declare const partSpecs: PartSpecs<"open">;
export declare const anyPartSpecs: PartSpecs;
export declare const stateEntry: StateEntry;
export declare const stateSelectors: StateSelectors<States, "side">;
export declare const stateVocabulary: StateVocabulary;

// Styles and recipes.
export declare const cssClassName: CssClassName;
export declare const keyframeFrame: KeyframeFrame;
export declare const keyframesConfig: KeyframesConfig;
export declare const keyframesName: KeyframesName;
export declare const recipe: Recipe<Variants>;
export declare const anyRecipe: Recipe;
export declare const recipeConfig: RecipeConfig<Variants>;
export declare const anyRecipeConfig: RecipeConfig;
export declare const recipeStyleHandles: RecipeStyleHandles<{ size?: "lg" | "sm" }>;
export declare const anyRecipeStyleHandles: RecipeStyleHandles;
export declare const recipeVariantProps: RecipeVariantProps<typeof recipe>;
export declare const slotRecipe: SlotRecipe<"root" | "title", SlotVariants>;
export declare const slotRecipeOfSlots: SlotRecipe<"root" | "title">;
export declare const anySlotRecipe: SlotRecipe;
export declare const slotRecipeConfig: SlotRecipeConfig<"root", SlotVariants>;
export declare const slotRecipeConfigOfSlots: SlotRecipeConfig<"root">;
export declare const anySlotRecipeConfig: SlotRecipeConfig;
export declare const slotRecipeStyleHandles: SlotRecipeStyleHandles<
  "root" | "title",
  { size?: "sm" }
>;
export declare const slotRecipeStyleHandlesOfSlots: SlotRecipeStyleHandles<"root" | "title">;
export declare const anySlotRecipeStyleHandles: SlotRecipeStyleHandles;
export declare const slotVariantDefinitions: SlotVariantDefinitions<"root">;
export declare const slotVariantSelection: SlotVariantSelection<SlotVariants>;
export declare const styleHandle: StyleHandle;
export declare const styleObject: StyleObject;
export declare const stylePart: StylePart;
export declare const variantAttributes: VariantAttributes<{ size?: "lg" | "sm" }>;
export declare const anyVariantAttributes: VariantAttributes;
export declare const variantDefinitions: VariantDefinitions;
export declare const variantSelection: VariantSelection<Variants>;

// Variants of a form that this version does not write. The types that a library's declarations
// print take any value in an axis, so that an application on an older 2.x reads the declarations
// of a newer one.
export declare const laterRecipe: Recipe<{ size: { sm: 1 } }>;
export declare const laterSelection: VariantSelection<{ size: { sm: 1 } }>;
export declare const laterSlotRecipe: SlotRecipe<"root", { size: { sm: 1 } }>;
export declare const laterSlotSelection: SlotVariantSelection<{ size: { sm: 1 } }>;

// The plugin, the check of the cascade and the styling manifest.
export declare const cascadeOptions: CascadeOptions;
export declare const cascadeProblem: CascadeProblem;
export declare const cascadeReport: CascadeReport;
export declare const checkCascadeOptions: CheckCascadeOptions;
export declare const dxStylesProcessorOptions: DxStylesProcessorOptions;
export declare const stylingManifest: StylingManifest;
