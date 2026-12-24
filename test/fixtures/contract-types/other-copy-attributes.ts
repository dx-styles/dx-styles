// The recipes of a kit whose types come from another copy of dx-styles. The marks are
// those of `variant-attributes.ts`.
import { button, select } from "acme-kit";
import { variantAttributes } from "dx-styles";

export const attributes: { "data-size"?: string; "data-full-width"?: string } = variantAttributes(
  button,
  { fullWidth: true, size: "sm" },
);
export const align: string | undefined = variantAttributes(select)["data-text-align"];

variantAttributes(button, { sise: "sm" }); // error: 'sise' does not exist in type
variantAttributes(button, { size: "lg" }); // error: Type '"lg"' is not assignable
variantAttributes(select, { textAlign: "sm" }); // error: Type '"sm"' is not assignable
variantAttributes(select)["data-textAlign"]; // error: Property 'data-textAlign' does not exist
