<script setup lang="ts">
function followDial(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  const surface = event.currentTarget as HTMLElement
  const bounds = surface.getBoundingClientRect()
  surface.style.setProperty('--poster-y', ((event.clientX - bounds.left) / bounds.width - .5) * 5 + 'deg')
  surface.style.setProperty('--poster-x', ((event.clientY - bounds.top) / bounds.height - .5) * -5 + 'deg')
}
function resetDial(event: PointerEvent) {
  const surface = event.currentTarget as HTMLElement
  surface.style.removeProperty('--poster-y')
  surface.style.removeProperty('--poster-x')
}
function touchDial(event: PointerEvent) {
  if (event.pointerType !== 'touch') return
  const surface = event.currentTarget as HTMLElement
  surface.toggleAttribute('data-art-touch',event.type === 'pointerdown')
}
</script>

<template>
  <div class="focus-entry">
    <main class="flex flex-col items-center px-6 pb-[env(safe-area-inset-bottom)]">
      <section class="w-full max-w-6xl py-12 md:py-20">
        <div class="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div class="space-y-8">
            <div class="space-y-4">
              <h1 class="focus-heading">
                專注的節奏，由你決定
              </h1>
              <p class="max-w-xl text-lg leading-relaxed text-slate-600">
                FlowNest 為你準備了合適的專注模式與氛圍，只要一個按鈕，就能安排下一段理想的專注時光。
              </p>
            </div>

            <router-link
              to="/setup"
              class="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-emerald-300 via-emerald-400 to-emerald-500 px-8 py-3 text-base font-semibold text-slate-900 shadow-lg transition hover:shadow-xl hover:brightness-110 active:scale-[0.98]"
            >
              立即開始專注
            </router-link>
          </div>

          <div class="focus-print" aria-hidden="true" @pointermove.passive="followDial" @pointerleave="resetDial" @pointerdown.passive="touchDial" @pointerup.passive="touchDial" @pointercancel.passive="touchDial">
          <svg class="focus-dial" viewBox="0 0 460 460">
            <circle cx="230" cy="230" r="214" fill="#dbebd9"/>
            <circle cx="230" cy="230" r="185" fill="#f6f4e9" stroke="#174538" stroke-width="1"/>
            <circle cx="230" cy="230" r="165" fill="none" stroke="#497062" stroke-width="7" pathLength="96" stroke-dasharray="1 3"/>
            <circle cx="230" cy="230" r="143" fill="none" stroke="#aec1a8"/>
            <g class="focus-hand">
              <path d="M230 106 A124 124 0 0 1 354 230" fill="none" stroke="#398159" stroke-width="20" stroke-linecap="round"/>
              <circle cx="230" cy="106" r="8" fill="#174538"/>
            </g>
            <path d="M194 230h72m-36-36v72" stroke="#174538" stroke-width="1"/>
            <circle cx="230" cy="230" r="9" fill="#174538"/>
            <circle class="focus-pulse" cx="230" cy="230" r="31" fill="none" stroke="#397c57" stroke-width="2"/>
          </svg>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>


<style scoped>
.focus-entry { background: #f6f4e9; color: #17362d; min-height: 80svh; }
.focus-heading { color: #17362d; font-family: Georgia, "Noto Serif TC", serif; font-size: clamp(2.5rem, 6vw, 5.5rem); font-weight: 800; line-height: 1.14; letter-spacing: -.065em; max-width: 9em; }
.focus-dial { width: min(100%, 30rem); justify-self: center; }
.focus-hand { transform-origin: 230px 230px; animation: focus-dial-in 1.1s cubic-bezier(.18,.7,.3,1) both; }
@keyframes focus-dial-in { from { transform: rotate(-90deg); } }
@media (max-width: 1023px) { .focus-dial { width: min(78vw, 24rem); } }
@media (prefers-reduced-motion: reduce) { .focus-hand { animation: none; } }
.focus-print { justify-self:center; max-width:100%; }
.focus-dial { display:block; transition:transform .24s ease; }
.focus-print:hover .focus-dial { transform:perspective(680px) rotateY(var(--poster-y,0deg)) rotateX(var(--poster-x,0deg)); }
.focus-print[data-art-touch] .focus-dial { transform:scale(.985); }
.focus-pulse { transform-origin:230px 230px; animation: dial-pulse 1.9s ease-in-out 2; opacity:.48; }
@keyframes dial-pulse { 45% { opacity:.86; transform:scale(1.16); } }
@media (prefers-reduced-motion: reduce) { .focus-pulse { animation:none; } .focus-print:hover .focus-dial,.focus-print[data-art-touch] .focus-dial { transform:none; transition:none; } }
</style>
