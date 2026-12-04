# Screenroom

Private one-time event screenings using one shared VdoCipher DRM video and a different visible name and ID for each viewer.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (uses the configured PORT)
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
- Build: esbuild (ESM output)

## Where things live

- `artifacts/screenroom` — simple Clerk login, organizer controls, and a Play screen for invited viewers.
- `artifacts/api-server/src/routes/screenroom*` — access enforcement and event operations.
- `artifacts/api-server/src/lib/watermark.ts` — media validation and retained experimental watermark helpers; hidden marking is not part of current playback.
- `lib/api-spec/openapi.yaml` — API contracts; regenerate clients after changes.
- `lib/db/src/schema/screenroom.ts` — event, access, traceability, jobs and temporary-source metadata.

## Architecture decisions

- Admin access requires a verified primary Clerk email matching the owner-configured admin email. Never grant admin to the first person to sign up.
- The user accepted a single shared video with visible per-viewer watermarking instead of hidden per-viewer copies. Apply the watermark server-side in each VdoCipher OTP request; never offer an off switch or claim invisible tracing.
- The user explicitly wants a plain, unbranded login, then a simple Play screen: no marketing homepage, logo, invitation text, subtitles, or social sign-in buttons in the form. Keep the canonical path-based sign-in/sign-up callback routes; the embedded root login uses hash routing because this Clerk SDK supports path/hash, not virtual routing. Hiding social buttons is a presentation choice, not a provider configuration change.
- The four-video limit is a conservative free-trial guard, not a live subscription lookup. Never increase it or buy a plan without approval.
- Private source files go directly to App Storage, never through a public serving route. Processing validates the source, uploads it once to VdoCipher and deletes the source on completion/failure. Unused sources expire after 24 hours and are cleaned on later upload requests.
- Upload processing runs in-process and can be interrupted by restarts or autoscaling. Stale jobs are marked failed after two minutes without heartbeats; reserved provider uploads remain. Use a durable worker for restart-safe uploads.
- Selecting or replacing the shared video clears app viewing sessions. Active viewers can play as soon as the shared video is ready. It never deletes old provider assets or historical viewer-ID mappings.
- Viewer access lasts until the organizer revokes it: no event schedule, countdown, fixed playback deadline, or replay cooldown. Heartbeats check active permission and the current app session, renewing session bookkeeping without imposing a viewing limit. A new playback replaces the previous app session immediately. Legacy scheduling fields are not authorization controls.

## Product

An organizer manages up to ten email-based viewer grants and one shared video, either uploaded here or selected by an existing VdoCipher ID. Every active invited viewer can watch and replay that video with a unique visible name/ID annotation until access is revoked; individual video assignments are not required. Provider video-slot limits are not viewer limits. Authentication and single app sessions remain enforced, but app-imposed viewing time limits are removed. These controls cannot guarantee instant revocation of an issued provider license or prevent every form of recording.

## User preferences

The user selected VdoCipher, accepted visible viewer watermarking for now, and wants only a plain login and simple video playback for guests. Viewers may watch freely while their access remains active. They intend to integrate at `https://extapano.tech/xplora/video` in another existing Replit Autoscale project; that project's chat will handle the integration after cloning. Do not change this project's domain settings or overwrite the other website. This is a one-time remote event with ten viewers and a video shorter than five minutes. Preserve the no-paid-DRM constraint unless explicitly changed.

## Gotchas

- Published VdoCipher trial terms exclude FairPlay and allow only four videos. Existing account videos also count.
- Keep viewer-ID-to-name mappings when removing viewer access. Older experimental marked copies, if any, are retained, not silently deleted or used as the shared video.
- Playback credentials and signed storage URLs must never enter logs or persistent browser storage.
- The `views` data field counts playback authorizations, not confirmed watch time.
- Run the experimental watermark check with `pnpm --filter @workspace/scripts exec tsx --test ../artifacts/api-server/src/lib/watermark.test.ts`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See `DEPLOYMENT.md` for the integration handoff, production-auth behavior, screenshot-verification limits, dependencies and destination checks.
