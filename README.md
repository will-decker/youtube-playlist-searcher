YouTube Playlist Searcher is being modernized with Next.js 16, TypeScript, and PostgreSQL. The new `/library` workflow connects Google with read-only YouTube access and imports complete, verified playlist snapshots. The original public search remains at `/search`.

See [Connected library setup](docs/library-import-implementation.md) for OAuth, database migrations, the background worker, and verification. The local pilot is configured with Supabase and Google OAuth; two real private-playlist imports and token renewal passed. Other environments require their own secrets and exact callback configuration.

The library also includes a review workspace: sort and filter the complete snapshot, select entries across pages, and save Keep / protect, Review later, or Removal candidate decisions. Decisions stay attached to individual playlist memberships through reimports. They do not modify YouTube. Run `npm run db:migrate` when updating an existing installation to apply the review schema.

AI-assisted review proposes decisions with metadata evidence, explanations, and uncertainty. Each playlist has its own saved purpose; an optional AI scan suggests three possible review directions for you to choose. Focused sessions show 10 entries, with separate attention and batch Keep queues. Protected entries stay protected and approvals remain explicit. Changing criteria requires a fresh review; earlier results retain their original purpose. It uses the server's existing `OPENAI_API_KEY`; run `npm run db:migrate` to apply migrations through `004-review-criteria.sql`. See [AI review setup, limits, and verification](docs/ai-review-implementation.md).

## Getting Started

Use Node 24 LTS (`.nvmrc`), install dependencies, and start the app:

```bash
npm ci
npm run dev
```

Open [your library](http://localhost:3000/library) or [public search](http://localhost:3000/search). The library shows a setup state until OAuth and PostgreSQL are configured.

## Environment

Add the required variables from `.env.example` to `.env.local`, preserving any existing values. Use Node 24 LTS (`.nvmrc`).

`YOUTUBE_API_KEY` is required for public playlist lookup. The connected library instead uses `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`. Follow the [setup guide](docs/library-import-implementation.md) to register the exact Google callback URL, apply migrations with `npm run db:migrate`, and start the background process with `npm run worker`.

Transcript search first uses public captions through `youtube-transcript`. To enable the optional OpenAI fallback for videos without public captions, configure:

```bash
TRANSCRIPT_FALLBACK_PROVIDER=openai
TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE=https://your-audio-service.example/audio/{videoId}.mp3
OPENAI_API_KEY=...
OPENAI_TRANSCRIBE_MODEL=gpt-4o-mini-transcribe
```

`TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE` must include `{videoId}` and return a downloadable audio file (`mp3`, `mp4`, `mpeg`, `mpga`, `m4a`, `wav`, or `webm`). Public captions remain the fast path; the OpenAI transcription path only runs when captions are empty or unavailable and the fallback is fully configured.

## Verification

```bash
npm test
npm run build
npm run typecheck
```

With the app running locally and Google Chrome installed, run `npm run test:e2e`. Connected browser cases use fixtures; database tests use PGlite with the production SQL schema. Separate live pilot checks verified Google consent, token renewal, 80-playlist discovery, complete 64- and 642-entry imports, and background completion with the library tab closed. Revoked-grant reconnection and disconnect/deletion still need live acceptance.

## Application structure and hosting

- `app/library` and `app/api/library`: new TypeScript library screens and authenticated endpoints.
- `server`: Google connection, PostgreSQL access, import checkpoints, and snapshot search.
- `db` and `scripts`: schema migration and background import/retention worker.
- `pages` and `components`: existing landing page, public search, and transcript viewer.

A hosted pilot needs a Next.js Node runtime, PostgreSQL, and a supervised `npm run worker` process sharing the same database and OAuth configuration. The worker continues imports after the browser closes and removes stale API metadata. A serverless web deployment alone does not provide those background duties. See the [implementation and setup guide](docs/library-import-implementation.md) for the selected architecture and remaining acceptance checks.
