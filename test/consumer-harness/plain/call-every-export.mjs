// Imports the root entry without the plugin and without a DOM, as server
// rendering does, and calls every value export once. Runs under Node and Bun.
import * as dxStyles from "dx-styles";

const box = dxStyles.defineParts("plain-box", { root: { states: ["open"] } }, { states: { open: true } });
const boxStyles = dxStyles.recipe({
  part: box.root,
  variants: { wide: { true: { color: "red" } } },
  variantAttributes: true,
});
const contract = dxStyles.createTokenContract({ color: { fg: null } }, { prefix: "plain" });
const buttonRecipe = dxStyles.recipe({
  base: { display: "flex" },
  variants: { tone: { brand: { color: "red" } } },
});
const fieldRecipe = dxStyles.slotRecipe({
  slots: ["root", "label"],
  base: { root: { display: "grid" }, label: { fontWeight: 600 } },
  variants: { size: { sm: { label: { fontSize: 12 } } } },
});

const calls = {
  assignVars: () => dxStyles.assignVars(contract, { color: { fg: "black" } }),
  createGlobalTheme: () =>
    dxStyles.createGlobalTheme(":root", contract, { color: { fg: "black" } }),
  createRecipeStyleHandles: () => dxStyles.createRecipeStyleHandles(buttonRecipe),
  createSlotRecipeStyleHandles: () => dxStyles.createSlotRecipeStyleHandles(fieldRecipe),
  createStyleHandle: () => dxStyles.createStyleHandle("plain_root"),
  createTheme: () => dxStyles.createTheme(contract, { color: { fg: "black" } }),
  createTokenContract: () => contract,
  createVar: () => dxStyles.createVar(),
  css: () => dxStyles.css({ color: "red" }),
  cx: () => dxStyles.cx("a", false, "b"),
  defineParts: () => box,
  dxStylesProcessors: () => dxStyles.dxStylesProcessors({ cascade: { layer: "plain" } }),
  emptyValue: () => dxStyles.emptyValue,
  extendParts: () => dxStyles.extendParts(box, { badge: { states: ["open"] } }),
  fallbackVar: () => dxStyles.fallbackVar(contract.color.fg, "black"),
  keyframes: () => dxStyles.keyframes({ from: { opacity: 0 }, to: { opacity: 1 } }),
  parseVarRef: () => dxStyles.parseVarRef(contract.color.fg),
  recipe: () => buttonRecipe({ tone: "brand" }),
  setVar: () => dxStyles.setVar(dxStyles.createVar(), "1px"),
  slotRecipe: () => fieldRecipe({ size: "sm" }),
  splitRecipeProps: () => dxStyles.splitRecipeProps(buttonRecipe, { tone: "brand", id: "x" }),
  splitSlotRecipeProps: () => dxStyles.splitSlotRecipeProps(fieldRecipe, { size: "sm", id: "x" }),
  variantAttributes: () => dxStyles.variantAttributes(boxStyles, { wide: true }),
  varName: () => dxStyles.varName(dxStyles.createVar()),
};

const exported = Object.keys(dxStyles).sort();
const called = Object.keys(calls).sort();

if (JSON.stringify(exported) !== JSON.stringify(called)) {
  throw new Error(
    `Every value export needs a call here: exported ${exported.join(", ")}; called ${called.join(", ")}.`,
  );
}

const results = Object.fromEntries(called.map((name) => [name, calls[name]()]));

console.log(JSON.stringify(results));
