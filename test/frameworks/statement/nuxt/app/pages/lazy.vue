<script setup>
import { onMounted, shallowRef } from "vue";

const Probe = shallowRef();

onMounted(async () => {
  Probe.value = (await import("../Probe.vue")).default;
});
</script>

<template>
  <div><component :is="Probe" v-if="Probe" /></div>
</template>
