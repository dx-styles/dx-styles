<script setup lang="ts">
import { root } from "./tokens";
import { rootStyle } from "./toolbar";

defineProps<{ gap?: number }>();
</script>

<template>
  <div role="toolbar" :class="root" :style="rootStyle(gap)"><slot /></div>
</template>
