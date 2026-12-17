# Upstreaming to OpenViking

This note summarizes OpenViking's contribution rules (as of commit `b745f52`) and how this
integration could be contributed upstream.

Tracking issue: https://github.com/volcengine/OpenViking/issues/9520

No upstream PR has been opened yet.

## Findings from the contribution guide

- **Scope and size.** One coherent problem per PR. PRs around 100 changed lines are reviewed
  fastest; 200 or fewer are prioritized. Generated, vendored, and lock files do not count toward
  that size.
- **Discuss first.** Open an issue or discussion before implementing changes that affect public
  configuration/integration semantics, session lifecycle, memory extraction, or multiple owner
  modules. This integration affects session lifecycle.
- **Area routing.** Agent plugins and memory-plugin examples are in the Integration area; the
  guide lists `@t0saki` and `@ZaynJarvis` for that area.
- **Plugin quality bar.** Plugin changes are expected to use the existing owner of a rule instead
  of reimplementing it, include focused validation, and add tests/fixtures where they protect a
  public contract.
- **Adding a host.** `docs/en/agent-integrations/18-plugin-development.md` requires a new host to
  supply a host contract, event mapping, payload/transcript decoding, fixtures, registration
  files, sync/installer integration, English and Chinese documentation, and generated host-table
  entries. Host tables are checked by CI.
- **Tests and CI.** `pr.yml` runs the memory plugin tests (`examples/memory-plugin-shared/` and
  `agent-plugins/plugin.test.mjs`), and CI checks that generated shared copies are current.
- **Commit and PR style.** Conventional Commits are required for PR titles and commits. The PR
  template asks for observable behavior, validation commands, and an accurate **Human Involvement**
  selection.
- **Licensing.** The main server/frontend/VikingBot project is AGPLv3. `examples/` and
  `agent-plugins/` are explicitly Apache-2.0. An upstream contribution to those directories would
  be under Apache-2.0.

## Fit analysis

The portable skills + MCP package already fits Command Code as-is. OpenViking's existing
`agent-plugins/` package is Agent Plugins 1.0 and loads unchanged in Command Code, so there is no
upstream change needed for the skills/MCP surface.

The new part is lifecycle automation. OpenViking's hook-script host contract assumes host events
for prompt submission, session end, and pre-compaction. Command Code's `settings.json` hooks
expose only `SessionStart`, `PreToolUse`, `PostToolUse`, and `Stop`; the missing events are
available through Command Code's mod API. This repository therefore implements a Command Code
**in-process mod** that calls OpenViking's shared `lib/flow` directly (similar in shape to the
OpenCode, DSH, and pi integrations), rather than a hook-script host under
`examples/agent-hook-plugin/hosts/`.

Consequences for an upstream PR:

- A hook-only host addition under `examples/agent-hook-plugin/hosts/commandcode/` would lose
  prompt recall and session-end/pre-compaction commits. It is not the right upstream shape.
- The clean upstream shape would be a new in-process example plugin (for example
  `examples/commandcode-plugin/`) containing the host adapter, the Command Code mod entrypoint,
  generated shared-lib copies, tests, and documentation, or a minimal example/guide that points at
  this standalone repository.
- That is larger than a 100-line focused PR and touches a new harness integration, so maintainer
  design confirmation should come first.

## Recommended path

1. Publish this repository publicly as a standalone integration and gather usage feedback.
2. Open an OpenViking issue (not a PR) with the draft below, linking the repository and asking
   whether maintainers want a new in-process example plugin or a documentation link only.
3. If maintainers approve a PR, prepare a focused change:
   - Add `examples/commandcode-plugin/` with `host.mjs`, the mod entrypoint, and generated
     `lib/shared` copies via `examples/memory-plugin-shared/sync.mjs`.
   - Add tests/fixtures under the shared plugin test layout and include the plugin in the
     relevant CI path filters.
   - Add English and Chinese integration docs and any host-table/delta rows required by the
     generator.
   - Keep the contribution Apache-2.0, use a Conventional Commit title, complete the PR template,
     and list the exact validation commands run.
4. Do not submit a PR before the design question is answered, because the change affects session
   capture/commit lifecycle.

## Draft issue

```markdown
Title: feat(integration): Command Code support (Agent Plugin + lifecycle mod)

Command Code implements Agent Plugins 1.0, so OpenViking's existing skills + MCP package loads
there unchanged. Its lifecycle hooks are exposed through a TypeScript mod API rather than hook
scripts, so automatic recall/capture needs a small mod that calls OpenViking's shared flow
in-process (similar to the OpenCode/DSH/pi integrations).

I built and tested a standalone integration:
https://github.com/devnullvoid/commandcode-openviking

What works (verified against OpenViking 0.5.7 and Command Code 1.99.0):
- Agent Plugin: OpenViking skills + stdio MCP proxy (no upstream change needed)
- Session-start profile/skill context injection
- Per-prompt recall triggered from committed user messages (works in interactive and headless -p)
- Turn capture, pre-compaction capture/commit, and detached session-end commit
- viking:// URI guard for file/shell tools and session_history session defaulting
- Captured turns land in OpenViking sessions with the cmd- prefix

Limitations:
- Subagent runs are not captured separately
- Session-end commit runs in a detached worker due to Command Code's ~300 ms mod teardown grace
- ov-memory-doctor is not bundled

Would maintainers prefer:
1. a new in-process example under examples/commandcode-plugin (host adapter + mod + tests/docs), or
2. keeping the integration standalone and linking it from the integrations docs?
```
