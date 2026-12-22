<script>
  import { box as contosoBox, theme as contosoTheme } from "contoso";
  import { box as globexBox, theme as globexTheme } from "globex";
  import { box as northwindBox, theme as northwindTheme } from "northwind";
  import { box as acmeBox, theme as acmeTheme } from "acme";

  const classes = [acmeTheme, acmeBox, northwindTheme, northwindBox, contosoTheme, contosoBox, globexTheme, globexBox].join(" ");
</script>

<div id="probe" class={classes}>probe</div>
