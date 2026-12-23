// The result of assignVars() and setVar() as React's `style`.
import { assignVars, createTokenContract, emptyValue, setVar, type VarAssignments } from "dx-styles";
import type { CSSProperties } from "react";

const tokens = createTokenContract({ color: { bg: null }, gap: null }, { prefix: "acme" });
const assignments = assignVars(tokens, { color: { bg: "red" }, gap: 8 });

export const style: CSSProperties = assignVars(tokens, { gap: 8 });
export const elements = [
  <div key="assign" style={assignVars(tokens, { gap: 8 })} />,
  <div key="set" style={setVar(tokens.gap, 8)} />,
  <div key="empty" style={setVar(tokens.gap, emptyValue)} />,
  <div key="variable" style={assignments} />,
  <div key="spread" style={{ ...assignments, ...setVar(tokens.color.bg, "blue"), color: "red" }} />,
];

// A property that marks the result as an assignment, optional or not, would make it no style.
declare const optional: VarAssignments & { readonly assignment?: true };
declare const required: VarAssignments & { readonly assignment: true };
export const branded = [
  <div key="optional" style={optional} />, // error TS2322
  <div key="required" style={required} />, // error TS2322
];
