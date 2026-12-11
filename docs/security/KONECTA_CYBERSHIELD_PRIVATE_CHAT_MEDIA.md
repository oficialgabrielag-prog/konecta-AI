# KONECTA CyberShield — Private chat media hardening

Status: design checkpoint on an isolated branch. No production resources are changed by this document.

## Confirmed code-path findings

- Chat attachments are uploaded from the browser through `uploadMediaToCloudinary(..., { kind: 'chat' })`.
- The current Cloudinary upload helper returns a `secure_url`; the chat message persists that URL in `public.messages.attachment_url`.
- The chat data client reads `messages.attachment_url` and returns it to the UI as `attachment_url` / `media_url`.
- The existing R2 Worker configuration binds the current `konecta-media` bucket. Its public media URL flow is separate from Supabase row-level security.
- The server already contains R2 signing helpers, but the current helper resolves against the configured bucket and public URL configuration. It must not be assumed to target a new private bucket until a separate binding/configuration is added and verified.

## Security objective

New direct-message attachments must not be retrievable merely by knowing a permanent public URL. Access must be authorized against the authenticated Supabase user and the message's conversation membership on every retrieval.

## Target architecture

1. Create a dedicated private R2 bucket for chat attachments. Do not reuse or change the public media bucket. Do not enable an `r2.dev` public endpoint or public custom domain for the private bucket.
2. Give the Worker/server a separate private-bucket binding and credentials scoped only to the operations it needs. Keep all secrets server-side.
3. Store an opaque storage reference and provider metadata for new chat attachments. Never treat a client-supplied object key or URL as proof of authorization.
4. Authenticate the requester with Supabase Auth. Resolve the message by message ID on the server, then verify that the requester is a current member of that message's conversation and that the message/attachment has not expired.
5. Only after authorization, issue a short-lived signed GET URL or proxy the object through an authenticated endpoint. Use private/no-store cache headers. Support byte-range requests for audio and video.
6. Update the chat client to request media access by message ID, not by arbitrary object key. Preserve existing messages and legacy media while the migration is planned.
7. Treat Cloudinary chat uploads as legacy/public until a server-authorized delivery strategy is configured and tested. Do not change global Cloudinary presets because they may also serve public posts, profile media, videos, books, and other platform content.

## Required schema review before migration

Inspect the deployed `messages` schema, existing constraints, triggers, indexes, RLS policies, and all writers/readers before adding fields. Candidate metadata includes a provider enum/text field and an opaque object key, but names and types must be finalized against the live schema. Do not store signed URLs in the database.

## Safe rollout sequence

- Phase A — code-only: implement the isolated private-bucket path, authorization endpoint, client retrieval adapter, and automated tests behind a disabled feature flag.
- Phase B — non-production verification: provision a separate private bucket and staging secrets; verify uploads, downloads, expiry, authorization, range requests, and rollback.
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
- Do not deploy, alter production bucket settings, run migrations, migrate files, or delete legacy objects without a separate explicit approval.
