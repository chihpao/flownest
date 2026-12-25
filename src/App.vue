<script setup lang="ts">
import { RouterView } from 'vue-router'
import AppLayout from '@/layouts/AppLayout.vue'
import SessionSyncBanner from '@/components/SessionSyncBanner.vue'
import BgmControl from '@/components/BgmControl.vue'
</script>

<template>
  <AppLayout>
    <template #banner>
      <SessionSyncBanner />
    </template>

    <RouterView v-slot="{ Component }">
      <Transition name="page-fade" mode="out-in">
        <Suspense>
          <component :is="Component" />
          <template #fallback>
            <div class="mx-auto my-12 max-w-md rounded-2xl border border-paper-line bg-paper-surface p-8 text-center text-sm text-paper-subtle">
              載入中…
            </div>
          </template>
        </Suspense>
      </Transition>
    </RouterView>
  </AppLayout>

  <BgmControl />
</template>
