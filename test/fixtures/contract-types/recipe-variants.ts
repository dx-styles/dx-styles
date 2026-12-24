// What a recipe takes, and the props of a component that has one. A line that ends in
// `// error` must fail to compile, with the text after it in the message, and every other
// line must compile.
import { recipe, splitRecipeProps, type VariantSelection } from "dx-styles";

const button = recipe({
  base: { gap: 0 },
  variants: {
    columns: { 1: { gap: 1 }, 2: { gap: 2 } },
    on: { true: { gap: 3 } },
    size: { lg: { gap: 4 }, sm: { gap: 5 } },
  },
});
// The key `2` of an axis is the value "2".
button({ columns: "2" });
splitRecipeProps(button, { columns: "2" });
recipe({
  compoundVariants: [{ columns: "2", css: { gap: 0 } }],
  defaultVariants: { columns: "2" },
  variants: { columns: { 2: { gap: 0 } } },
});
export const columns: VariantSelection<{ columns: { 2: { gap: number } } }> = { columns: "2" };
button({ columns: 2 }); // error TS2322: Type 'number' is not assignable
button({ columns: "3" }); // error TS2322: Type '"3"' is not assignable

// No value but text and a boolean. A later version may take more.
button({ size: null }); // error TS2322: Type 'null' is not assignable
button({ size: {} }); // error TS2322: Type '{}' is not assignable
button({ size: ["sm"] }); // error TS2322: Type 'string[]' is not assignable
button({ on: 1 }); // error TS2322: Type 'number' is not assignable
