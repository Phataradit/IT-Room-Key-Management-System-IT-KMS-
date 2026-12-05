<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Use the single-context layout. See `docs/agents/domain.md`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Cross-AI Context & Handoff Protocol

## 1. Mandatory Session Start (Context Sync)
- At the start of every new session, or whenever the user says "ทำต่อ", "resume", or "continue", you MUST read `.ai/HANDOFF.md` and run `git status` BEFORE answering or modifying any code.
- Briefly confirm the loaded context in 2-3 lines and immediately proceed with the Immediate Next Steps.

## 2. Continuous Auto-Save & Explicit Handoff
- After completing any meaningful code modification, command execution, or debugging step, silently update `.ai/HANDOFF.md` so the state is always fresh even if usage quota runs out unexpectedly.
- Whenever the user says "handoff", "/handoff", or "ส่งต่อ", thoroughly update `.ai/HANDOFF.md` with all recent decisions, modified files, edge cases, and exact next steps, then confirm readiness to switch agents.
