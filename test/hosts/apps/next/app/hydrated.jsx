"use client";

import { useEffect } from "react";

/** Marks the page once React has hydrated it. */
export default function Hydrated() {
  useEffect(() => {
    document.body.dataset.hydrated = "yes";
  }, []);
  return null;
}
