export interface SpherePalette {
  id: string
  name: string
  mood: string
  swatch: string
  ring: string
  glow: string
  sphere: string
  emissive: string
  core: string
  particle: string
  keyLight: string
  rimLight: string
}

export const SPHERE_PALETTES: SpherePalette[] = [
  {
    id: 'pine-mist',
    name: '苔原晨霧',
    mood: '沈穩呼吸・自然回神',
    swatch: '#34D399',
    ring: '#34D399',
    glow: 'rgba(52, 211, 153, 0.34)',
    sphere: '#34D399',
    emissive: '#0D9488',
    core: '#A7F3D0',
    particle: '#6EE7B7',
    keyLight: '#D1FAE5',
    rimLight: '#2DD4BF',
  },
  {
    id: 'deep-lagoon',
    name: '靜謐深海',
    mood: '清澈理性・長程專注',
    swatch: '#38BDF8',
    ring: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.32)',
    sphere: '#38BDF8',
    emissive: '#0369A1',
    core: '#BAE6FD',
    particle: '#7DD3FC',
    keyLight: '#E0F2FE',
    rimLight: '#22D3EE',
  },
  {
    id: 'twilight-mist',
    name: '暮色紫嵐',
    mood: '柔和放鬆・靈感整理',
    swatch: '#A78BFA',
    ring: '#A78BFA',
    glow: 'rgba(167, 139, 250, 0.32)',
    sphere: '#A78BFA',
    emissive: '#6D28D9',
    core: '#DDD6FE',
    particle: '#C4B5FD',
    keyLight: '#EDE9FE',
    rimLight: '#F472B6',
  },
  {
    id: 'warm-amber',
    name: '琥珀餘暉',
    mood: '暖光包覆・溫柔啟動',
    swatch: '#FBBF24',
    ring: '#FBBF24',
    glow: 'rgba(251, 191, 36, 0.3)',
    sphere: '#FBBF24',
    emissive: '#B45309',
    core: '#FDE68A',
    particle: '#FCD34D',
    keyLight: '#FEF3C7',
    rimLight: '#FB7185',
  },
  {
    id: 'moonstone',
    name: '月光銀灰',
    mood: '極簡留白・純粹靜心',
    swatch: '#CBD5E1',
    ring: '#E2E8F0',
    glow: 'rgba(203, 213, 225, 0.28)',
    sphere: '#CBD5E1',
    emissive: '#475569',
    core: '#F8FAFC',
    particle: '#E2E8F0',
    keyLight: '#F1F5F9',
    rimLight: '#94A3B8',
  },
]

export function getSpherePalette(index?: number): SpherePalette {
  const total = SPHERE_PALETTES.length
  const safe = typeof index === 'number' && Number.isFinite(index) ? Math.round(index) : 0
  return SPHERE_PALETTES[((safe % total) + total) % total]
}
