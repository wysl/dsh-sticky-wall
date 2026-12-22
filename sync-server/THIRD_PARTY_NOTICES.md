# Third-party notices

## `vendor/sticky-wall/` — `@wysl/dsh-sticky-wall` v0.4.0

`vendor/sticky-wall/index.js`, `routes.js`, `sync.js`, `package.json` and `LICENSE` are a copy of
`@wysl/dsh-sticky-wall@0.4.0` (https://github.com/wysl/dsh-sticky-wall), licensed under the MIT
License (see `vendor/sticky-wall/LICENSE`).

Local change in this repository: at the end of `vendor/sticky-wall/index.js` we appended a small
factory export (`createStickyOperations`) plus re-exports of `normalizeLabelDefs` / `PLUGIN_VERSION`.
No upstream business logic was modified. This lets the standalone sync center reuse the plugin's
own operations, validation, cascade, recurrence and import state machine against an injected
store instead of touching the plugin's original package at runtime.

The upstream authors' copyright notices are retained in `vendor/sticky-wall/LICENSE`:
Copyright (c) 2026 xia-sc; Copyright (c) 2026 wysl (modifications and additions).

When upgrading the upstream plugin, re-copy those files from the new version and re-append the
factory export; check the protocol version returned by `GET /sync/ping` and the 16-operation
whitelist in `server.mjs`.

## Runtime dependencies

- `pg` (MIT) — installed via `npm ci --omit=dev`; see `package-lock.json` for the resolved versions.

## Container base image

- `node:22-alpine` (official Docker image; contains Node.js and Alpine Linux components under
  their respective licenses).
- `postgres:15-alpine` is referenced by the Compose file and the bundled Kubernetes manifest as
  the PostgreSQL server image (not bundled in this repository).
