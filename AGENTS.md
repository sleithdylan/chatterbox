# AGENTS.md: AI interaction and execution guide

Humans: see CONTRIBUTING.md and docs/.

## Authoritative references

| Topic | Source |
|---|---|
| Architecture | docs/PROJECT_STRUCTURE.md |
| HTTP surface | docs/API.md |
| Env / tooling | docs/CONFIGURATION.md |
| Tests | docs/TESTING.md |

## Key commands

| Command | Purpose |
|---|---|
| `npm run dev` | tsx watch server |
| `npm run build` | `tsc` |
| `npm start` | run `dist/index.js` |
| `npm test` | Vitest |
| `npm run lint` | ESLint |
| `npm run type-check` | `tsc --noEmit` |

## Operating principles

- Keep the stack lean (Hono + Zod). Do not Nest-ify this starter.
- Fail fast on invalid env.
- Prefer JSON error shapes from `AppError`.
- Copy `src/_module-template_/` when adding domains.

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default canonical role names as-is (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
