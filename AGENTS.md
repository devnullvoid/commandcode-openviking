# AGENTS.md

Notes for future coding sessions working on this repository.

## Purpose

This repository is an independent OpenViking integration for Command Code. It has two runtime
surfaces:

- `plugin/` is an Agent Plugins 1.0 package (skills + stdio MCP proxy) installed with
  `cmd plugins add`.
- `src/mod/openviking.ts` is a Command Code mod that supplies lifecycle hooks and imports the
  vendored OpenViking flow in `src/runtime/`.

The local install target is `~/.commandcode/`; the installer copies files there. Do not edit the
installed copy under `~/.commandcode/` as the source of truth — edit this repository and run
`node scripts/install.mjs`.

## Layout

- `src/mod/openviking.ts` — Command Code mod (hooks: session start, prompt recall, turn capture,
  compaction, session end, tool guard).
- `src/runtime/host-commandcode.mjs` — OpenViking host adapter for Command Code messages/tools.
- `src/runtime/worker-end.mjs` — detached session-end capture/commit worker.
- `src/runtime/lib/` — vendored OpenViking `examples/agent-hook-plugin/lib`; do not edit by hand.
- `plugin/` — Agent Plugin package: `plugin.json`, `mcp.json`, `servers/`, `skills/`.
- `scripts/install.mjs` — local installer; stages `plugin/` while skipping user-shadowed skills.
- `scripts/sync-upstream.mjs` — refreshes vendored code from an OpenViking checkout.
- `scripts/verify.mjs` — offline verification wrapper.
- `tests/` — offline tests (`node --test`).
- `docs/UPSTREAM.md` — upstream PR analysis and draft issue.
- `docs/VERIFICATION.md` — live validation notes.

## Commands

```bash
npm test                                  # offline tests
node scripts/verify.mjs                   # tests + environment checks
node scripts/install.mjs                  # install into ~/.commandcode
node scripts/sync-upstream.mjs <checkout> # refresh vendored OpenViking files
```

Live checks require a reachable OpenViking server and Command Code model access. Run them only when
needed; see `docs/VERIFICATION.md`.

## Invariants

- Keep behavior in OpenViking's shared flow (`src/runtime/lib`); the host adapter only describes
  Command Code payloads/messages and must not reimplement recall, capture, commits, or queueing.
- Prompt recall is triggered from `transformMessage` for committed user messages because Command
  Code's headless `-p` path bypasses `transformInput`.
- Session-end commits run in `worker-end.mjs` because mod session hooks only get ~300 ms at
  teardown.
- The mod must never throw from a hook; failures are logged only when `OPENVIKING_DEBUG=1`.
- Do not add credentials or local config to the repository. Never copy `~/.openviking/ovcli.conf`,
  `~/.openviking/ov.conf`, Command Code auth files, session transcripts, or real session IDs into
  the repo or tests.

## Licenses

- Original code (mod, host adapter, scripts, tests, docs) is MIT; see top-level `LICENSE`.
- Vendored OpenViking materials are Apache-2.0: `src/runtime/lib/`, `src/runtime/plugin.json`,
  `plugin/servers/`, `plugin/skills/`, `plugin/LICENSE`. Preserve their notices and do not relicense
  them as MIT.

## Upstream

Before opening a PR to OpenViking, read `docs/UPSTREAM.md`. OpenViking prefers small, focused PRs
and asks contributors to open an issue/discussion before changes affecting session lifecycle or
integration. The mod is Command Code-specific; an upstream contribution would likely be a new
example plugin rather than an edit to a hook host.
