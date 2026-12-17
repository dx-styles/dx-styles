"use client";
// A client component module that imports its styles from a directive-free module.
import { createElement, type ReactNode } from "react";

import { clientSplitRoot } from "./client-split.styles";

export function ClientSplit(props: { readonly children?: ReactNode }) {
  return createElement("div", { className: clientSplitRoot }, props.children);
}
