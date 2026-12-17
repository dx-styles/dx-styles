"use client";
// A client component module that calls dx-styles itself.
import { css, recipe } from "dx-styles";
import { createElement, type ReactNode } from "react";

const clientButtonRoot = css({ color: "rgb(0, 0, 128)", padding: "4px 8px" });
const clientButtonSize = recipe({
  base: { borderRadius: "4px" },
  variants: { size: { sm: { fontSize: "12px" }, lg: { fontSize: "16px" } } },
});

export function ClientButton(props: {
  readonly size?: "sm" | "lg";
  readonly children?: ReactNode;
}) {
  return createElement(
    "button",
    {
      className: `${clientButtonRoot} ${clientButtonSize({ size: props.size ?? "sm" })}`,
      type: "button",
    },
    props.children,
  );
}
