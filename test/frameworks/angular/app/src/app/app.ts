import { Component } from "@angular/core";
import { RouterLink, RouterOutlet } from "@angular/router";
import { tag } from "@acme/styles/modules/tag";

@Component({
  selector: "app-root",
  imports: [RouterLink, RouterOutlet],
  template: `
    <nav>
      <a id="to-home" routerLink="/">Home</a>
      <a id="to-lazy" routerLink="/lazy">Lazy</a>
    </nav>
    <!-- Stays on every route and uses a class whose CSS only the component of /lazy carries. -->
    <span id="borrowed-tag" [class]="tag">Tag</span>
    <router-outlet />
  `,
})
export class App {
  protected readonly tag = tag;
}
