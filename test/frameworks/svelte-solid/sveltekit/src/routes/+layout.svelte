<script lang="ts">
  import "../layers.css";
  import "@acme/styles/acme.css";
  import "../app.css";

  let { children } = $props();
</script>

<nav>
  <a id="to-home" href="/">Home</a>
  <a id="to-card" href="/card">Card</a>
</nav>
{@render children()}
