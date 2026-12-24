// An application that knows the library by its emitted declarations. A line that
// ends in `// error` must fail to compile, and every other line must compile.
import {
  attributesOf,
  buttonVars,
  chip,
  compactToolbar,
  configuredFieldStyles,
  configuredSeparatorStyles,
  dark,
  defaults,
  dragToolbar,
  emptyRing,
  fullToolbar,
  gridHandles,
  overflowMenuAttributes,
  overflowMenuHandles,
  overflowMenuStyles,
  overflowToolbar,
  overflowVars,
  plainToolbarStyles,
  ringColor,
  separator,
  separatorHandles,
  separatorStyles,
  setSome,
  tokens,
  toolbar,
  toolbarHandles,
  toolbarItemStyles,
  toolbarParts,
  toolbarStyles,
  toolbarVars,
} from "acme-kit";
import {
  type AnyPart,
  assignVars,
  createTheme,
  createTokenContract,
  css,
  type CssVar,
  recipe,
  type RecipeVariantProps,
  slotRecipe,
  splitRecipeProps,
  type VarAssignments,
  variantAttributes,
} from "dx-styles";

export const leaves: readonly CssVar[] = [
  tokens.color.bg,
  tokens.color.primary,
  buttonVars.bgHover,
  toolbarVars.gap,
  ringColor,
];
export const assignments: readonly VarAssignments[] = [
  compactToolbar,
  emptyRing,
  assignVars(tokens, { color: { bg: "red" } }),
  setSome(toolbarVars, { gap: 0 }),
];
css(compactToolbar, { color: buttonVars.bg });
createTheme(tokens, { color: { bg: "white", fg: "black" } });
createTheme(defaults, { color: { bg: "white" } }, { name: dark, partial: true });
createTheme(defaults, { color: { bgg: "white" } }, { partial: true }); // error
createTheme(tokens, { color: { fg: "black" } }); // error
assignVars(tokens, { color: { bgg: "red" } }); // error
buttonVars.bgg; // error

export const parts: readonly AnyPart[] = [
  chip.root,
  dragToolbar.dragHandle,
  fullToolbar.overflowMenu,
  separator.root,
  toolbar.item,
  toolbarParts.root,
];
export const selectors: readonly string[] = [
  chip.root.is.open,
  dragToolbar.item.is.dragging,
  dragToolbar.item.is.size.small,
  fullToolbar.item.not.overflowing,
  fullToolbar.root.is.side.top,
  overflowToolbar.item.is.focused,
  overflowToolbar.item.is.priority.high,
  overflowToolbar.item.when.open,
  overflowToolbar.overflowMenu.is.side.any,
  overflowVars.width,
  toolbar.item.is.focused,
  toolbar.item.is.size.any,
  toolbarParts.item.not.size.large,
  toolbar.root.not.side.any,
  toolbar.root.when.vertical,
  toolbarParts.root.is.side.top,
];
export const block: readonly ["acme-toolbar", "acme-item"] = [
  toolbar.$block.name,
  toolbarParts.$block.parts.item.className,
];
createTokenContract({ gap: null }, { declaredOn: [toolbar.root], prefix: "acme-app" });
chip.root.is.side; // error
dragToolbar.root; // error
fullToolbar.item.is.dragging; // error
overflowToolbar.item.is.priority.medium; // error
toolbar.item.is.overflowing; // error
separator.root.is.open; // error
toolbar.root.is.side.left; // error
toolbar.root.is.size; // error
toolbarParts.item.is.size.medium; // error
toolbarParts.root.is.side.left; // error

const size: RecipeVariantProps<typeof toolbarStyles> = { size: "sm" };
export const classes: readonly string[] = [
  toolbarStyles(size).item,
  toolbarStyles().fade,
  plainToolbarStyles().root,
  toolbarItemStyles(),
  overflowMenuStyles({ tone: "danger" }),
  slotRecipe({ parts: toolbar, base: { item: { gap: 0 } } })().item,
  recipe({ part: fullToolbar.overflowMenu })(),
];
export const tones: readonly (string | undefined)[] = [
  overflowMenuAttributes({ tone: "danger" })["data-tone"],
  variantAttributes(overflowMenuStyles, { tone: "danger" })["data-tone"],
  attributesOf(overflowMenuStyles, { tone: "danger" })["data-tone"],
];
attributesOf(overflowMenuStyles, { tone: "danger" })["data-ton"]; // error
overflowMenuAttributes()["data-size"]; // error
variantAttributes(overflowMenuStyles, { tone: "neutral" }); // error
toolbarStyles({ size: "lg" }); // error
toolbarStyles().itm; // error
plainToolbarStyles().fade; // error
overflowMenuStyles({ tone: "neutral" }); // error
slotRecipe({ parts: toolbar, base: { itm: { gap: 0 } } }); // error

export const plain: readonly string[] = [
  configuredFieldStyles().label,
  configuredSeparatorStyles(),
  separatorStyles(splitRecipeProps(separatorStyles, { id: "x" }).variantProps),
  splitRecipeProps(separatorStyles, { id: "x" }).otherProps.id,
];
css(
  separatorHandles.root,
  toolbarHandles.slots.fade,
  toolbarHandles.variants.size.sm.item,
  overflowMenuHandles.variants.tone.danger,
  gridHandles.variants.columns["2"].root,
  gridHandles.variants.on.true.cell,
);
separatorHandles.variants.size; // error
toolbarHandles.slots.itm; // error
toolbarHandles.variants.size.lg; // error
overflowMenuHandles.variants.tone.neutral; // error
gridHandles.variants.columns["2"].rot; // error
