<script setup>
import "./kit.js";
import { onMounted } from "vue";

onMounted(() => {
  document.body.dataset.hydrated = "yes";
});
</script>

<template>
  <NuxtLink id="to-eager" to="/eager" no-prefetch>eager</NuxtLink>
  <NuxtLink id="to-lazy" to="/lazy" no-prefetch>lazy</NuxtLink>
  <NuxtPage />
</template>
