#!/usr/bin/env node
// Syncs plugin core files (index.js, routes.js, sync.js) into sync-server/vendor/sticky-wall/
// and appends the standalone createStickyOperations factory export so sync-server always runs
// the exact same validation & state machine as the plugin.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const VENDOR_DIR = join(ROOT, 'sync-server', 'vendor', 'sticky-wall')

const FACTORY_FOOTER = `
// --- Standalone sync-center additions (this vendored copy only; upstream file ends above) ---
// Reuse the exact same operations / validation state machine as the plugin, but against an
// injected store + configRef, without mounting any DSH tools or routes.
export function createStickyOperations({ ctx, store, configRef }) {
  const built = createOperations(ctx, store, configRef, () => {}, { current: null })
  return built.operations
}

export { normalizeLabelDefs, PLUGIN_VERSION }
`

mkdirSync(VENDOR_DIR, { recursive: true })
for (const file of ['routes.js', 'sync.js']) {
  copyFileSync(join(ROOT, file), join(VENDOR_DIR, file))
}
const rawIndex = readFileSync(join(ROOT, 'index.js'), 'utf8').replace(/\s+$/, '')
writeFileSync(join(VENDOR_DIR, 'index.js'), `${rawIndex}\n${FACTORY_FOOTER}`, 'utf8')
console.log('[sync-vendor] synced index.js (+factory export), routes.js, sync.js -> sync-server/vendor/sticky-wall/')
