"use client";

import dynamic from "next/dynamic";

// The kits come through a client component.
export default dynamic(() => import("../probe"));
