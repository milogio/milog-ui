# MiLog UI

MiLog UI is a Next.js App Router application for the MiLog marketing page, login flow, authenticated timeline dashboard, and read-only shared timeline views.

## Local Setup

Install dependencies:

```bash
npm install
```

Create a local environment file from the example:

```bash
cp .env.example .env.local
```

For local API development, set:

```env
MILOG_API_URL=http://localhost:8980
MILOG_SESSION_SECRET=replace-with-at-least-32-random-characters
```

Generate a local session secret with `openssl rand -base64 32`. Both variables are server-only and must never use the `NEXT_PUBLIC_` prefix.

## Authentication Contract

MiLog UI uses a backend-for-frontend session. The browser submits credentials only to the UI route handler, which calls the versioned tenant-bound API:

- `POST /api/v1/auth/login` authenticates into one tenant.
- `POST /api/v1/auth/refresh` rotates short-lived access and refresh tokens.
- `GET /api/v1/auth/me` validates and restores the tenant-bound identity.
- `POST /api/v1/auth/logout` revokes the current token family.
- `GET /api/v1/timeline` accepts either producer API keys or tenant-bound UI bearer tokens. The UI always uses the bearer token.

UI sessions last no longer than eight hours, are revalidated when restored, and are stored in an encrypted HTTP-only, same-site cookie. Access and rotating refresh tokens remain inside the encrypted server-managed cookie and are never returned to browser JavaScript.

Users with multiple active memberships are prompted to select a tenant before the session is issued. Revoked credentials, inactive memberships, and expired sessions return the viewer to login with an understandable message.

## Signup and API credentials

The UI supports owner signup, email verification, entitlement status, and owner/admin API-key management through server-side `/api/v1` calls. The API owns users, tenants, evaluation policy, and keys. Public `/terms` and `/privacy` pages reproduce the Word documents in `docs/` with October 8, 2026 as their effective date. The legal operating entity is 1435529 B.C. LTD.; the Terms contact is legal@milog.ca and the Privacy contact is privacy@milog.ca. The product/legal owner approved both pages on October 9, 2026. Set `MILOG_TERMS_URL=/terms` in a UI environment to enable its signup route and marketing entry points. The local host and Docker development environments now use `/terms`; a production deployment must set it separately after the remaining launch checks. Configure `MILOG_UI_URL` in the API to the UI's actual origin and enable production SMTP with SPF, DKIM, and DMARC before publishing signup.

The `/verify-email` page removes its token from browser history before submitting it and uses `Referrer-Policy: no-referrer`. Created API keys are shown once; the list contains only metadata. Owners and admins can create temporary or paid keys only when `GET /entitlement` permits the relevant kind, and can revoke keys. Paid-key requests receive an additional fresh entitlement check in the BFF; the API remains the final authority. Current passwords are required for creation and cleared from the form after submission. Temporary keys retain their expiry after subscribing, so paid access requires creating and installing a paid key.

The account page separates company, subscription, account status, and credentials. Entitlement remains visible when key-list loading fails, and account state is discarded when the selected user, company, or role changes. Self-service checkout is unavailable: the API billing contract and Helcim integration are still pending. Prepared subscription-state and purchase-review components are available in tests and a development-only preview, without loading a payment script or creating subscriptions. [Plan 25](planning/25-p1-helcim-subscriptions.md) tracks completed work and remaining dependencies; the [API handoff](planning/25a-api-handoff-helcim-billing.md) describes backend work that can start before Helcim test access arrives.

To inspect the account/subscription visuals without a login or Helcim access, run `npm run dev` and open `/account/preview`. The page includes state and role selectors, sample purchase review, and simulated scheduling/cancellation. It is explicitly labelled as a preview, performs no billing API calls, and returns 404 outside development. If Docker already occupies port 3000, run `npm run dev -- --port 3002` and open `http://localhost:3002/account/preview`. If local file watching fails, use `WATCHPACK_POLLING=true npm run dev -- --webpack --port 3002`. The real signed-in account page also links to the preview during development.

Local Docker Compose uses a development target with source mounts and hot reload. After updating an older container, run `docker compose up -d --build ui` once, then open `http://localhost:3000/account/preview` to inspect the simulated subscription screens. This preview remains unavailable in the separate production image and deployment.

Because the email link initially contains `?token=`, redact that query parameter from UI reverse-proxy, access, error, and analytics logs before enabling signup. The page itself does not log or retain the token.

When `MILOG_TERMS_URL` is set, the landing page and login offer account creation. They do not promise a fixed evaluation duration or key limit: the API owns that configuration, and the UI displays entitlement eligibility returned by the API. With the variable unset, both the marketing page and signup route retain the sign-in-only fallback.

Do not commit `.env.local`; it is ignored by git.

## Run

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Run with Docker Compose

The included `compose.yaml` runs the Dockerfile's `development` target and loads container-specific runtime configuration from `.env.docker`. It supports the local HTTP API, binds the UI to host loopback, and mounts source for hot reload. The final Dockerfile target and `compose.production.yaml` remain the production deployment with HTTPS validation. Set the API address from the container's point of view:

```bash
cp .env.docker.example .env.docker
```

Populate `MILOG_SESSION_SECRET` with at least 32 random characters before starting Compose. The example API address connects to a separately running MiLog API container through the API's published host port. Keep `.env.local` for running the UI directly on the host. Compose sets `MILOG_UI_ORIGIN` to `http://localhost:3000` (or the selected `MILOG_UI_PORT`); open the UI with that same origin. For local HTTPS testing use the host development command below.

Build and start the UI:

```bash
docker compose up -d --build
```

Source changes reload automatically. After Dockerfile or dependency changes, rebuild and recreate only the UI service. Renew its anonymous dependency volume as well, so updated image dependencies are not masked by an older volume:

```bash
docker compose up -d --build --force-recreate --renew-anon-volumes ui
```

Inspect its state and logs:

```bash
docker compose ps
docker compose logs -f ui
```

If the API uses another published address, change `MILOG_API_URL` in `.env.docker`. `MILOG_API_URL=http://localhost:8980` is appropriate for running the UI directly on the host, but not inside a container because container-localhost refers to the UI container itself.

Password testing should use HTTPS, including locally:

```bash
npm run dev -- --experimental-https
```

Use `https://localhost:3000`. For LAN testing, provide a locally trusted certificate containing the machine hostname or IP through Next.js's `--experimental-https-key` and `--experimental-https-cert` options. Never disable TLS certificate verification.

Important routes:

- `/` - marketing landing page
- `/login` - MiLog login
- `/signup` - owner signup when `MILOG_TERMS_URL` is configured
- `/verify-email` - email verification callback
- `/terms` and `/privacy` - public legal pages
- `/account` - authenticated entitlement and API credentials
- `/timeline` - authenticated timeline dashboard
- `/share/[shareId]` - read-only shared timeline

## Maintenance Commands

```bash
npm run lint
npm run typecheck
npm run test:run
npm run build
npm run check
```

Use `npm run clean` to remove generated `.next` and `coverage` output.

### API contract drift

The API OpenAPI snapshots live in `contracts/`. TypeScript definitions generated from those documents are checked in under `lib/generated/` and the application-facing API types reference them directly. `npm run check` fails when the generated files do not match the snapshots.

When the MiLog API contract changes, copy the updated `docs/public-api.oas.yaml` and `docs/ui-api.oas.yaml` files into `contracts/`, then run:

```bash
npm run contract:generate
npm run contract:check
```

Commit the schema snapshots and generated types in the same change. CI runs the contract check before lint, typecheck, tests, and the production build.

## Production Deployment

Use the separate [production deployment guide](docs/production-deployment.md) for the FullHost Value 2 VM. `compose.production.yaml` pulls a digest-pinned image built off-host, binds only to `127.0.0.1:3000`, and connects over HTTPS to `https://api.milog.ca` on the separate API VM. The existing `compose.yaml` and `.env.docker.example` remain for development.

The standalone image runs as an unprivileged user. Startup validates the API URL, public UI origin, and session secret. The existing `/api/health` container check requires valid configuration and API reachability.

## Test Coverage Priorities

Use coverage as a map of missing product behavior, not just a line-percentage target. New tests should name the component, provider, route, or library entity they protect and should favor user-visible behavior, state transitions, API normalization, persistence, and failure handling.

Highest-priority gaps:

- Auth and API boundaries: `LoginForm`, `AuthProvider`, auth route handlers, timeline route handlers, and `lib/milogServer.ts`.
- Timeline behavior: `TimelinePage`, `TimelineFeed`, `TimelineItem`, query drawer state, details drawer state, row selection, inline JSON expansion, refresh, pagination, and shared read-only mode.
- Query and persistence: `FilterPanel`, URL filter serialization, debounced filter changes, localStorage-backed last-used filters, and clear-filter behavior.
- Metadata and exports: `MetadataColumnSelector`, `MetadataChips`, CSV/JSON export formatting, selected metadata columns, and download/copy side effects.
- Share and alerts: share-state encode/decode, `ShareModal`, `AlertsModal`, `AlertBuilder`, alert matching, alert polling, enable/disable, and delete behavior.
- Utility states and providers: `EmptyState`, `ErrorState`, `LoadingSkeleton`, `ToastProvider`, and copy/export/alert toast flows.

Stage 8 adds direct coverage for OpenAPI drift, real Laravel pagination fixtures, UI route-handler status propagation, authentication restore/expiry/logout, timeline pagination and deduplication, filter URL/localStorage persistence, refresh behavior, alert persistence, sharing, and details copy actions. The remaining entries above are the next incremental coverage opportunities rather than release blockers.

## Project Notes

- This project uses Next.js 16 App Router, React 19, Tailwind CSS 4, TanStack Query, and Vitest.
- Next.js 16 removed `next lint`; linting is run through `eslint .`.
- Tailwind CSS is wired through `@tailwindcss/postcss`.
- The app uses CSS font stack names for `Inter` and `JetBrains Mono` instead of `next/font` so local/offline builds do not need to fetch Google-hosted font assets.
- In restricted sandboxes, `next build` can require elevated execution because Turbopack CSS processing may try to bind a local port.
