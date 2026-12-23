<script lang="ts">
  import { darkTheme } from "@acme/styles";
  import { Badge, Button } from "@acme/svelte";

  import { appTheme, square } from "./page.styles";
</script>

<Button id="button">Save</Button>
<Button id="variants" size="sm" tone="neutral">Save</Button>
<Button id="square" class={square}>Save</Button>
<div id="hidden" class="toolbar" data-acme-hidden></div>

<Badge id="badge">New</Badge>
<Badge id="badge-color" strong color="rgb(220, 38, 38)">New</Badge>
<Badge id="badge-compact" compact>New</Badge>

<div class={darkTheme}>
  <Button id="dark">Save</Button>
  <div class={appTheme}><Button id="app-theme">Save</Button></div>
</div>
