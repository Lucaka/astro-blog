<script setup lang="ts">
// Ultra-minimal charge counter: only the numeric "n / 5" pill, then it fades.
defineProps<{
  show: boolean;
  count: number;
  target: number;
}>();
</script>

<template>
  <Transition name="dyson-charge-fade">
    <p
      v-if="show"
      class="pointer-events-none fixed top-[calc(clamp(14px,3vw,24px)+var(--safe-t)+3.75rem)] left-1/2 z-20 -translate-x-1/2 rounded-full border border-line bg-hud/80 px-3.5 py-1.5 font-mono text-sm tracking-[0.08em] text-ink backdrop-blur-hud max-sm:top-[calc(12px+var(--safe-t)+7.35rem)]"
      role="status"
      aria-live="polite"
    >
      {{ count }} / {{ target }}
    </p>
  </Transition>
</template>

<style scoped>
.dyson-charge-fade-enter-active,
.dyson-charge-fade-leave-active {
  transition: opacity 0.28s ease;
}
.dyson-charge-fade-enter-from,
.dyson-charge-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .dyson-charge-fade-enter-active,
  .dyson-charge-fade-leave-active {
    transition-duration: 0.01s;
  }
}
</style>
