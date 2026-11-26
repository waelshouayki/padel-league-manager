# Padel League Manager

A React + TypeScript starter for managing Padel round-robin tournaments.

## Included in this first build

- Padel-inspired landing page and custom hero background.
- Responsive dashboard layout.
- Dynamic team and court count controls.
- Round-robin fixture generation, including odd team counts (bye rounds).
- Preview leaderboard and match schedule.
- Score-entry UI with a configurable winning target.
- Supabase client placeholder and initial SQL schema.
- GitHub Pages deployment workflow.

## Important status

This is **Version 0.1 – UI and scheduling prototype**. The dashboard currently uses in-memory browser state. Supabase tables are provided, but production persistence, secure admin login, team-specific edit tokens, real-time subscriptions, and transactional server-side scheduling/result validation still need to be connected before using it for a live tournament.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder run:

   ```bash
   npm install
   npm run dev
   ```

3. Open the local URL shown by Vite.

## Connect Supabase

1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.
3. Copy `.env.example` to `.env`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Restart the dev server.

Only the Supabase anon/public key belongs in the frontend. Never place a service-role key in a Vite environment variable.

Before production:
- Implement Supabase Auth for administrators.
- Add Edge Functions for team-token validation, match result validation, and court scheduling.
- Replace permissive public-read policies with access policies appropriate to your privacy requirements.
- Add real-time subscriptions and integration tests.

## GitHub Pages deployment

1. Create a GitHub repository named `padel-league-manager`.
2. Push this project to the `main` branch.
3. In GitHub: Settings → Pages → Build and deployment → Source: GitHub Actions.
4. The included workflow builds and deploys on every push to `main`.

If your repository has a different name, update `base` in `vite.config.ts` to `/<repository-name>/`. For a custom domain or user-site repository, adjust the base path accordingly.

## Scheduling note

The fixture generator uses the circle method. The visible court allocation in this prototype is a basic preview, not a production scheduler. A production scheduler should assign one batch at a time using a transaction, considering team availability and rest time, and should only release a court after a confirmed match result.
