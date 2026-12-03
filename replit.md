# Screenroom

Private one-time event screenings using VdoCipher DRM and experimental viewer-specific watermark preprocessing.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: managed PostgreSQL and Clerk settings, `VDOCIPHER_API_SECRET`, `SCREENROOM_ADMIN_EMAIL`, and private App Storage configuration. Never expose provider or authentication secrets to the browser.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/screenroom` — public landing, Clerk auth, organizer console, viewer lobby and player.
- `artifacts/api-server/src/routes/screenroom*` — access enforcement and event operations.
- `artifacts/api-server/src/lib/watermark.ts` — experimental reference-assisted mark, not production forensic watermarking.
- `lib/api-spec/openapi.yaml` — API contracts; regenerate clients after changes.
- `lib/db/src/schema/screenroom.ts` — event, access, traceability, jobs and temporary-source metadata.

## Architecture decisions

- Admin access requires a verified primary Clerk email matching the owner-configured admin email. Never grant admin to the first person to sign up.
- The hidden mark is a reference-assisted spatial luminance experiment, not a proven forensic detector. Do not claim resilience after provider encoding, screen recording, cropping or collusion.
- This first version intentionally permits harmless sample uploads only. A successful aligned synthetic sample does not establish safety for real footage.
- The four-video limit is a conservative free-trial guard, not a live subscription lookup. Never increase it or buy a plan without approval.
- Private source files go directly to App Storage, never through a public serving route. Processing downloads temporary local files, sends marked copies to VdoCipher and deletes the source on completion/failure. Unused sources expire after 24 hours and are cleaned on later upload requests.
- Copy preparation runs in-process and can be interrupted by restarts or autoscaling. Stale jobs are marked failed after two minutes without heartbeats; completed provider uploads remain. Use a durable worker before event production use.

## Product

An organizer can manage a viewing window, add up to ten email-based viewer grants, revoke access, prepare limited sample copies and compare an original with a suspected marked sample. Viewers authenticate through Clerk and may authorize playback only for their own assigned copy. Current safeguards control authorization; they cannot guarantee instant revocation of a provider license already issued or prevent all recording.

## User preferences

The user selected VdoCipher and requires a hidden ID unique to each viewer. This is a one-time remote event with ten viewers and a video shorter than five minutes. Preserve the no-paid-DRM constraint unless explicitly changed.

## Gotchas

- Published VdoCipher trial terms exclude FairPlay and allow only four videos. Existing account videos also count.
- Keep watermark-to-name mappings when removing viewer access; an access deletion must not erase traceability.
- Playback credentials and signed storage URLs must never enter logs or persistent browser storage.
- The `views` data field counts playback authorizations, not confirmed watch time.
- Run the experimental watermark check with `pnpm --filter @workspace/scripts exec tsx --test ../artifacts/api-server/src/lib/watermark.test.ts`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
