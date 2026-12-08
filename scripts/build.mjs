import { build } from 'vite'

// Ship both entry points without changing the original Vercel URL.
// Type-check once in npm run build; each Vite/PWA output has its own scope.
await build()
process.env.FLOWNEST_MOUNT_BUILD = '1'
await build()
