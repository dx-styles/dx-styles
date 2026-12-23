import { lazy, Suspense, useEffect, useState } from "react";

const Probe = lazy(() => import("../probe"));

export default function Page() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return <Suspense>{mounted && <Probe />}</Suspense>;
}
