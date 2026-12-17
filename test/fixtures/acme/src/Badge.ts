import { createElement, type ReactNode } from "react";

import { badge } from "./badge.styles";

/** A component with no directive, rendered on the server. */
export function Badge(props: { readonly children?: ReactNode }) {
  return createElement("span", { className: badge }, props.children);
}
