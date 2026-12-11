# KONECTA CyberShield — Private chat media hardening

Status: isolated branch implementation in progress. A dedicated private R2 bucket has now been provisioned and its public r2.dev endpoint remains disabled. Application secrets, feature activation, legacy migration, and deployment remain pending.

## Confirmed code-path findings

- Chat attachments are uploaded from the browser through `uploadMediaToCloudinary(..., { kind: 'chat' })`.
- The current Cloudinary upload helper returns a `secure_url`; the chat message persists that URL in `public.messages.attachment_url`.
- The chat data client reads `messages.attachment_url` and returns it to the UI as `attachment_url` / `media_url`.
- The existing R2 Worker configuration binds the current `konecta-media` bucket. Its public media URL flow is separate from Supabase row-level security.
- The server already contains R2 signing helpers, but the current helper resolves against the configured bucket and public URL configuration. It must not be assumed to target a new private bucket until a separate binding/configuration is added and verified.

## Security objective

New direct-message attachments must not be retrievable merely by knowing a permanent public URL. Access must be authorized against the authenticated Supabase user and the message's conversation membership on every retrieval.

## Target architecture — preserve the existing providers

KONECTA continues using Cloudinary, Supabase, Cloudflare R2/Workers, Vercel, and LiveKit. They have distinct roles; the security change must not replace or globally reconfigure them.

1. **Cloudinary remains the media store and delivery service for public platform content** such as posts, profile images, public videos, books, and promotional assets. Do not change global presets or make public assets private as a side effect of chat hardening.
2. **Private direct-message attachments use a dedicated private R2 bucket** so a permanent public Cloudinary URL is not created for a new private conversation file. This bucket is separate from the existing public R2 media bucket and has no `r2.dev` endpoint or public custom domain.
3. **Supabase remains the source of identity, conversation membership, message metadata, and authorization.** The existing `messages.attachment_url` field stores an opaque provider-specific reference for new private R2 objects; it does not store a signed URL. Legacy Cloudinary URLs and public R2 URLs remain recognizable during the transition.
4. **Vercel server routes** authenticate the Supabase session, resolve the message by message ID, check current conversation membership and message expiry, and then authorize delivery from the provider recorded by the reference. A client-supplied object key or URL is never proof of authorization.
5. For private R2 references, the server issues a short-lived signed GET URL only after authorization. Its lifetime must not exceed the message expiry. Use private/no-store cache headers. Support byte-range requests for audio and video.
6. **Cloudinary's authenticated delivery is the migration path for existing Cloudinary chat attachments**, not a global Cloudinary preset change. It must be implemented and tested per asset (including image/video/raw resource type) before any historical public URL is restricted. Do not change old assets in bulk.
7. Cloudflare Workers and the existing public R2 bucket continue serving public platform media. Do not disable their public routes or R2.dev endpoint as part of this work.

## Required schema review before migration

Inspect the deployed `messages` schema, existing constraints, triggers, indexes, RLS policies, and all writers/readers before adding fields. Candidate metadata includes a provider enum/text field and an opaque object key, but names and types must be finalized against the live schema. Do not store signed URLs in the database.

## Safe rollout sequence

- Phase A — code-only: implement the isolated private-bucket path, authorization endpoint, client retrieval adapter, and automated tests behind a disabled feature flag.
- Phase B — non-production verification: a separate private bucket (`konecta-chat-private`) has been created in WEUR Standard storage. Its managed `r2.dev` endpoint is verified disabled; no public custom domain is configured. Bucket CORS is restricted to `https://konectaangola.online` and `https://www.konectaangola.online` for `PUT` with `Content-Type`. Staging secrets and application-side upload/download verification are still pending.
- Phase C — canary: enable only for newly uploaded chat attachments; keep legacy URLs readable during a controlled transition.
- Phase D — migration: inventory legacy objects and references; copy with size/checksum verification; update references in idempotent batches; retain rollback data.
- Phase E — cleanup: remove old public copies only after explicit approval and verified backups. Never bulk-delete or bulk-private existing media as part of rollout.

## Required tests

- Authenticated conversation member can upload and retrieve their conversation's attachment.
- Anonymous request receives 401.
- Authenticated non-member receives 403 (including a guessed message ID).
- Expired message/attachment and expired signed URL are denied.
- A client-supplied arbitrary object key is rejected; only the message ID is accepted.
- Audio/video Range requests return correct 206 responses.
- Authenticated responses use `Cache-Control: private, no-store` and cannot be shared through a public cache.
- Existing public posts, profiles, videos, and legacy chat attachments continue to work during the canary.
- Upload failure, storage outage, and authorization failure do not create a message containing a broken or public fallback URL.

## Guardrails

- Do not disable the public endpoint on the existing media bucket.
- Do not change existing Cloudinary presets globally.
- Do not rewrite production RLS policies or privileged functions in bulk.
- Do not expose service-role, R2 secret, Cloudinary API secret, or signing keys to browser code, logs, commits, or client-visible errors.
- Do not deploy, enable the feature flag, run migrations, migrate files, or delete legacy objects without separate explicit approval. The private bucket and its narrowly scoped CORS rule were created under the user's explicit authorization.


## Implemented on the isolated branch

The current branch now contains:
- Server-only private R2 configuration using separate `CHAT_PRIVATE_R2_*` environment variables. It rejects the configured public media bucket rather than silently reusing it.
- A feature-flagged upload authorization route that validates the Supabase session, conversation membership, MIME type, and file size before signing a short-lived PUT request.
- An upload-completion route that checks the uploaded object exists in the private bucket.
- A message-ID-based delivery route that re-reads the message, checks current conversation membership and message expiry, verifies that the object key belongs to that conversation and sender, and only then issues a short-lived GET URL.
- Client integration for newly selected chat files and voice notes. The chat UI resolves private references by message ID and does not put signed GET URLs in the database.
- Unit tests for private key scoping, opaque references, R2 bucket isolation, and upload validation.

The feature remains **off by default**. The status endpoint reports only `enabled` and `ready`; it does not disclose bucket names or credentials. When the feature flag is off, existing Cloudinary chat uploads remain the compatibility path and are still public; this is a compatibility state, not the final protected state. When the flag is on but private storage is not ready, uploads fail closed instead of falling back to a public provider. Cloudinary continues to serve the platform's public media independently.

### Server environment required before enabling

Set these as server-side Vercel environment variables only. Never use `VITE_*` names for these values.

- `KONECTA_PRIVATE_CHAT_MEDIA_ENABLED=true`
- `CHAT_PRIVATE_R2_ACCOUNT_ID`
- `CHAT_PRIVATE_R2_BUCKET_NAME` — a newly created bucket, distinct from the public media bucket
- `CHAT_PRIVATE_R2_ACCESS_KEY_ID`
- `CHAT_PRIVATE_R2_SECRET_ACCESS_KEY`
- Optional: `CHAT_PRIVATE_R2_REGION=auto`. The HTTPS endpoint is derived from the account ID and pinned to the Cloudflare R2 API host.

The dedicated bucket `konecta-chat-private` exists. Its managed `r2.dev` endpoint is disabled and it has no public custom domain. CORS permits only browser `PUT` uploads from the two KONECTA production origins with `Content-Type`. Next, create an R2 token scoped only to this bucket with object read/write access; store its access key and secret only in Vercel server-side environment variables. Do not use account-wide credentials or expose either value to browser code.

### Compatibility boundary still requiring work

Files uploaded through the regular chat file picker, new voice notes, and files selected through the Google Drive picker use the private path when the feature flag is enabled. The Messages screen disables the picker's preliminary Cloudinary upload and sends the downloaded file through the private uploader. When the feature flag is off, the existing Cloudinary compatibility path is used. A document object supplied without its downloaded file still follows its prior external URL path. Existing Cloudinary and public R2 chat attachments are unchanged. Cloudinary remains the platform's public-media provider; only new private chat uploads are routed to the separate private R2 bucket while this feature is enabled. A separate per-asset Cloudinary authenticated-delivery migration is required before claiming that every historical Cloudinary chat attachment is private.

### Verification status

The chat UI refreshes a short-lived signed GET URL after a media element reports a playback/load error, clears resolved URLs when the account changes, and the server caps signed-link lifetime at the message's remaining lifetime. This still needs browser testing on long-running audio/video sessions. The branch contains unit tests, but a full repository TypeScript build, test run, deployed-bucket CORS check, staging upload/download test, and end-to-end audio/video Range test have not yet been executed. Do not enable the feature in production until those checks pass.
