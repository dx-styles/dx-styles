"use client";

import { useEffect } from "react";

export default function Hydrated() {
  useEffect(() => {
    document.body.dataset.hydrated = "yes";
  }, []);
  return null;
}
