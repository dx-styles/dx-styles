import type { Routes } from "@angular/router";

import { Home } from "./home";

export const routes: Routes = [
  { path: "", component: Home },
  {
    path: "lazy",
    loadComponent: () => import("./lazy").then((module) => module.Lazy),
  },
  {
    path: "mistakes",
    loadComponent: () => import("./mistakes").then((module) => module.Mistakes),
  },
];
