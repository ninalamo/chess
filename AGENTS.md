<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Code Location

- Application code lives in `chess-next-scaffold/` (Next.js App Router scaffold created by `00-bare-scaffold`), kept to the standard `create-next-app` layout enforced in `chess-next-scaffold/AGENTS.md`.
- Run commands (`npm run dev`, `npm run build`, `npm run lint`, etc.) inside `chess-next-scaffold/`. New app/component/domain files go under `chess-next-scaffold/src/app/**`; static assets go under `chess-next-scaffold/public/`; config stays at the scaffold root.
- See `constitution.md` and `specs/active/spec-tracker.md` for governing rules and the UI-first spec roadmap.
