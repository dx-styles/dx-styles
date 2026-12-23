import { badge, compactBadge } from "@acme/styles";
import { Badge } from "acme";
import { createElement, Fragment } from "react";

export function App() {
  return createElement(
    Fragment,
    null,
    createElement(Badge, null, "New"),
    // The package of styles that components of other frameworks use too.
    createElement(
      "span",
      { className: badge, id: "badge-compact", style: compactBadge },
      "New",
    ),
  );
}
