import { Component } from "@angular/core";
import { RouterLink, RouterOutlet } from "@angular/router";

@Component({
  selector: "app-root",
  imports: [RouterLink, RouterOutlet],
  template: `
    <nav>
      <a id="to-home" routerLink="/">Home</a>
      <a id="to-lazy" routerLink="/lazy">Lazy</a>
    </nav>
    <router-outlet />
  `,
})
export class App {}
