#!/usr/bin/env node
// Zero-dependency assembler: concatenates src/client/*.js in lexical order into client.js.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const SRC_DIR = join(ROOT, 'src', 'client')
const OUT_FILE = join(ROOT, 'client.js')

const parts = readdirSync(SRC_DIR)
  .filter((name) => name.endsWith('.js'))
  .sort()

if (parts.length === 0) {
  console.error('[build-client] no source modules found in src/client/')
  process.exit(1)
}

const content = parts.map((name) => readFileSync(join(SRC_DIR, name), 'utf8')).join('\n')
writeFileSync(OUT_FILE, content, 'utf8')
console.log(`[build-client] assembled ${parts.length} modules -> client.js (${content.length} bytes)`)
