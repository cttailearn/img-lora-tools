<script setup lang="ts">
const props = defineProps<{
  src: string
  alt?: string
}>()
</script>

<template>
  <div class="wrap">
    <img class="img" :src="props.src" :alt="props.alt ?? 'preview'" />
  </div>
</template>

<style scoped>
.wrap {
  height: 100%;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(0, 0, 0, 0.16);
  overflow: hidden;
  display: grid;
  place-items: center;
  position: relative;
}

.img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  display: block;
  image-rendering: auto;
}
</style>

