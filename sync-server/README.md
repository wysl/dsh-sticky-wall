# dsh-sticky-sync

Standalone, self-hosted synchronization center for **`@wysl/dsh-sticky-wall >= 0.4.0`**.

Run one lightweight Node.js service plus PostgreSQL, point every DSH sticky-wall plugin at it in
**Client** mode, and all devices share one wall without keeping any single PC online as the server.
Designed for home labs, small teams and anyone who wants their notes under their own database.

- **Protocol-compatible** with the plugin's Server/Client sync (`/sync/ping`, `/sync/state`, `/sync/events`, `/sync/op`).
- **Same state machine as the plugin**: the 16 write operations are executed by the plugin's own v0.4.0 code (vendored, one small factory export appended), so validation, parent/child cascade, recurrence, trash (max 50), archive and import semantics match the plugin instead of being reimplemented.
- **PostgreSQL persistence**: wall JSONB documents + per-device tokens (SHA-256 only) + audit log; every write is one row-locked transaction.
- **Real-time SSE**: `ready` on connect, `event: change` on writes via PostgreSQL `LISTEN/NOTIFY` plus an in-process fast path (multi-replica safe), `: ping` every 25 s. The LISTEN connection uses TCP keepalive + a 15 s SQL heartbeat and self-heals, with a 2 s revision safety-net poll for connected clients.
- **Per-device Bearer tokens** with `rw` / `ro` scopes; revocation kicks the device's live SSE stream immediately.
- **Docker Compose** (app + PostgreSQL + automatic DB init) and **Kubernetes** manifests (Deployment, Service, Ingress, cert-manager Certificate, optional bundled PostgreSQL StatefulSet + init SQL ConfigMap).
- Tiny footprint: Node 22, single runtime dependency `pg`; ~30–60 MB RSS.

---

## Architecture

```text
DSH clients (any region / OS) — plugin in "Client" mode
  │  HTTPS  Authorization: Bearer <per-device token>
  ▼
Ingress / reverse proxy (TLS; SSE buffering disabled, long timeouts)
  ▼
dsh-sticky-sync   Node 22, :17895
  │  /healthz (no auth)  /sync/ping  /sync/state  /sync/events (SSE)  /sync/op (16-op whitelist)
  ▼
PostgreSQL
  sync_walls        one row per owner_id: rev, tasks JSONB, trash JSONB, label_defs, workspaces
  sync_tokens       device tokens: SHA-256 hash, scope rw|ro, revoked_at, last_seen_at
  sync_audit_logs   one row per successful write operation
  LISTEN/NOTIFY     sticky_wall_changes (owner:rev), sticky_token_revoked (token_hash)
```

---

## Repository layout

```text
server.mjs                      HTTP service: auth, rate limit, 4 sync endpoints, SSE, LISTEN bridge
scripts/token.mjs               device token CLI: create / list / revoke
sql/001_init.sql                idempotent schema bootstrap (also executed by the app on startup)
vendor/sticky-wall/             plugin v0.4.0 index.js/routes.js/sync.js + appended factory export (MIT)
Dockerfile / .dockerignore      node:22-alpine image, only dependency pg
docker-compose.yml              app + PostgreSQL + automatic first-boot SQL init
.env.example                    compose environment template
k8s/                            namespace, secret example, bundled PostgreSQL + init ConfigMap,
                                Deployment, Service, Certificate, Ingress, kustomization
LICENSE / THIRD_PARTY_NOTICES.md
```

---

## Quick start — Docker Compose

Requirements: Docker Engine with Compose v2 (`docker compose`).

```bash
cp .env.example .env
# Edit .env: set POSTGRES_PASSWORD to a strong URL-safe value, e.g.
#   openssl rand -hex 24
# Optional: set TRUST_PROXY=1 when a trusted reverse proxy sits in front.

docker compose up -d --build
docker compose ps
docker compose logs -f sync          # Ctrl+C to stop following
curl -sS http://127.0.0.1:17895/healthz   # → {"ok":true}
```

What happens on first start:

1. `postgres` creates the `POSTGRES_USER` / `POSTGRES_DB` from `.env` and runs
   `sql/001_init.sql` (mounted at `/docker-entrypoint-initdb.d/10-sticky.sql`): `pgcrypto`,
   `sync_walls`, `sync_tokens`, `sync_audit_logs`, indexes and the default wall row.
   The init script runs **only when the data volume is empty**.
2. `sync` waits for `postgres` to become healthy, then starts and applies the same idempotent
   schema SQL once more (it also retries for up to 90 s if the database is not ready yet).

Issue the first device token:

```bash
docker compose exec sync node scripts/token.mjs create --device "my-laptop" --scope rw
# plaintext token is printed once; only its SHA-256 is stored
docker compose exec sync node scripts/token.mjs list
```

The app is bound to `127.0.0.1:17895` by default. For use from other devices put a TLS-terminating
reverse proxy in front (see [Reverse proxy & TLS](#reverse-proxy--tls)) and set `TRUST_PROXY=1`.

Useful compose commands:

```bash
docker compose logs -f sync
docker compose exec sync node scripts/token.mjs revoke --id <uuid>
docker compose down                 # stop; keep data volume
docker compose down -v              # stop and DELETE the database volume (re-inits on next up)
```

To use an **external PostgreSQL** with Compose instead of the bundled one: remove the `postgres`
service and `depends_on`, set `DATABASE_URL` in the `sync` environment to your server, and create
the database/role out of band.

---

## Quick start — Kubernetes

The manifests in `k8s/` are a complete self-contained deployment, including a small single-replica
PostgreSQL StatefulSet with first-boot schema initialization. For production you may prefer a
managed/external PostgreSQL — see "External PostgreSQL" below.

Prerequisites:

- `kubectl` ≥ 1.24 and a default StorageClass if you use the bundled PostgreSQL (RWO PVC, 1 GiB).
- An Ingress controller (manifests are written for **ingress-nginx**; adapt annotations/class for others).
- Optional: cert-manager + a ClusterIssuer for automatic TLS (see `k8s/certificate.yaml`).

### 1. Prepare the Secret (never commit it)

```bash
cp k8s/secret.example.yaml k8s/secret.yaml
# Edit k8s/secret.yaml:
#   - POSTGRES_PASSWORD / DATABASE_URL password → e.g. `openssl rand -hex 24` (URL-safe)
#   - DATABASE_URL host = dsh-sticky-pg for the bundled database
# k8s/secret.yaml is gitignored.
```

### 2. Set your hostname, issuer and image

- `k8s/ingress.yaml`: replace `sticky.example.com` in **both** `rules[].host` and `tls[].hosts`; set `ingressClassName` if not `nginx`.
- `k8s/certificate.yaml`: replace the hostname and `issuerRef.name` (`letsencrypt-prod`) with the ClusterIssuer available in your cluster.
  Not using cert-manager? Remove `certificate.yaml` from `k8s/kustomization.yaml` and provide your own TLS Secret named `dsh-sticky-sync-tls` (or change `tls.secretName`).
- `k8s/deployment.yaml`: image is `dsh-sticky-sync:1.0.0` with `imagePullPolicy: IfNotPresent`. Build and push it to your registry and update the image, or uncomment the `images:` transformer in `k8s/kustomization.yaml`:

  ```bash
  docker build -t ghcr.io/<owner>/dsh-sticky-sync:1.0.0 .
  docker push ghcr.io/<owner>/dsh-sticky-sync:1.0.0
  # then either edit deployment.yaml, or in kustomization.yaml:
  # images:
  #   - name: dsh-sticky-sync
  #     newName: ghcr.io/<owner>/dsh-sticky-sync
  #     newTag: 1.0.0
  ```

### 3. Apply

```bash
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -k k8s/

kubectl -n dsh-sticky get pods,svc,pvc,ingress,certificate
kubectl -n dsh-sticky rollout status statefulset/dsh-sticky-pg
kubectl -n dsh-sticky rollout status deployment/dsh-sticky-sync
```

What is created (bundled PostgreSQL mode):

| Object | Purpose |
|---|---|
| `namespace/dsh-sticky` | dedicated namespace |
| `secret/dsh-sticky-sync-db` | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL` (you create this from the example) |
| `configmap/dsh-sticky-pg-init` | `10-sticky.sql`, generated from `sql/001_init.sql` |
| `statefulset/dsh-sticky-pg` + `service/dsh-sticky-pg` | PostgreSQL 15-alpine, 1 replica, PVC `data` (1 GiB). On first boot (empty data dir) official entrypoint creates user/db and runs `10-sticky.sql`. |
| `deployment/dsh-sticky-sync` + `service/dsh-sticky-sync` | app on port 17895, non-root, read-only rootfs, probes `/healthz` |
| `certificate/dsh-sticky-sync-tls` | optional cert-manager certificate → Secret `dsh-sticky-sync-tls` |
| `ingress/dsh-sticky-sync` | host → service, TLS, SSE-friendly nginx annotations |

The app also applies `sql/001_init.sql` on every startup (idempotent), and retries for up to 90 s
while the database is still starting, so it is safe if the app pod comes up before PostgreSQL.

> **Changing the schema later**: `postgres-initdb-configmap.yaml` is only used on first boot of an
> empty PGDATA. For an existing PVC, run the new SQL manually (`kubectl -n dsh-sticky exec -i
> dsh-sticky-pg-0 -- psql -U dsh_sync -d dsh_sticky_sync -v ON_ERROR_STOP=1 < sql/...`) and update
> the ConfigMap for fresh installs, e.g.:
> `kubectl create configmap dsh-sticky-pg-init -n dsh-sticky --from-file=10-sticky.sql=sql/001_init.sql --dry-run=client -o yaml > k8s/postgres-initdb-configmap.yaml`.

### External / managed PostgreSQL

Skip the bundled database and only apply the app:

```bash
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/secret.yaml     # DATABASE_URL points at your server; POSTGRES_* keys are then unused
kubectl apply -f k8s/deployment.yaml -f k8s/service.yaml -f k8s/certificate.yaml -f k8s/ingress.yaml
```

- Create the database and role ahead of time (or let the role own a pre-created empty database).
- The `DATABASE_URL` role must be able to `CREATE` in the target schema and create tables/indexes.
  The startup SQL runs `CREATE EXTENSION IF NOT EXISTS pgcrypto;` — on PostgreSQL ≥ 13 `pgcrypto`
  is a trusted extension, but if your provider forbids it, ask an administrator to run that one
  statement once; the rest of the schema needs no extension (uses built-in `gen_random_uuid()`).
- Use TLS in the URL as required by your provider (e.g. `?sslmode=require`).

### Access without relying on Ingress (smoke test)

```bash
kubectl -n dsh-sticky port-forward svc/dsh-sticky-sync 17895:17895
# in another shell:
curl -sS http://127.0.0.1:17895/healthz
kubectl -n dsh-sticky exec deploy/dsh-sticky-sync -- node scripts/token.mjs create --device "my-laptop" --scope rw
```

### Bundled PostgreSQL caveats

- Single replica, no HA/backup automation; it is a convenience for small setups. Use your own
  PostgreSQL for production or set up backups of the PVC.
- The PVC size defaults to `1Gi`; a wall is at most 2000 notes, so this is plentiful.
- If the cluster has no default StorageClass, set `storageClassName` in `volumeClaimTemplates` in
  `k8s/postgres.yaml` (and ensure the class supports ReadWriteOnce).

---

## Configuration

Environment variables (app container):

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | — (required) | e.g. `postgres://user:pass@host:5432/dsh_sticky_sync?sslmode=disable`. Use hex/URL-safe passwords or percent-encode reserved characters. The Compose template uses host `postgres`; the bundled Kubernetes manifests use `dsh-sticky-pg`. |
| `PORT` | `17895` | HTTP listen port |
| `HOST` | `0.0.0.0` | bind address inside container |
| `TRUST_PROXY` | `0` (Compose) / `1` (K8s behind ingress) | `1` = derive client IP from the **first** `X-Forwarded-For` segment for auth-failure rate limiting. Only enable when a trusted proxy overwrites/appends that header; otherwise clients could spoof it to evade rate limits. |
| `DSH_HOME` | `~/.dsh` (container sets `/tmp/dsh-home`) | where the vendored plugin would write its tiny config file; must be writable (container uses tmpfs `/tmp`) |
| `TZ` | `Asia/Shanghai` | timestamps for the Node process; DB stores `timestamptz` |

---

## Device tokens

Tokens have the form `dsw_sync_` + 48 hex characters (24 random bytes). Only the SHA-256 hash is
stored in PostgreSQL. The plaintext is printed **once** at creation — save it in your password
manager.

```bash
# Docker Compose
docker compose exec sync node scripts/token.mjs create --device "desktop" --scope rw
docker compose exec sync node scripts/token.mjs create --device "phone-readonly" --scope ro
docker compose exec sync node scripts/token.mjs list
docker compose exec sync node scripts/token.mjs revoke --id <uuid>

# Kubernetes
kubectl -n dsh-sticky exec deploy/dsh-sticky-sync -- node scripts/token.mjs create --device "laptop" --scope rw
kubectl -n dsh-sticky exec deploy/dsh-sticky-sync -- node scripts/token.mjs list
kubectl -n dsh-sticky exec deploy/dsh-sticky-sync -- node scripts/token.mjs revoke --id <uuid>
```

- `scope rw`: all read endpoints and the 16 write operations.
- `scope ro`: read endpoints only; `POST /sync/op` → `403 SYNC_READ_ONLY`.
- `revoke` sets `revoked_at = NOW()` and sends `pg_notify('sticky_token_revoked', token_hash)`;
  every pod closes that token's active SSE connections immediately and later requests get 401.
- `last_seen_at` is updated asynchronously on authenticated requests.
- There is no admin HTTP endpoint for tokens; the CLI runs inside the app container with
  `DATABASE_URL` from the environment.

---

## Configure the DSH plugin (Client mode)

On every device with `@wysl/dsh-sticky-wall >= 0.4.0` (client code unchanged):

1. Open the sticky-wall sync settings and choose **Client**.
2. **Server URL**: `https://sticky.example.com` (your Ingress host; include `:port` only if you
   expose HTTPS on a non-standard port, e.g. `https://sticky.example.com:5443`). The plugin accepts
   `http://` or `https://` URLs, defaulting plain `http://` URLs to port 17895; always use HTTPS
   for anything beyond loopback.
3. **Token**: paste that device's token. Use `rw` for devices that need to edit the wall, `ro` for
   read-only devices.
4. Click **Test connection** (`GET /sync/ping`), then **Save and apply**. The status bar should
   show a green `● Client`.
5. **First migration**: on the old wall owner (the device that has the real notes locally), use the
   client dialog action **"Merge local N notes to server"** once. It calls `importWall` with
   `mode: "merge"`; notes with the same id are skipped. The same `importWall` API can also replace
   the wall (`mode: "replace"`) if you want a clean restore from an export.

After that, any create/update/move/delete on one device is broadcast to all others through SSE;
if a connection drops, the plugin shows its cached mirror and reconnects with exponential backoff.

---

## HTTP API reference

All `/sync/*` routes require `Authorization: Bearer <token>` and `Accept: application/json` (SSE:
`text/event-stream`). `/healthz` is unauthenticated. JSON errors look like
`{"ok":false,"error":"...","code":"SYNC_..."}`.

### Errors & rate limiting

| Situation | HTTP | `code` |
|---|---|---|
| Missing / malformed / unknown / revoked token | `401` | `SYNC_AUTH_FAILED` |
| ≥ 10 authentication failures from the same IP within a rolling 60 s window (the 10th failed request already returns 429; valid tokens from that IP are also refused until old failures age out) | `429` | `SYNC_RATE_LIMITED` |
| Read-only token calling `POST /sync/op` | `403` | `SYNC_READ_ONLY` |
| Operation not in the 16-item whitelist | `403` | `SYNC_OP_FORBIDDEN` |
| Non-`application/json` request to `/sync/op` | `415` | `UNSUPPORTED_MEDIA_TYPE` |
| Malformed JSON / body not an object | `400` | `INVALID_JSON` |
| Body larger than 1 MiB | `413` | `PAYLOAD_TOO_LARGE` |
| Validation errors from the state machine | `400/404/409` | e.g. `NOT_FOUND`, `DEPENDENCY_CYCLE`, `RECURRENCE_INVALID`, `WALL_FULL`, `CONFIG_INVALID` … |

Client IP = first `X-Forwarded-For` segment when `TRUST_PROXY=1`, otherwise the socket address.
With multiple replicas the failure counter is per-pod (best-effort rate limiting).

### `GET /healthz`

No auth. `200 {"ok":true}` — used for liveness/readiness probes. It intentionally does not query
the database; real endpoints do.

### `GET /sync/ping`

```json
{"ok":true,"data":{"role":"server","version":"0.4.0","rev":12,"taskCount":18}}
```

### `GET /sync/state`

```json
{"ok":true,"data":{
  "tasks":[],"trash":[],"labelDefs":{},"workspaces":[],
  "rev":12,"serverTime":"2026-01-01T00:00:00.000Z"
}}
```

`workspaces` contains `[{ "id": "...", "title": "..." }]` only (never local paths). In this
standalone center it is stored in `sync_walls.workspaces` (imported/seed data), so clients can
resolve workspace names across machines.

### `GET /sync/events` (SSE)

- Headers: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`,
  `Connection: keep-alive`, `X-Accel-Buffering: no`.
- Immediately:
  ```text
  event: ready
  data: {"rev":12}

  ```
- Every 25 s: `: ping` (comment/heartbeat; the plugin's watchdog is 65 s).
- On a write from any pod (via PostgreSQL `NOTIFY`) to the same `owner_id`:
  ```text
  event: change
  data: {"rev":13,"reason":"sync"}

  ```
- Node server sets `requestTimeout = 0`, `headersTimeout = 60000`, disables socket timeouts for
  the stream, uses `setKeepAlive(true, 15000)` / `setNoDelay(true)`, and cleans up only on
  `res` close/error (not `req` close).
- On token revocation the connection is ended and reconnect attempts get `401`.

### `POST /sync/op`

Request: `Content-Type: application/json`, max 1 MiB.

```json
{ "op": "<one of the 16 operations>", "payload": { "...": "operation-specific" } }
```

Allowed operations (whitelist is strict; anything else is `403 SYNC_OP_FORBIDDEN`):

`create`, `update`, `arrange`, `remove`, `split`, `restore`, `emptyTrash`, `bulkUpdate`,
`arrangeGrid`, `archive`, `unarchive`, `duplicate`, `postpone`, `triggerRecurrence`,
`importWall`, `updateLabelDefs`.

Success:

```json
{"ok":true,"data":{"result":{ "...": "operation result (same shapes as the plugin)" },"rev":13}}
```

No file, command, open, settings or secrets endpoints are exposed by this service. Payload shapes are
exactly those of `@wysl/dsh-sticky-wall` v0.4.0 `operations` (e.g. `create` takes a task body;
`update` takes `{id, patch}`; `remove`/`restore`/`duplicate`/`postpone`/`triggerRecurrence` take
`{id, ...}`; `arrange` takes `{positions:[{id,x,y}]}`; `bulkUpdate` takes `{ids, patch}`;
`archive`/`unarchive` take `{ids}`; `split` takes `{id, subtasks:[...], ...}`; `importWall` takes
`{mode:"merge"|"replace", tasks:[...], labelDefs:{...}}`; `updateLabelDefs` takes `{labelDefs}`).
Refer to the plugin source/docs for field-level validation rules.

#### Write transaction & broadcast

Each successful `/sync/op` runs in one PostgreSQL transaction:

1. `SELECT rev, tasks, trash, label_defs FROM sync_walls WHERE owner_id = $1 FOR UPDATE` — serializes writers even across pods.
2. Execute the operation on the plugin state machine with the row loaded into memory.
3. `UPDATE sync_walls SET rev = rev + 1, tasks = $2, trash = $3, label_defs = $4, updated_at = NOW() ... RETURNING rev`.
4. `SELECT pg_notify('sticky_wall_changes', owner_id || ':' || rev)`.
5. Insert one row into `sync_audit_logs` (owner, token id, op, client ip).
6. `COMMIT`.
7. Immediately emit SSE `change` (`event: change` + `data: {"rev":<number>,"reason":"sync"}` + blank line)
   to connections of that owner in this pod. Other pods receive the same revision through their own
   `LISTEN` connection. Each SSE connection remembers its `lastRev`, so the local fast path, the
   `LISTEN` notification and the catch-up poller never emit duplicate/stale frames to the same client.

Within one process, operations are additionally serialized by an async mutex. The dedicated
`LISTEN sticky_wall_changes` / `sticky_token_revoked` connection is created with TCP keepalive
(`keepAlive: true`, 10 s initial delay) and runs `SELECT 1` every 15 s. A half-open or dead socket
is therefore detected by a failed query or a 45 s staleness check and destroyed/reconnected within
~2 s; a 10 s watchdog also reconnects if the listener is ever missing. On reconnect it compares
each local SSE client's last seen rev with the database and emits any missed `change`. In
addition, while SSE clients are connected, the server polls the current `rev` for their owners
every 2 s as a final safety net (no-op when notifications are healthy because of `lastRev` dedupe).

---

## Reverse proxy & TLS

The app speaks plain HTTP on 17895 and must be behind TLS for any cross-network use. For **SSE** the
proxy must not buffer responses and must allow long-lived connections.

**Nginx** (example, inside a TLS `server {}`):

```nginx
location / {
    proxy_pass http://127.0.0.1:17895;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    proxy_buffering off;
    proxy_cache off;
    proxy_request_buffering off;
    gzip off;
    client_max_body_size 2m;
    proxy_read_timeout 86400s;
    proxy_send_timeout 86400s;
}
```

Set `TRUST_PROXY=1` for the app only when the proxy is the sole path to it and overwrites/appends
`X-Forwarded-For`. The app already sends `X-Accel-Buffering: no` on the SSE response.

- **Traefik**: disable response buffering for this route (e.g. `responseForwarding.flushInterval: "-1ms"` / no buffering middleware), and raise `idleTimeout`/`readTimeout` (≥ 1 h or 0); ensure the router forwards SSE without compression.
- **Caddy**: streaming flushes by default (`flush_interval -1` if you need to force it); raise read/write timeouts beyond the idle ping interval.
- **Cloudflare Tunnel / proxy**: the 25 s heartbeat stays below Cloudflare's 100 s idle read timeout, so SSE usually works; make sure origin TLS is valid and do not enable response buffering. For direct port-forwarding, only expose the HTTPS port (443 or your own HTTPS port), not 17895.

**Kubernetes ingress-nginx**: the supplied `k8s/ingress.yaml` already sets `proxy-buffering: off`,
`proxy-cache: off`, `proxy-read-timeout: 86400`, `proxy-send-timeout: 86400`, `proxy-body-size: 2m`,
`proxy-http-version: 1.1`, TLS redirect and `ssl-protocols: TLSv1.2 TLSv1.3`. Verified TLS 1.3
handshake; HTTP 80 redirects with 308. Other controllers need equivalent settings.

---

## Operations

### Logs / health

```bash
docker compose logs -f sync
kubectl -n dsh-sticky logs deploy/dsh-sticky-sync -f
kubectl -n dsh-sticky get deploy,sts,pods,svc,ingress,certificate
```

`/healthz` is a liveness/readiness probe only. A 200 means the process is up; if the database is
unavailable real endpoints return 500 or fail to start (the process exits after 90 s of failed
schema bootstrap so Kubernetes restarts it).

### Backup & restore

The database is the single source of truth (including trashed notes and token hashes, so keep
backups private).

**Compose**

```bash
docker compose exec -T postgres pg_dump -U dsh_sync -d dsh_sticky_sync -Fc > sticky-backup.dump
docker compose exec -T postgres pg_restore -U dsh_sync -d dsh_sticky_sync --clean --if-exists < sticky-backup.dump
```

**Kubernetes (bundled PostgreSQL)**

```bash
kubectl -n dsh-sticky exec dsh-sticky-pg-0 -- pg_dump -U dsh_sync -d dsh_sticky_sync -Fc > sticky-backup.dump
cat sticky-backup.dump | kubectl -n dsh-sticky exec -i dsh-sticky-pg-0 -- pg_restore -U dsh_sync -d dsh_sticky_sync --clean --if-exists
```

(For external PostgreSQL substitute your own `pg_dump`/`pg_restore` connection string. Restoring
over a live service while clients are connected is best done during a maintenance window.)

### Upgrade

- **Compose**: `git pull && docker compose up -d --build` (schema DDL is idempotent at startup).
- **Kubernetes**: build and push a new image tag, update `k8s/deployment.yaml` (or kustomize
  `images:`), `kubectl apply -k k8s/` and `kubectl -n dsh-sticky rollout status deployment/dsh-sticky-sync`.
  Rolling update uses `maxUnavailable: 0, maxSurge: 1`; active SSE clients reconnect automatically.
- Always take a database backup before upgrading.

### Scaling

`replicas: 1` is enough for a personal/team wall. Multiple replicas work because writes take a
row-level lock and changes/revocations fan out through `LISTEN/NOTIFY`; use the same external
PostgreSQL for all replicas. Note that auth-failure counters are in-memory per pod.

---

## Smoke test checklist

Replace `$BASE` with `http://127.0.0.1:17895` (local/port-forward) or your HTTPS URL, and `$TOKEN`
with a token printed by `token.mjs create` (rw for write tests, ro for read-only tests).

```bash
BASE=https://sticky.example.com
TOKEN=<rw token>

curl -sS $BASE/healthz
# {"ok":true}

curl -s -o /dev/null -w '%{http_code}\n' $BASE/sync/ping
# 401  (no token)

curl -sS -H "Authorization: Bearer $TOKEN" $BASE/sync/ping
# {"ok":true,"data":{"role":"server","version":"0.4.0","rev":0,"taskCount":0}}

curl -sS -H "Authorization: Bearer $TOKEN" $BASE/sync/state

# read-write op
curl -sS -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"op":"create","payload":{"title":"hello from curl"}}' $BASE/sync/op
# {"ok":true,"data":{"result":{"task":{...},"warning":null},"rev":1}}

# read-only token on POST /sync/op → 403 {"ok":false,"error":"Read-only token","code":"SYNC_READ_ONLY"}
# any non-whitelisted op (e.g. "open") → 403 {"...","code":"SYNC_OP_FORBIDDEN"}

# SSE: ready arrives immediately; ": ping" within 25 s; another write emits event: change
curl -sN -H "Authorization: Bearer $TOKEN" $BASE/sync/events
```

Revoke a test token with `token.mjs revoke --id <uuid>` and confirm its next request returns 401
and its open SSE stream closes.

---

## Security notes

- Always terminate TLS in front of the app; Bearer tokens are sent on every request (plain HTTP is
  acceptable only on loopback or a private trusted network).
- `rw` tokens can rewrite the whole wall (including `importWall` with `mode: "replace"`). Issue
  `ro` tokens to read-only devices; revoke lost devices immediately.
- `sync_tokens` stores SHA-256 hashes only; plaintext tokens exist only where you saved them.
- The API intentionally exposes only wall data operations; there are no endpoints for executing
  commands, opening files, reading local attachments, or changing server configuration.
- The service does not serve attachment files; attachments remain references stored inside notes.
- Database dumps, PVC snapshots and tokens are sensitive: protect them; never commit `.env`,
  `k8s/secret.yaml`, dumps or generated tokens to Git.
- `TRUST_PROXY=1` trusts the first `X-Forwarded-For` segment. Only enable it behind a proxy that
  controls/appends that header; direct clients could otherwise spoof it for rate limiting.
- Keep `postgres` / `dsh-sticky-pg` on a private network; do not publish 5432.
- Run containers as non-root (the image uses the `node` user; the K8s Deployment sets
  `runAsNonRoot`, read-only root filesystem and drops all capabilities).

---

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Compose `sync` exits with `DATABASE_URL is required` / auth error | `.env` not filled or password contains URL-reserved characters; use hex (`openssl rand -hex 24`) and recreate the volume if you changed the password after first init (`docker compose down -v` — destroys data). |
| `relation "sync_walls" does not exist` / startup 500 | App role lacks CREATE on the database/schema, or the bundled init didn't run. Check logs; apply `sql/001_init.sql` manually as a role with rights. |
| K8s pod `Pending`, PVC unbound | No default StorageClass / no provisioner; set `storageClassName` in `k8s/postgres.yaml`. |
| Certificate not ready | `issuerRef.name` doesn't exist in your cluster, or DNS-01/HTTP-01 not configured for your domain. Check `kubectl -n dsh-sticky describe certificate`. Not using cert-manager? Supply your own `dsh-sticky-sync-tls` Secret. |
| SSE connects but disconnects/reconnects every ~60 s, or `event: ready` arrives late | Proxy is buffering or has a short timeout. Disable response buffering and raise read/send timeouts (see reverse proxy section). |
| `event: change` missing | Check the app's LISTEN connection in logs (`LISTEN sticky_wall_changes, sticky_token_revoked`), PostgreSQL connectivity, and that both pods share the same database. |
| Many `429 SYNC_RATE_LIMITED` | You hit 10 failed auth attempts from one IP within 60 s (synthetic tests can lock your own/NAT IP, or your reverse proxy IP if `TRUST_PROXY=1` and XFF is wrong). Wait 60 s; verify proxy sets `X-Forwarded-For` as expected. |
| Client "test connection" fails | URL must include `https://` and, for non-default HTTPS ports, `:port`; `http://host` defaults to port 17895 in the plugin. Check ingress host/TLS and token. |

---

## License

MIT — see [LICENSE](LICENSE). Vendored plugin code is MIT-licensed by its original authors; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `vendor/sticky-wall/LICENSE`.
