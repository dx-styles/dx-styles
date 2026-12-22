<script setup>
import { box as acmeBox, theme as acmeTheme } from "acme";
import { box as northwindBox, theme as northwindTheme } from "northwind";
import { box as contosoBox, theme as contosoTheme } from "contoso";
import { box as globexBox, theme as globexTheme } from "globex";

const classes = [acmeTheme, acmeBox, northwindTheme, northwindBox, contosoTheme, contosoBox, globexTheme, globexBox].join(" ");
</script>

<template>
  <div id="probe" :class="classes">probe</div>
</template>
