<script lang="ts">
  import { Card, cardInternals, cardVars, dimTheme } from "@acme/svelte";
</script>

<Card id="card" title="Card">Text</Card>
<Card id="card-gap" title="Card" gap="20px">Text</Card>
<div id="dim" class={dimTheme}><Card id="dim-card" title="Card">Text</Card></div>

<!-- The library's contracts as this build has them. -->
<output id="contracts">{JSON.stringify({ cardInternals, cardVars })}</output>
