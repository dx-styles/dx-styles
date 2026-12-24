// What an application does with a kit that names every type of dx-styles. A line that ends in
// `// error` must fail to compile, with the text after it in the message, and every other
// line must compile, in every 2.x. A minor may take what an `// error` line has: it changes
// that line then.
import * as kit from "acme-kit";
import {
  assignVars,
  type ContractValues,
  createGlobalTheme,
  createRecipeStyleHandles,
  createSlotRecipeStyleHandles,
  createTheme,
  css,
  type CssValue,
  extendParts,
  keyframes,
  recipe,
  type RecipeConfig,
  type RecipeVariantProps,
  slotRecipe,
  splitRecipeProps,
  splitSlotRecipeProps,
  type StyleHandle,
  type ThemeOptions,
} from "dx-styles";

type Same<TLeft, TRight> =
  (<T>() => T extends TLeft ? 1 : 2) extends <T>() => T extends TRight ? 1 : 2 ? true : false;

export const same: [
  // The published 2.0.0 has this key, and `css()` of one copy takes the handles of another.
  Same<keyof StyleHandle, "__dxStyles">,
  Same<RecipeVariantProps<typeof kit.recipe>, { size?: "lg" | "sm" }>,
  Same<typeof kit.recipeStyleHandles.variants.size.sm, StyleHandle>,
  Same<typeof kit.slotRecipeStyleHandles.slots.title, StyleHandle | undefined>,
] = [true, true, true, true];

css(kit.styleHandle, kit.styleObject, kit.stylePart, kit.cssClassName, kit.varAssignments);
css(kit.recipeStyleHandles.root, kit.recipeStyleHandles.variants.size.sm, { gap: 1 });
css(kit.slotRecipeStyleHandles.slots.root, kit.slotRecipeStyleHandles.variants.size.sm.title);
css(kit.anyRecipeStyleHandles.variants.any.value, kit.anySlotRecipeStyleHandles.slots.any);
css(kit.slotRecipeStyleHandlesOfSlots.variants.any.value.root);
keyframes(kit.keyframesConfig);

createRecipeStyleHandles(kit.recipe).variants.size.lg;
createSlotRecipeStyleHandles(kit.slotRecipe).slots.title;
splitRecipeProps(kit.recipe, { id: "x", size: "sm" }).variantProps.size;
splitSlotRecipeProps(kit.slotRecipe, { id: "x", size: "sm" }).otherProps.id;
kit.recipe(kit.recipeVariantProps);
kit.recipe(kit.variantSelection);
kit.slotRecipe(kit.slotVariantSelection).title;
kit.laterRecipe({ size: "sm" });
kit.laterSlotRecipe({ size: "sm" }).root;
recipe(kit.recipeConfig)({ size: "sm" });
recipe({ variants: kit.variantDefinitions });
slotRecipe(kit.slotRecipeConfig)({ size: "sm" }).root;
slotRecipe({ parts: kit.block, variants: kit.slotVariantDefinitions })().root;
kit.variantAttributes["data-size"]?.trim();
kit.stylingManifest.recipes[0]?.variants[0]?.values[0]?.selector?.trim();
export const config: RecipeConfig<{ size: { sm: object } }> = {
  base: { gap: 0 },
  compoundVariants: [{ css: { gap: 0 }, size: "sm" }],
  defaultVariants: { size: "sm" },
  variants: { size: { sm: {} } },
};

export const value: CssValue = 1;
export const themeOptions: ThemeOptions = {};
export const values: ContractValues<{ bg: null }> = { bg: "red" };
createTheme(kit.tokenContract, { bg: "red" });
createTheme(kit.tokenContract, kit.themeValuesOf, kit.themeOptions);
createGlobalTheme(":root", kit.tokenContract, kit.partialThemeValuesOf, kit.globalThemeOptions);
assignVars(kit.tokenContract, { bg: 1 });
assignVars(kit.tokenContract, kit.partialValuesOf);
extendParts(kit.block, { root: { states: ["open"] } }).root.is.open;

// The types that the kit names without their parameters: a default that changes gives them
// another meaning.
createRecipeStyleHandles(kit.anyRecipe).variants.any.value;
createSlotRecipeStyleHandles(kit.anySlotRecipe).slots.any;
createSlotRecipeStyleHandles(kit.anySlotRecipe).variants.any.value.any;
createSlotRecipeStyleHandles(kit.slotRecipeOfSlots).variants.any.value.root;
css(kit.anyRecipeConfig.variants?.any.value, kit.anySlotRecipeConfig.variants?.any.value.any);
css(kit.slotRecipeConfigOfSlots.variants?.any.value.root);
export const noStates: Same<typeof kit.extensionWithoutStates, typeof kit.extensionWithNoStates> =
  true;
kit.anyPartSpec.states?.includes("open");
kit.anyPartSpecs.root.states?.includes("open");
kit.anyVariantAttributes["data-any"]?.trim();

kit.recipe({ size: "xl" }); // error TS2322: Type '"xl"' is not assignable
kit.recipe({ size: null }); // error TS2322: Type 'null' is not assignable
kit.recipeStyleHandles.variants.sizze; // error TS2551: Property 'sizze' does not exist
kit.recipeStyleHandles.variants.size.xl; // error TS2339: Property 'xl' does not exist
kit.slotRecipeStyleHandles.slots.titel; // error TS2551: Did you mean 'title'?
createRecipeStyleHandles(kit.recipe).variants.size.xl; // error TS2339: Property 'xl' does not exist
splitRecipeProps(kit.recipe, { size: "xl" as const }); // error TS2322: Type '"xl"' is not assignable
kit.variantAttributes["data-sizze"]; // error TS2551: Property 'data-sizze' does not exist
export const handle: StyleHandle = {}; // error TS2741: Property '__dxStyles' is missing
