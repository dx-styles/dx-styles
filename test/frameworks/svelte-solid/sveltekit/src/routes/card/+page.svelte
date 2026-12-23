<script lang="ts">
  import { Card, cardInternals, cardVars } from "@acme/svelte";
</script>

<Card id="card" title="Card">Text</Card>
<Card id="card-gap" title="Card" gap="20px">Text</Card>

<!-- The library's contracts as this build has them. -->
<output id="contracts">{JSON.stringify({ cardInternals, cardVars })}</output>
