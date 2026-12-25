<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import ThreeBreathingSphere, { type BreathPhase } from '@/components/ThreeBreathingSphere.vue'
import { SPHERE_PALETTES, getSpherePalette } from '@/config/spherePalettes'

const paletteIndex = ref(0)
const breathPhase = ref<BreathPhase>('inhale')

const activePalette = computed(() => getSpherePalette(paletteIndex.value))

const phaseLabelMap: Record<BreathPhase, string> = {
  inhale: '吸氣・打開專注',
  hold: '停留・安定身心',
  exhale: '吐氣・放下雜念',
  rest: '靜息・回到當下',
}

function selectPalette(index: number) {
  paletteIndex.value = index
}

function cyclePalette() {
  paletteIndex.value = (paletteIndex.value + 1) % SPHERE_PALETTES.length
}
</script>

<template>
  <section class="relative flex min-h-[calc(100dvh-72px-57px)] w-full items-center overflow-x-clip px-5 py-3 pb-24 sm:px-8 sm:py-5 sm:pb-6 lg:px-12 lg:py-6">
    <div class="mx-auto grid w-full max-w-6xl items-center gap-4 lg:grid-cols-[1.06fr_0.94fr] lg:gap-10">
      <!-- Interactive 3D Breathing Orb Stage (first on mobile for instant presence) -->
      <div class="order-1 flex flex-col items-center gap-2.5 sm:gap-3 lg:order-2">
        <div class="relative flex w-full max-w-[175px] items-center justify-center sm:max-w-[300px] lg:max-w-[345px]">
          <div
            class="pointer-events-none absolute inset-[6%] rounded-full border border-emerald-200/10"
            aria-hidden="true"
          />
          <div
            class="pointer-events-none absolute inset-[14%] rounded-full border border-emerald-200/8"
            aria-hidden="true"
          />
          <ThreeBreathingSphere
            :palette-index="paletteIndex"
            @breath-change="(p) => (breathPhase = p)"
            @sphere-click="cyclePalette"
          />
        </div>

        <!-- Subtle Breath Cue + Palette Switcher -->
        <div class="flex flex-col items-center gap-2.5">
          <div class="inline-flex items-center gap-2 rounded-full border border-emerald-200/15 bg-white/[0.04] px-3.5 py-1 text-xs font-medium text-sanctuary-secondary backdrop-blur">
            <span
              class="h-1.5 w-1.5 rounded-full transition-colors duration-500"
              :style="{ backgroundColor: activePalette.swatch }"
              aria-hidden="true"
            />
            <span>{{ phaseLabelMap[breathPhase] }}</span>
          </div>

          <div class="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="氛圍光色選擇">
            <button
              v-for="(palette, idx) in SPHERE_PALETTES"
              :key="palette.id"
              type="button"
              :aria-pressed="paletteIndex === idx"
              :aria-label="`切換為${palette.name}`"
              :title="`${palette.name}｜${palette.mood}`"
              class="group inline-flex h-9 w-9 items-center justify-center rounded-full border transition sm:h-10 sm:w-10"
              :class="paletteIndex === idx
                ? 'border-emerald-200/50 bg-white/10'
                : 'border-white/10 bg-white/[0.03] hover:border-white/30'"
              @click="selectPalette(idx)"
            >
              <span
                class="h-4 w-4 rounded-full transition-transform duration-200 group-hover:scale-110"
                :style="{
                  backgroundColor: palette.swatch,
                  boxShadow: paletteIndex === idx ? `0 0 12px ${palette.glow}` : 'none',
                }"
              />
            </button>
          </div>
          <p class="text-[11px] tracking-wide text-sanctuary-muted">
            {{ activePalette.name }} · 拖曳旋轉，點擊切換氛圍光
          </p>
        </div>
      </div>

      <!-- Editorial Headline & Quick Actions -->
      <div class="order-2 flex flex-col items-center space-y-4 text-center lg:order-1 lg:items-start lg:space-y-6 lg:text-left">
        <div class="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300">
          <span class="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
          Quiet Focus Sanctuary
        </div>

        <div class="space-y-3 lg:space-y-4">
          <h1 class="text-[2rem] font-semibold leading-[1.15] tracking-tight text-sanctuary-text sm:text-5xl lg:text-[3.25rem]">
            讓專注，回到<br class="hidden sm:inline" />呼吸的節奏
          </h1>
          <p class="max-w-lg text-sm leading-relaxed text-sanctuary-secondary sm:text-base lg:text-lg">
            在靜謐聲景與 3D 呼吸球陪伴下，卸下螢幕雜訊，用最溫柔穩定的步調進入深度工作。
          </p>
        </div>

        <div class="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:gap-3">
          <RouterLink
            to="/setup"
            class="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-emerald-400 px-7 py-3 text-sm font-semibold text-[#07110E] shadow-lg shadow-emerald-950/50 transition hover:bg-emerald-300 active:scale-[0.98]"
          >
            開始規劃專注
            <svg class="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 10h12m-5-5l5 5-5 5" />
            </svg>
          </RouterLink>

          <RouterLink
            :to="{ name: 'timer', query: { m: '25', intent: 'sprint', title: '番茄衝刺' } }"
            class="inline-flex min-h-[48px] items-center justify-center rounded-full border border-emerald-200/20 bg-white/[0.05] px-6 py-3 text-sm font-semibold text-sanctuary-text backdrop-blur transition hover:border-emerald-200/40 hover:bg-white/[0.1] active:scale-[0.98]"
          >
            25 分鐘快速開始
          </RouterLink>
        </div>

        <dl class="grid w-full max-w-lg grid-cols-3 gap-4 border-t border-emerald-200/10 pt-3.5 text-left sm:pt-5">
          <div>
            <dt class="text-[11px] font-medium uppercase tracking-[0.14em] text-sanctuary-muted">呼吸節律</dt>
            <dd class="mt-1 text-sm font-semibold text-sanctuary-text tabular-nums">8 秒循環</dd>
          </div>
          <div>
            <dt class="text-[11px] font-medium uppercase tracking-[0.14em] text-sanctuary-muted">環境音景</dt>
            <dd class="mt-1 text-sm font-semibold text-sanctuary-text tabular-nums">4 組串流</dd>
          </div>
          <div>
            <dt class="text-[11px] font-medium uppercase tracking-[0.14em] text-sanctuary-muted">沉浸模式</dt>
            <dd class="mt-1 text-sm font-semibold text-sanctuary-text">極簡零干擾</dd>
          </div>
        </dl>
      </div>
    </div>
  </section>
</template>
