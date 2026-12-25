<template>
  <div class="mascot-container" :class="`state-${mood}`" aria-hidden="true">
    <div class="mascot-blob"></div>
    <div class="mascot-body">
      <div class="mascot-face">
        <div class="eye left">
          <span class="pupil"></span>
          <span class="shine"></span>
        </div>
        <div class="eye right">
          <span class="pupil"></span>
          <span class="shine"></span>
        </div>
      </div>
      <div class="mascot-mouth"></div>
      <div class="mascot-hands">
        <span class="hand hand-left"></span>
        <span class="hand hand-right"></span>
      </div>
    </div>
    <div class="sparkles">
      <span></span>
      <span></span>
      <span></span>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  mood: 'idle' | 'password' | 'reveal'
}>()
</script>

<style scoped>
.mascot-container {
  --size: clamp(190px, 34vw, 280px);
  --shift-x: 0px;
  --tilt: 0deg;
  --pupil-scale: 1;
  --pupil-x-left: -50%;
  --pupil-y-left: -50%;
  --pupil-x-right: -50%;
  --pupil-y-right: -50%;
  position: relative;
  width: var(--size);
  aspect-ratio: 1 / 1;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.mascot-container.state-password {
  --shift-x: calc(var(--size) * 0.05);
  --tilt: 2deg;
  --pupil-x-left: calc(-50% + var(--size) * 0.07);
  --pupil-y-left: calc(-50% + var(--size) * 0.01);
  --pupil-x-right: calc(-50% + var(--size) * 0.085);
  --pupil-y-right: calc(-50% + var(--size) * 0.008);
}

.mascot-container.state-reveal {
  --pupil-scale: 1.32;
  --pupil-x-left: calc(-50% + var(--size) * 0.055);
  --pupil-y-left: calc(-50% + var(--size) * 0.008);
  --pupil-x-right: calc(-50% + var(--size) * 0.07);
  --pupil-y-right: calc(-50% + var(--size) * 0.005);
}

.mascot-blob {
  width: calc(var(--size) * 0.88);
  height: calc(var(--size) * 0.88);
  border-radius: 46% 54% 52% 48% / 58% 62% 38% 42%;
  background: radial-gradient(circle at 30% 30%, rgba(15, 94, 77, 0.16), rgba(203, 227, 218, 0.08));
  filter: blur(22px);
  transform: translateX(calc(var(--shift-x) * 0.3));
}

.mascot-body {
  position: absolute;
  width: calc(var(--size) * 0.74);
  height: calc(var(--size) * 0.74);
  border-radius: 45% 45% 40% 40% / 60% 60% 40% 40%;
  background: linear-gradient(165deg, #f5faf7 0%, #dbeee5 62%, #c3e2d4 100%);
  border: 1px solid rgba(15, 94, 77, 0.12);
  box-shadow:
    0 18px 34px -12px rgba(20, 32, 27, 0.14),
    inset 0 2px 5px rgba(255, 255, 255, 0.85);
  display: grid;
  grid-template-rows: auto 1fr;
  place-items: center;
  padding: calc(var(--size) * 0.08);
  transform: translateX(var(--shift-x)) rotate(var(--tilt));
  transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
  animation: float 6s ease-in-out infinite;
}

.mascot-face {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 calc(var(--size) * 0.05);
}

.eye {
  position: relative;
  width: calc(var(--size) * 0.22);
  height: calc(var(--size) * 0.22);
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid rgba(15, 94, 77, 0.1);
  box-shadow: 0 4px 10px rgba(20, 32, 27, 0.08);
}

.eye .pupil {
  position: absolute;
  top: 50%;
  left: 50%;
  width: calc(var(--size) * 0.088);
  height: calc(var(--size) * 0.088);
  border-radius: 50%;
  background: #14201b;
  transform: translate(var(--pupil-x-left), var(--pupil-y-left)) scale(var(--pupil-scale));
  transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.eye.right .pupil {
  transform: translate(var(--pupil-x-right), var(--pupil-y-right)) scale(var(--pupil-scale));
}

.eye .shine {
  position: absolute;
  top: 28%;
  left: 34%;
  width: calc(var(--size) * 0.036);
  height: calc(var(--size) * 0.036);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.92);
}

.mascot-container.state-idle .eye.left .pupil {
  animation: pupil-drift-left 6.5s ease-in-out infinite;
}

.mascot-container.state-idle .eye.right .pupil {
  animation: pupil-drift-right 6.5s ease-in-out infinite;
}

.mascot-mouth {
  margin-top: calc(var(--size) * 0.04);
  width: calc(var(--size) * 0.19);
  height: calc(var(--size) * 0.09);
  border-radius: 0 0 50% 50%;
  background: linear-gradient(180deg, rgba(15, 94, 77, 0.55), rgba(15, 94, 77, 0.78));
  transition: height 0.3s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.mascot-container.state-reveal .mascot-mouth {
  height: calc(var(--size) * 0.16);
  border-radius: 45% 45% 55% 55%;
}

.mascot-hands {
  width: 100%;
  margin-top: calc(var(--size) * 0.04);
  display: flex;
  justify-content: space-between;
  padding: 0 calc(var(--size) * 0.08);
}

.hand {
  width: calc(var(--size) * 0.16);
  height: calc(var(--size) * 0.11);
  border-radius: 60% 40% 50% 50%;
  background: linear-gradient(120deg, rgba(15, 94, 77, 0.18), rgba(100, 168, 153, 0.42));
  box-shadow: inset 0 1px 3px rgba(255, 255, 255, 0.7);
  animation: hand-wave 5.5s ease-in-out infinite;
}

.hand-right {
  transform: scaleX(-1);
  animation-delay: 1.2s;
}

.sparkles {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.sparkles span {
  position: absolute;
  width: calc(var(--size) * 0.06);
  height: calc(var(--size) * 0.06);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(15, 94, 77, 0.28), rgba(15, 94, 77, 0));
  animation: twinkle 6.5s ease-in-out infinite;
}

.sparkles span:nth-child(1) { top: 12%; left: 16%; }
.sparkles span:nth-child(2) { top: 10%; right: 10%; animation-delay: 1.8s; }
.sparkles span:nth-child(3) { bottom: 12%; right: 18%; animation-delay: 3.1s; }

@keyframes float {
  0%, 100% { transform: translateX(var(--shift-x)) rotate(var(--tilt)) translateY(0px); }
  50% { transform: translateX(calc(var(--shift-x) + 3px)) rotate(var(--tilt)) translateY(-8px); }
}

@keyframes hand-wave {
  0%, 100% { transform: rotate(0deg) scale(1); }
  50% { transform: rotate(5deg) scale(1.03); }
}

@keyframes twinkle {
  0%, 100% { opacity: 0.2; transform: scale(0.6); }
  50% { opacity: 0.9; transform: scale(1); }
}

@keyframes pupil-drift-left {
  0%, 100% { transform: translate(-50%, -50%) scale(var(--pupil-scale)); }
  25% { transform: translate(calc(-50% + 9px), calc(-50% - 5px)) scale(var(--pupil-scale)); }
  55% { transform: translate(calc(-50% - 7px), calc(-50% + 3px)) scale(var(--pupil-scale)); }
  75% { transform: translate(calc(-50% + 5px), calc(-50% + 4px)) scale(var(--pupil-scale)); }
}

@keyframes pupil-drift-right {
  0%, 100% { transform: translate(-50%, -50%) scale(var(--pupil-scale)); }
  25% { transform: translate(calc(-50% + 6px), calc(-50% - 4px)) scale(var(--pupil-scale)); }
  55% { transform: translate(calc(-50% - 10px), calc(-50% + 3px)) scale(var(--pupil-scale)); }
  75% { transform: translate(calc(-50% + 7px), calc(-50% + 2px)) scale(var(--pupil-scale)); }
}

@media (max-width: 1023px) {
  .mascot-container {
    --size: 76px;
  }
}
</style>
