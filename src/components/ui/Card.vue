<script setup lang="ts">
defineSlots<{
  header?: () => unknown
  default?: () => unknown
  footer?: () => unknown
}>()
</script>

<template>
  <section class="paper-card overflow-hidden">
    <header
      v-if="$slots.header"
      class="border-b border-paper-line px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-paper-subtle sm:px-6"
    >
      <slot name="header" />
    </header>

    <div class="px-5 py-5 sm:px-6">
      <slot />
    </div>

    <footer
      v-if="$slots.footer"
      class="border-t border-paper-line bg-paper-soft px-5 py-4 text-sm text-paper-secondary sm:px-6"
    >
      <slot name="footer" />
    </footer>
  </section>
</template>
