#!/usr/bin/env node
// Device token admin CLI for dsh-sticky-sync.
// Run inside the pod (DATABASE_URL is injected by the Deployment):
//   node scripts/token.mjs create --device "cloud-hk-1" --scope rw
//   node scripts/token.mjs list
//   node scripts/token.mjs revoke --id <uuid>

import { createHash, randomBytes } from 'node:crypto'
import pg from 'pg'

const { Pool } = pg

const DATABASE_URL = process.env.DATABASE_URL || ''
if (!DATABASE_URL) {
  console.error('DATABASE_URL is required (run this inside the dsh-sticky-sync pod)')
  process.exit(1)
}

const pool = new Pool({ connectionString: DATABASE_URL, max: 3 })

const USAGE = `Usage:
  node scripts/token.mjs create --device <name> [--scope rw|ro] [--owner default]
  node scripts/token.mjs list [--owner default]
  node scripts/token.mjs revoke --id <uuid>`

function parseArgs(argv) {
  const out = { _: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=')
      if (eq > 0) {
        out[arg.slice(2, eq)] = arg.slice(eq + 1)
      } else {
        const key = arg.slice(2)
        const next = argv[i + 1]
        if (next === undefined || next.startsWith('--')) out[key] = true
        else { out[key] = next; i += 1 }
      }
    } else {
      out._.push(arg)
    }
  }
  return out
}

function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex')
}

function fmtTime(value) {
  if (!value) return '-'
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().replace('T', ' ').replace(/\.\d+Z$/, 'Z')
}

function requireString(value, name) {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${name} is required`)
  return value.trim()
}

async function create(args) {
  const device = requireString(args.device, '--device')
  if (device.length > 120) throw new Error('--device must be at most 120 characters')
  const scope = args.scope === undefined ? 'rw' : String(args.scope)
  if (scope !== 'rw' && scope !== 'ro') throw new Error('--scope must be rw or ro')
  const owner = args.owner === undefined ? 'default' : requireString(args.owner, '--owner')

  const token = `dsw_sync_${randomBytes(24).toString('hex')}`
  const hash = sha256Hex(token)
  const result = await pool.query(
    `INSERT INTO sync_tokens (owner_id, device_name, token_hash, scope)
     VALUES ($1, $2, $3, $4)
     RETURNING id, owner_id, device_name, scope, created_at`,
    [owner, device, hash, scope],
  )
  const row = result.rows[0]
  console.log('Device token created. The plaintext token is shown ONCE — store it now.')
  console.log(`  id:          ${row.id}`)
  console.log(`  owner_id:    ${row.owner_id}`)
  console.log(`  device_name: ${row.device_name}`)
  console.log(`  scope:       ${row.scope}`)
  console.log(`  created_at:  ${fmtTime(row.created_at)}`)
  console.log(`  token:       ${token}`)
}

async function list(args) {
  const owner = args.owner === undefined ? null : requireString(args.owner, '--owner')
  const result = owner
    ? await pool.query(
      `SELECT id, owner_id, device_name, scope, last_seen_at, revoked_at, created_at
         FROM sync_tokens WHERE owner_id = $1
        ORDER BY created_at DESC`, [owner])
    : await pool.query(
      `SELECT id, owner_id, device_name, scope, last_seen_at, revoked_at, created_at
         FROM sync_tokens
        ORDER BY created_at DESC`)
  if (result.rows.length === 0) {
    console.log('No device tokens issued yet.')
    return
  }
  const rows = result.rows.map((r) => ({
    id: r.id,
    owner: r.owner_id,
    device_name: r.device_name,
    scope: r.scope,
    last_seen_at: fmtTime(r.last_seen_at),
    revoked_at: r.revoked_at ? fmtTime(r.revoked_at) : '-',
    created_at: fmtTime(r.created_at),
  }))
  const columns = ['id', 'owner', 'device_name', 'scope', 'last_seen_at', 'revoked_at', 'created_at']
  const widths = columns.map((col) => Math.max(col.length, ...rows.map((r) => String(r[col]).length)))
  const line = (cells) => cells.map((cell, i) => String(cell).padEnd(widths[i])).join('  ')
  console.log(line(columns))
  console.log(line(widths.map((w) => '-'.repeat(w))))
  for (const row of rows) console.log(line(columns.map((col) => row[col])))
}

async function revoke(args) {
  const id = requireString(args.id, '--id')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('--id must be a token UUID (see list)')
  }
  const result = await pool.query(
    `UPDATE sync_tokens SET revoked_at = NOW()
      WHERE id = $1 AND revoked_at IS NULL
      RETURNING id, device_name, token_hash, revoked_at`,
    [id],
  )
  if (result.rows.length === 0) {
    const existing = await pool.query('SELECT revoked_at FROM sync_tokens WHERE id = $1', [id])
    if (existing.rows.length === 0) throw new Error(`no token with id ${id}`)
    throw new Error(`token ${id} was already revoked at ${fmtTime(existing.rows[0].revoked_at)}`)
  }
  const row = result.rows[0]
  await pool.query('SELECT pg_notify($1, $2)', ['sticky_token_revoked', row.token_hash])
  console.log(`Revoked token ${row.id} (${row.device_name}) at ${fmtTime(row.revoked_at)}. Active SSE connections were signalled to disconnect.`)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const command = args._[0]
  if (!command || command === 'help' || args.help) {
    console.log(USAGE)
    if (!command) process.exitCode = 2
    return
  }
  if (command === 'create') await create(args)
  else if (command === 'list') await list(args)
  else if (command === 'revoke') await revoke(args)
  else throw new Error(`unknown command "${command}"\n${USAGE}`)
}

main().catch((err) => {
  console.error(`error: ${err && err.message ? err.message : err}`)
  process.exitCode = 1
}).finally(() => {
  pool.end().catch(() => {})
})
