<template>
  <section class="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
    <p class="font-mono text-xs font-semibold uppercase tracking-[0.25em] text-paper-pine">404</p>
    <h1 class="text-3xl font-semibold tracking-tight text-paper-ink">找不到頁面</h1>
    <p class="max-w-sm text-sm text-paper-secondary">這個連結似乎失效了，回到首頁繼續你的專注節奏。</p>
    <router-link
      to="/"
      class="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-full bg-paper-pine px-6 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover"
    >
      回到首頁
    </router-link>
  </section>
</template>
