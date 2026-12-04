# Screenroom integration handoff

## Destination and scope

The owner intends to integrate this app into **https://extapano.tech/xplora/video** in a different, existing Replit Autoscale project. The other project will perform the integration. This repository has **not** been published, connected to that domain, or configured to replace the existing website.

Clone into a separate directory and inspect both projects before merging. **Do not overwrite the host site's `.replit`, workspace configuration, existing authentication, web root, or database.** DNS cannot select a URL path; importing this module into the host project needs routing changes there, not a domain change here.

Read `replit.md` and this guide before integrating.

## Application boundaries

- Web: `artifacts/screenroom`, currently mounted at `/`.
- API: `artifacts/api-server`, Express routes under `/api/screenroom`; health route `/api/healthz`.
- Auth: managed Clerk, with canonical `/api/__clerk` proxy and sign-in/sign-up callback routes.
- Database contracts: `lib/db/src/schema/screenroom.ts`.
- Generated clients: `lib/api-client-react` and `lib/api-zod`, from `lib/api-spec/openapi.yaml`.

For the intended nested route:

1. Mount the frontend at `/xplora/video/`, configure its build `BASE_PATH` accordingly, and configure the host router to serve its assets and SPA fallback only within that prefix.
2. Frontend links use `import.meta.env.BASE_URL`. Generated API requests use `setBaseUrl` in `src/main.tsx`; a nested build requests `/xplora/video/api/screenroom/...`. Route or adapt those requests to the imported Express router without exposing sensitive API responses through a static cache.
3. Preserve existing host routes. Do not use this app's root `/* -> /index.html` fallback over the entire existing site.
4. Inspect the host's Clerk setup. Either deliberately integrate Screenroom's permissions with the host's verified identities or configure compatible auth/proxy routing. Do not blindly combine unrelated Clerk tenants, credentials or cookies, hardcode a development host, or remove auth to make the path work.
5. Verify sign-in, sign-up, sign-out, callbacks, API routing and asset paths on the final HTTPS hostname. Embedding the app in an iframe is not a substitute for correct auth routing.

## Authentication and “Development mode”

Clerk's **Development mode** indicator belongs to test authentication. It must not be hidden with CSS while test keys remain in use.

Replit-managed Clerk switches to its production environment when the project is published. Preserve the canonical managed key/proxy wiring. Do not replace managed keys manually or set the whole workspace to production to fake live authentication.

Development and production Clerk users are separate. Create/sign in to the organizer's verified account in the destination production tenant and verify that `SCREENROOM_ADMIN_EMAIL` matches its **verified primary email**. There is no first-user admin takeover. Existing development accounts are not proof that production access is ready.

The normal production frontend build excludes Replit's development banner and editor tooling. The workspace preview can still display development indicators.

## Services and secrets

Cloning copies code, **not** secrets, managed service connections, production accounts, database contents or private objects. Reconnect the required services in the destination project through its secure configuration:

- Existing approved PostgreSQL database; do not migrate or replace the host's database without authorization.
- Managed Clerk configuration.
- `VDOCIPHER_API_SECRET` through Replit Secrets, never in Git or browser code.
- `SCREENROOM_ADMIN_EMAIL` configured by the owner.
- Private App Storage and its managed configuration.

Verify ownership and connectivity after integration. Do not paste credentials, signed upload/read URLs, session cookies, playback OTPs or footage into chat or logs.

## Database readiness

This version adds `screening_uploads.purpose`, non-null with default `video`, to separate video processing from screenshot verification. The event schema also includes `rulebook_url`.

These development schema changes have been applied in this workspace only. Inspect the destination schema and review the migration before applying it there. Do not run an unreviewed force-push against the existing site's production database. Retain historical `screening_marks` mappings when revoking/deleting viewer grants, or older visible IDs will become untraceable.

## Runtime and build requirements

- Node.js 24 and pnpm; use the committed lockfile.
- Nix system packages **ffmpeg** (including ffprobe) and **tesseract** with English language data.
- API runtime dependency **sharp**, including its Linux native binaries. The API bundler deliberately leaves sharp external.
- PostgreSQL, private App Storage, and outbound HTTPS access to VdoCipher.

Commands for this repository before integration:

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
PORT=19467 BASE_PATH=/ NODE_ENV=production pnpm --filter @workspace/screenroom run build
NODE_ENV=production pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/scripts exec tsx --test \
  ../artifacts/api-server/src/lib/screenshot-verification.test.ts \
  ../artifacts/api-server/src/lib/screenroom-access.test.ts \
  ../artifacts/api-server/src/lib/screenroom-content.test.ts
```

The web production service serves `artifacts/screenroom/dist/public`. The API production entry point is `artifacts/api-server/dist/index.mjs`, listening on the configured `PORT`. The existing artifact service definitions specify these independently; adapt them to the host project rather than adding competing root services.

## Screenshot verification

The organizer's page is `/admin/verification`, or its prefixed equivalent after integration.

- It accepts a private PNG/JPEG/WebP screenshot up to 10 MB and 20 megapixels, or a manually entered full 16-character hexadecimal viewer ID.
- Image bytes upload directly to private App Storage. Only upload metadata and IDs pass through JSON API requests. OCR runs locally on this app's server, not an external AI service.
- Only exact IDs are compared with retained viewer records. OCR can misread even a clear character; inspect the image and use manual lookup if necessary. Unknown or unreadable IDs do not identify a viewer.
- A visible watermark identifies a **marked copy**, not the person who captured it. Anyone can copy, crop or alter visible IDs. Never treat a match alone as evidence to accuse a person.
- Processing attempts to delete both private uploads and local temporary copies after success/failure. If the process crashes first, cleanup is not guaranteed immediately. The existing opportunistic cleanup handles old tracked uploads on later upload requests; it is not a scheduled retention service.
- No screenshot detection, invisible-watermark extraction or guarantee against recording is provided by this feature. Current shared playback uses VdoCipher's visible viewer annotation.

## Autoscale and media processing

Video preparation and screenshot OCR currently run in-process, not a durable queue. Restarts, timeouts or autoscale lifecycle events can interrupt them. Use the existing provider-video selection flow after an interrupted upload where appropriate; do not repeatedly create paid/provider assets. For restart-safe processing, add a durable worker as a separate, approved change.

The conservative four-video VdoCipher free-trial guard is not a subscription lookup or a promise of indefinite free service. Existing provider assets count. Confirm trial validity, allowed playback domains and supported DRM/browser combinations before the event. Do not buy or upgrade a plan without the owner's approval.

## Final checks on the destination project

- Production build and API health succeed.
- Private APIs reject anonymous and non-admin requests.
- Organizer can sign in, grant/revoke access and open verification.
- Invited viewer can replay the single shared video while active; unlisted/revoked viewer cannot start playback.
- Final-domain DRM playback actually works on the intended browsers, including viewer-specific visible name/ID annotation.
- Harmless synthetic screenshot upload, lookup, no-match state, manual lookup and cleanup work.
- Title/description/rulebook open correctly under the final path.
- No development auth keys/indicators remain in the **published** login.
- No original videos, screenshot uploads, secrets or signed URLs are publicly served.

Nothing here guarantees prevention of all recording, filming a screen with another camera, or instant cancellation of a DRM license already issued.

## Checks completed in the source workspace

- Workspace TypeScript checks passed.
- Frontend and API production builds passed. Vite reported non-blocking chunk-size and source-map warnings.
- Ten automated checks passed for shared-video permissions, rulebook URL safety, ID parsing/matching and local OCR. OCR misread a character in a synthetic image; the strict matcher correctly does not substitute the closest registered ID. Manual lookup remains necessary when OCR is inaccurate.
- The compiled production API started, returned health `200`, and rejected anonymous verification/upload requests with `401`.
- Production frontend output contained no Vite client, Replit development banner or cartographer tooling.
- Required service-secret names were present in this source project's production/shared configuration; values were not inspected. This does not establish configuration in the destination project.
- High/critical dependency advisories were resolved with compatible updates. One **moderate, unpatched** transitive `@stablelib/ed25519` signature-malleability advisory remains through Clerk's `standardwebhooks` dependency. Review updated Clerk/security advisories before final publication; these checks are not a complete security audit.
- Managed web/API workflows restarted successfully.

The screenshot browser correctly reached sign-in rather than private organizer content. **The signed-in verification UI, end-to-end private image upload/cleanup, production Clerk login and actual final-domain DRM playback were not browser-verified in this pass.** Complete the destination checks above with harmless test material before the real event.
