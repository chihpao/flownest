<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { loadThree } from '@/utils/loadThree'
import { getSpherePalette, type SpherePalette } from '@/config/spherePalettes'
import type * as THREEType from 'three'

export type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'rest'

const props = withDefaults(defineProps<{
  paletteIndex?: number
  paused?: boolean
  interactive?: boolean
  reducedMotion?: boolean
}>(), {
  paletteIndex: 0,
  paused: false,
  interactive: true,
  reducedMotion: undefined,
})

const emit = defineEmits<{
  (e: 'breath-change', phase: BreathPhase): void
  (e: 'sphere-click'): void
}>()

const rootEl = ref<HTMLDivElement | null>(null)
const canvasHost = ref<HTMLDivElement | null>(null)
const isLoading = ref(true)
const useCssFallback = ref(false)

const activePalette = computed<SpherePalette>(() => getSpherePalette(props.paletteIndex))

const fallbackOrbStyle = computed(() => {
  const p = activePalette.value
  return {
    background: `radial-gradient(circle at 34% 30%, ${p.core} 0%, ${p.sphere} 42%, ${p.emissive} 78%, rgba(7,17,14,0.6) 100%)`,
    boxShadow: `0 0 64px ${p.glow}, inset 0 -18px 40px rgba(7, 17, 14, 0.45), inset 0 12px 26px rgba(255, 255, 255, 0.35)`,
  }
})

type ThreeModule = typeof THREEType
let THREE: ThreeModule | null = null

let renderer: THREEType.WebGLRenderer | null = null
let scene: THREEType.Scene | null = null
let camera: THREEType.PerspectiveCamera | null = null
let orbGroup: THREEType.Group | null = null
let mainSphere: THREEType.Mesh<THREEType.SphereGeometry, THREEType.MeshPhysicalMaterial> | null = null
let innerCore: THREEType.Mesh<THREEType.SphereGeometry, THREEType.ShaderMaterial> | null = null
let haloRing: THREEType.Mesh<THREEType.TorusGeometry, THREEType.MeshBasicMaterial> | null = null
let keyLight: THREEType.DirectionalLight | null = null
let rimLight: THREEType.DirectionalLight | null = null
let breathLight: THREEType.PointLight | null = null
let floatingParticles: THREEType.Points<THREEType.BufferGeometry, THREEType.ShaderMaterial> | null = null
let cosmicDust: THREEType.Points<THREEType.BufferGeometry, THREEType.PointsMaterial> | null = null
let alphaTexture: THREEType.Texture | null = null

// Target & current palette colors for smooth GPU-friendly transitions
let targetSphereColor: THREEType.Color | null = null
let targetEmissiveColor: THREEType.Color | null = null
let targetCoreColor: THREEType.Color | null = null
let targetParticleColor: THREEType.Color | null = null
let targetKeyColor: THREEType.Color | null = null
let targetRimColor: THREEType.Color | null = null

let rafId = 0
let lastFrameMs = 0
let elapsedBreathSec = 0
let elapsedDriftSec = 0
let currentBreathPhase: BreathPhase = 'inhale'
let isVisibleOnScreen = true
let isDocVisible = true
let systemReducedMotion = false
let contextLost = false
let disposed = false

// Pointer parallax + drag rotation state
const hoverTarget = { x: 0, y: 0 }
const hoverCurrent = { x: 0, y: 0 }
const dragTarget = { x: 0, y: 0 }
const dragCurrent = { x: 0, y: 0 }
let pointerDown = false
let pointerDragged = false
let pointerId: number | null = null
let downX = 0
let downY = 0
let lastX = 0
let lastY = 0
let dragAxis: 'none' | 'horizontal' | 'vertical' = 'none'

let resizeObserver: ResizeObserver | null = null
let intersectionObserver: IntersectionObserver | null = null
let reducedMotionQuery: MediaQueryList | null = null

function isReduced(): boolean {
  return props.reducedMotion ?? systemReducedMotion
}

function setTargetPalette(index?: number) {
  if (!THREE) return
  const p = getSpherePalette(index)
  targetSphereColor = new THREE.Color(p.sphere)
  targetEmissiveColor = new THREE.Color(p.emissive)
  targetCoreColor = new THREE.Color(p.core)
  targetParticleColor = new THREE.Color(p.particle)
  targetKeyColor = new THREE.Color(p.keyLight)
  targetRimColor = new THREE.Color(p.rimLight)
}

function applyPaletteImmediate() {
  if (
    !targetSphereColor ||
    !targetEmissiveColor ||
    !targetCoreColor ||
    !targetParticleColor ||
    !targetKeyColor ||
    !targetRimColor
  ) {
    return
  }
  if (mainSphere) {
    mainSphere.material.color.copy(targetSphereColor)
    mainSphere.material.emissive.copy(targetEmissiveColor)
  }
  if (innerCore) {
    innerCore.material.uniforms.uColor.value.copy(targetCoreColor)
  }
  if (haloRing) {
    haloRing.material.color.copy(targetParticleColor)
  }
  if (floatingParticles) {
    floatingParticles.material.uniforms.uColor.value.copy(targetParticleColor)
  }
  if (cosmicDust) {
    cosmicDust.material.color.copy(targetParticleColor)
  }
  if (keyLight) keyLight.color.copy(targetKeyColor)
  if (rimLight) rimLight.color.copy(targetRimColor)
  if (breathLight) breathLight.color.copy(targetCoreColor)
}

function computeBreath(t: number): { intensity: number; phase: BreathPhase } {
  const cycle = 8.0
  const p = ((t % cycle) + cycle) % cycle / cycle
  if (p < 0.4) {
    const k = p / 0.4
    return { intensity: 0.5 * (1 - Math.cos(Math.PI * k)), phase: 'inhale' }
  }
  if (p < 0.5) {
    return { intensity: 1.0, phase: 'hold' }
  }
  if (p < 0.9) {
    const k = (p - 0.5) / 0.4
    return { intensity: 1 - 0.5 * (1 - Math.cos(Math.PI * k)), phase: 'exhale' }
  }
  return { intensity: 0.0, phase: 'rest' }
}

function makeSoftDotTexture(ThreeRef: ThreeModule, size = 64): THREEType.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const r = size / 2
  const g = ctx.createRadialGradient(r, r, 0, r, r, r)
  g.addColorStop(0.0, 'rgba(255,255,255,1)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.65)')
  g.addColorStop(1.0, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(r, r, r, 0, Math.PI * 2)
  ctx.fill()
  const tex = new ThreeRef.CanvasTexture(canvas)
  tex.minFilter = ThreeRef.LinearFilter
  tex.magFilter = ThreeRef.LinearFilter
  tex.wrapS = tex.wrapT = ThreeRef.ClampToEdgeWrapping
  return tex
}

function createSceneObjects(ThreeRef: ThreeModule, sceneRef: THREEType.Scene, isMobile: boolean) {
  const segs = isMobile ? 40 : 56
  const particleCount = isMobile ? 340 : 680
  const dustCount = isMobile ? 200 : 380
  const palette = getSpherePalette(props.paletteIndex)

  orbGroup = new ThreeRef.Group()
  sceneRef.add(orbGroup)

  // Outer translucent jade/glass orb
  const sphereGeo = new ThreeRef.SphereGeometry(2.12, segs, segs)
  const sphereMat = new ThreeRef.MeshPhysicalMaterial({
    color: new ThreeRef.Color(palette.sphere),
    emissive: new ThreeRef.Color(palette.emissive),
    emissiveIntensity: 0.34,
    roughness: 0.18,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.84,
  })
  mainSphere = new ThreeRef.Mesh(sphereGeo, sphereMat)
  orbGroup.add(mainSphere)

  // Inner soft luminous Fresnel core
  const coreGeo = new ThreeRef.SphereGeometry(1.52, isMobile ? 24 : 32, isMobile ? 24 : 32)
  const coreMat = new ThreeRef.ShaderMaterial({
    uniforms: {
      uColor: { value: new ThreeRef.Color(palette.core) },
      uIntensity: { value: 0.5 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      precision mediump float;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndotv = clamp(dot(vNormal, vViewDir), 0.0, 1.0);
        float core = pow(ndotv, 1.5);
        float rim = pow(1.0 - ndotv, 2.2) * 0.55;
        float alpha = (core * 0.52 + rim) * (0.65 + uIntensity * 0.45);
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: ThreeRef.AdditiveBlending,
    depthWrite: false,
  })
  innerCore = new ThreeRef.Mesh(coreGeo, coreMat)
  orbGroup.add(innerCore)

  // Subtle orbital halo ring
  const ringGeo = new ThreeRef.TorusGeometry(2.48, 0.012, 12, isMobile ? 72 : 112)
  const ringMat = new ThreeRef.MeshBasicMaterial({
    color: new ThreeRef.Color(palette.particle),
    transparent: true,
    opacity: 0.28,
    blending: ThreeRef.AdditiveBlending,
    depthWrite: false,
  })
  haloRing = new ThreeRef.Mesh(ringGeo, ringMat)
  haloRing.rotation.x = Math.PI * 0.42
  haloRing.rotation.y = Math.PI * 0.14
  orbGroup.add(haloRing)

  // Floating breath-synced shader particles
  const pPos = new Float32Array(particleCount * 3)
  const pSize = new Float32Array(particleCount)
  const pSeed = new Float32Array(particleCount)
  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3
    const radius = 2.35 + Math.random() * 1.55
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    pPos[i3] = radius * Math.sin(phi) * Math.cos(theta)
    pPos[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta)
    pPos[i3 + 2] = radius * Math.cos(phi)
    pSize[i] = Math.random() * 3.0 + 1.4
    pSeed[i] = Math.random() * Math.PI * 2
  }
  const pGeo = new ThreeRef.BufferGeometry()
  pGeo.setAttribute('position', new ThreeRef.BufferAttribute(pPos, 3))
  pGeo.setAttribute('aSize', new ThreeRef.BufferAttribute(pSize, 1))
  pGeo.setAttribute('aSeed', new ThreeRef.BufferAttribute(pSeed, 1))

  const pMat = new ThreeRef.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBreath: { value: 0.3 },
      uColor: { value: new ThreeRef.Color(palette.particle) },
      uDpr: { value: Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2) },
    },
    vertexShader: `
      precision mediump float;
      attribute float aSize;
      attribute float aSeed;
      varying float vAlpha;
      uniform float uTime;
      uniform float uBreath;
      uniform float uDpr;
      void main() {
        vec3 pos = position * (0.94 + uBreath * 0.14);
        pos.x += sin(uTime * 0.42 + aSeed * 3.0) * 0.14;
        pos.y += cos(uTime * 0.36 + aSeed * 2.4) * 0.12;
        pos.z += sin(uTime * 0.28 + aSeed * 1.8) * 0.10;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = clamp(aSize * uDpr * (22.0 / max(-mv.z, 1.0)), 1.5, 16.0);
        gl_Position = projectionMatrix * mv;
        float twinkle = 0.45 + 0.55 * sin(uTime * 1.6 + aSeed * 5.0);
        vAlpha = (0.28 + uBreath * 0.38) * twinkle;
      }
    `,
    fragmentShader: `
      precision mediump float;
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = length(c);
        if (d > 0.5) discard;
        float glow = exp(-d * 6.5);
        gl_FragColor = vec4(uColor, vAlpha * glow);
      }
    `,
    transparent: true,
    blending: ThreeRef.AdditiveBlending,
    depthWrite: false,
  })
  floatingParticles = new ThreeRef.Points(pGeo, pMat)
  orbGroup.add(floatingParticles)

  // Distant ambient dust
  const dPos = new Float32Array(dustCount * 3)
  for (let i = 0; i < dustCount; i++) {
    const i3 = i * 3
    const radius = 3.8 + Math.random() * 3.2
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    dPos[i3] = radius * Math.sin(phi) * Math.cos(theta)
    dPos[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta)
    dPos[i3 + 2] = radius * Math.cos(phi)
  }
  const dGeo = new ThreeRef.BufferGeometry()
  dGeo.setAttribute('position', new ThreeRef.BufferAttribute(dPos, 3))
  alphaTexture = makeSoftDotTexture(ThreeRef, 64)
  const dMat = new ThreeRef.PointsMaterial({
    color: new ThreeRef.Color(palette.particle),
    size: isMobile ? 0.1 : 0.085,
    transparent: true,
    opacity: 0.24,
    alphaMap: alphaTexture,
    blending: ThreeRef.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  })
  cosmicDust = new ThreeRef.Points(dGeo, dMat)
  sceneRef.add(cosmicDust)

  // Clean 3-point + hemisphere lighting (NO shadow maps)
  const hemi = new ThreeRef.HemisphereLight(0xd1fae5, 0x052e23, 0.72)
  sceneRef.add(hemi)

  keyLight = new ThreeRef.DirectionalLight(palette.keyLight, 1.4)
  keyLight.position.set(5, 6, 6)
  sceneRef.add(keyLight)

  rimLight = new ThreeRef.DirectionalLight(palette.rimLight, 1.15)
  rimLight.position.set(-5, -2.5, -5)
  sceneRef.add(rimLight)

  breathLight = new ThreeRef.PointLight(palette.core, 1.35, 16, 1.6)
  breathLight.position.set(1.2, 1.8, 3.6)
  sceneRef.add(breathLight)
}

function updateRendererSize() {
  if (!renderer || !camera || !canvasHost.value) return
  const width = canvasHost.value.clientWidth
  const height = canvasHost.value.clientHeight || width
  if (width <= 0 || height <= 0) return
  const isMobile = window.innerWidth < 768
  const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2)
  renderer.setPixelRatio(dpr)
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  if (floatingParticles) {
    floatingParticles.material.uniforms.uDpr.value = dpr
  }
  if (isReduced()) {
    renderSingleFrame(0)
  }
}

function lerpColors(factor: number) {
  if (
    !targetSphereColor ||
    !targetEmissiveColor ||
    !targetCoreColor ||
    !targetParticleColor ||
    !targetKeyColor ||
    !targetRimColor
  ) {
    return
  }
  if (mainSphere) {
    mainSphere.material.color.lerp(targetSphereColor, factor)
    mainSphere.material.emissive.lerp(targetEmissiveColor, factor)
  }
  if (innerCore) {
    innerCore.material.uniforms.uColor.value.lerp(targetCoreColor, factor)
  }
  if (haloRing) {
    haloRing.material.color.lerp(targetParticleColor, factor)
  }
  if (floatingParticles) {
    floatingParticles.material.uniforms.uColor.value.lerp(targetParticleColor, factor)
  }
  if (cosmicDust) {
    cosmicDust.material.color.lerp(targetParticleColor, factor)
  }
  if (keyLight) keyLight.color.lerp(targetKeyColor, factor)
  if (rimLight) rimLight.color.lerp(targetRimColor, factor)
  if (breathLight) breathLight.color.lerp(targetCoreColor, factor)
}

function renderSingleFrame(delta: number) {
  if (!renderer || !scene || !camera || !orbGroup || !mainSphere || contextLost) return

  const reduced = isReduced()
  if (!reduced) {
    const speedFactor = props.paused ? 0.14 : 1.0
    elapsedBreathSec += delta * speedFactor
    elapsedDriftSec += delta * (props.paused ? 0.18 : 1.0)
  }

  const { intensity, phase } = reduced ? { intensity: 0.45, phase: 'inhale' as BreathPhase } : computeBreath(elapsedBreathSec)
  if (phase !== currentBreathPhase && !props.paused) {
    currentBreathPhase = phase
    emit('breath-change', phase)
  }

  const colorFactor = reduced ? 1 : 1 - Math.exp(-3.8 * delta)
  lerpColors(colorFactor)

  const damp = reduced ? 1 : 1 - Math.exp(-6.5 * delta)
  hoverCurrent.x += (hoverTarget.x - hoverCurrent.x) * damp
  hoverCurrent.y += (hoverTarget.y - hoverCurrent.y) * damp
  dragCurrent.x += (dragTarget.x - dragCurrent.x) * damp
  dragCurrent.y += (dragTarget.y - dragCurrent.y) * damp

  // Gentle spring back after drag release
  if (!pointerDown && !reduced) {
    const returnFactor = 1 - Math.exp(-1.1 * delta)
    dragTarget.x *= 1 - returnFactor
    dragTarget.y *= 1 - returnFactor
  }

  const scale = 0.94 + intensity * 0.12
  mainSphere.scale.setScalar(scale)
  mainSphere.material.emissiveIntensity = 0.28 + intensity * 0.28

  if (innerCore) {
    innerCore.scale.setScalar(0.92 + intensity * 0.15)
    innerCore.material.uniforms.uIntensity.value = intensity
  }

  if (haloRing) {
    haloRing.scale.setScalar(0.98 + intensity * 0.08)
    haloRing.rotation.z = elapsedDriftSec * 0.18
    haloRing.material.opacity = 0.18 + intensity * 0.22
  }

  orbGroup.rotation.y = elapsedDriftSec * 0.16 + dragCurrent.x + hoverCurrent.x * 0.22
  orbGroup.rotation.x = Math.sin(elapsedDriftSec * 0.22) * 0.08 + dragCurrent.y - hoverCurrent.y * 0.16
  orbGroup.position.y = reduced ? 0 : Math.sin(elapsedDriftSec * 0.45) * 0.08

  if (floatingParticles) {
    floatingParticles.material.uniforms.uTime.value = elapsedDriftSec
    floatingParticles.material.uniforms.uBreath.value = intensity
    floatingParticles.rotation.y = elapsedDriftSec * 0.06
  }

  if (cosmicDust) {
    cosmicDust.rotation.y = -elapsedDriftSec * 0.04
    cosmicDust.rotation.x = elapsedDriftSec * 0.02
    cosmicDust.material.opacity = 0.18 + intensity * 0.14
  }

  if (breathLight) {
    breathLight.intensity = 1.05 + intensity * 0.85
    breathLight.position.set(
      Math.cos(elapsedDriftSec * 0.35) * 2.2,
      Math.sin(elapsedDriftSec * 0.28) * 1.4,
      3.8
    )
  }

  camera.position.x = hoverCurrent.x * 0.26
  camera.position.y = hoverCurrent.y * 0.18
  camera.lookAt(0, 0, 0)

  renderer.render(scene, camera)
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

function startLoop() {
  if (disposed || !renderer || contextLost || rafId) return
  if (isReduced() || !isDocVisible || !isVisibleOnScreen) return
  lastFrameMs = performance.now()
  const tick = (now: number) => {
    if (disposed || !renderer || contextLost || isReduced() || !isDocVisible || !isVisibleOnScreen) {
      rafId = 0
      return
    }
    const delta = Math.min(Math.max((now - lastFrameMs) / 1000, 0.001), 0.05)
    lastFrameMs = now
    renderSingleFrame(delta)
    rafId = requestAnimationFrame(tick)
  }
  rafId = requestAnimationFrame(tick)
}

function syncLoopState() {
  if (isReduced()) {
    stopLoop()
    renderSingleFrame(0)
  } else if (isDocVisible && isVisibleOnScreen && !contextLost && renderer) {
    startLoop()
  } else {
    stopLoop()
  }
}

function handleVisibilityChange() {
  isDocVisible = document.visibilityState === 'visible'
  syncLoopState()
}

function handleReducedMotionChange() {
  systemReducedMotion = Boolean(reducedMotionQuery?.matches)
  syncLoopState()
}

function handlePointerDown(event: PointerEvent) {
  if (!props.interactive || !rootEl.value) return
  pointerDown = true
  pointerDragged = false
  pointerId = event.pointerId
  downX = lastX = event.clientX
  downY = lastY = event.clientY
  dragAxis = 'none'
}

function handlePointerMove(event: PointerEvent) {
  if (!props.interactive || !rootEl.value) return
  const rect = rootEl.value.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return

  if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
    hoverTarget.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    hoverTarget.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
  }

  if (!pointerDown || (pointerId !== null && event.pointerId !== pointerId)) return

  const totalDx = event.clientX - downX
  const totalDy = event.clientY - downY
  if (dragAxis === 'none' && (Math.abs(totalDx) > 5 || Math.abs(totalDy) > 5)) {
    dragAxis = Math.abs(totalDx) >= Math.abs(totalDy) ? 'horizontal' : 'vertical'
    if (dragAxis === 'horizontal') {
      pointerDragged = true
      try { rootEl.value.setPointerCapture(event.pointerId) } catch {}
    }
  }

  if (dragAxis === 'horizontal' || (event.pointerType === 'mouse' && Math.hypot(totalDx, totalDy) > 6)) {
    pointerDragged = true
    const dx = event.clientX - lastX
    const dy = event.clientY - lastY
    dragTarget.x = Math.max(-1.6, Math.min(1.6, dragTarget.x + dx * 0.008))
    dragTarget.y = Math.max(-0.85, Math.min(0.85, dragTarget.y + dy * 0.006))
  }
  lastX = event.clientX
  lastY = event.clientY
}

function handlePointerEnd(event: PointerEvent) {
  if (!pointerDown) return
  const wasTap = !pointerDragged && Math.hypot(event.clientX - downX, event.clientY - downY) < 6
  if (pointerId !== null && rootEl.value) {
    try { rootEl.value.releasePointerCapture(pointerId) } catch {}
  }
  pointerDown = false
  pointerId = null
  dragAxis = 'none'
  if (wasTap && props.interactive && event.type === 'pointerup') {
    emit('sphere-click')
  }
}

function handlePointerLeave() {
  hoverTarget.x = 0
  hoverTarget.y = 0
}

function handleContextLost(event: Event) {
  event.preventDefault()
  contextLost = true
  useCssFallback.value = true
  stopLoop()
}

function handleContextRestored() {
  contextLost = false
  useCssFallback.value = false
  syncLoopState()
}

watch(() => props.paletteIndex, (idx) => {
  setTargetPalette(idx)
  if (isReduced()) {
    applyPaletteImmediate()
    renderSingleFrame(0)
  }
})

watch(() => props.reducedMotion, () => {
  syncLoopState()
})

onMounted(async () => {
  await nextTick()
  const host = canvasHost.value
  const root = rootEl.value
  if (!host || !root) {
    useCssFallback.value = true
    isLoading.value = false
    return
  }

  reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  systemReducedMotion = reducedMotionQuery.matches
  reducedMotionQuery.addEventListener('change', handleReducedMotionChange)
  isDocVisible = document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', handleVisibilityChange)

  try {
    const ThreeRef = await loadThree()
    if (disposed) return
    THREE = ThreeRef

    const isMobile = window.innerWidth < 768
    renderer = new ThreeRef.WebGLRenderer({
      antialias: !isMobile,
      alpha: true,
      powerPreference: 'default',
    })
    renderer.shadowMap.enabled = false
    renderer.toneMapping = ThreeRef.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.1
    renderer.outputColorSpace = ThreeRef.SRGBColorSpace
    renderer.setClearColor(0x000000, 0)
    renderer.domElement.className = 'h-full w-full block select-none'
    renderer.domElement.setAttribute('aria-hidden', 'true')
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost)
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored)

    host.appendChild(renderer.domElement)

    scene = new ThreeRef.Scene()
    camera = new ThreeRef.PerspectiveCamera(34, 1, 0.1, 40)
    camera.position.set(0, 0, 10.0)

    setTargetPalette(props.paletteIndex)
    createSceneObjects(ThreeRef, scene, isMobile)
    applyPaletteImmediate()

    resizeObserver = new ResizeObserver(() => updateRendererSize())
    resizeObserver.observe(host)

    intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisibleOnScreen = entries.some((e) => e.isIntersecting)
        syncLoopState()
      },
      { threshold: 0.05 }
    )
    intersectionObserver.observe(root)

    root.addEventListener('pointerdown', handlePointerDown)
    root.addEventListener('pointermove', handlePointerMove)
    root.addEventListener('pointerup', handlePointerEnd)
    root.addEventListener('pointercancel', handlePointerEnd)
    root.addEventListener('pointerleave', handlePointerLeave)

    updateRendererSize()
    emit('breath-change', currentBreathPhase)
    renderSingleFrame(0)
    syncLoopState()
  } catch {
    useCssFallback.value = true
  } finally {
    isLoading.value = false
  }
})

onUnmounted(() => {
  disposed = true
  stopLoop()

  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (reducedMotionQuery) {
    reducedMotionQuery.removeEventListener('change', handleReducedMotionChange)
    reducedMotionQuery = null
  }
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (intersectionObserver) {
    intersectionObserver.disconnect()
    intersectionObserver = null
  }

  const root = rootEl.value
  if (root) {
    root.removeEventListener('pointerdown', handlePointerDown)
    root.removeEventListener('pointermove', handlePointerMove)
    root.removeEventListener('pointerup', handlePointerEnd)
    root.removeEventListener('pointercancel', handlePointerEnd)
    root.removeEventListener('pointerleave', handlePointerLeave)
  }

  if (alphaTexture) {
    alphaTexture.dispose()
    alphaTexture = null
  }

  if (scene) {
    scene.traverse((obj) => {
      const anyObj = obj as { geometry?: { dispose?: () => void }; material?: unknown }
      anyObj.geometry?.dispose?.()
      const mat = anyObj.material
      if (Array.isArray(mat)) {
        mat.forEach((m) => (m as { dispose?: () => void })?.dispose?.())
      } else if (mat && typeof (mat as { dispose?: () => void }).dispose === 'function') {
        ;(mat as { dispose: () => void }).dispose()
      }
    })
  }

  if (renderer) {
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost)
    renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored)
    renderer.dispose()
    renderer.domElement.parentElement?.removeChild(renderer.domElement)
    renderer = null
  }

  scene = null
  camera = null
  orbGroup = null
  mainSphere = null
  innerCore = null
  haloRing = null
  keyLight = null
  rimLight = null
  breathLight = null
  floatingParticles = null
  cosmicDust = null
  THREE = null
})
</script>

<template>
  <div
    ref="rootEl"
    class="relative mx-auto aspect-square w-full select-none"
    style="touch-action: pan-y;"
  >
    <!-- Soft ambient halo behind orb -->
    <div
      class="pointer-events-none absolute inset-[10%] rounded-full blur-3xl transition-colors duration-700"
      :style="{ backgroundColor: activePalette.glow, opacity: paused ? 0.35 : 0.65 }"
      aria-hidden="true"
    />

    <!-- WebGL Canvas Host -->
    <div
      ref="canvasHost"
      class="relative z-10 h-full w-full"
      :class="{ 'opacity-0': useCssFallback }"
      style="mask-image: radial-gradient(circle closest-side, #000 78%, transparent 99%); -webkit-mask-image: radial-gradient(circle closest-side, #000 78%, transparent 99%);"
    />

    <!-- Refined CSS Fallback when WebGL unavailable or context lost -->
    <div
      v-if="useCssFallback"
      class="absolute inset-[16%] z-10 rounded-full transition-all duration-700"
      :class="paused ? 'scale-95 opacity-80' : 'orb-css-breathe'"
      :style="fallbackOrbStyle"
      aria-hidden="true"
    />

    <!-- Subtle loading shimmer (non-blocking) -->
    <div
      v-if="isLoading && !useCssFallback"
      class="pointer-events-none absolute inset-[22%] z-20 rounded-full border border-emerald-200/15 bg-emerald-400/5 animate-pulse"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
.orb-css-breathe {
  animation: css-orb-breathe 8s ease-in-out infinite;
}

@keyframes css-orb-breathe {
  0%, 100% {
    transform: scale(0.95);
    opacity: 0.88;
  }
  40%, 50% {
    transform: scale(1.06);
    opacity: 1;
  }
}
</style>
