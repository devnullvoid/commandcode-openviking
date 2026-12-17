# OpenViking for Command Code

A standalone integration that brings [OpenViking](https://github.com/volcengine/OpenViking)'s
persistent context to [Command Code](https://commandcode.ai): automatic session-start context,
per-prompt recall, conversation capture and commits, a `viking://` URI guard, Agent Skills, and
the OpenViking MCP tools.

This is an independent integration, not an official OpenViking or Command Code project.

## What it provides

| Surface | How it loads | What it does |
| --- | --- | --- |
| Agent Plugin | `cmd plugins add plugin` | Bundles four OpenViking skills (`openviking-memory`, `openviking-skills`, `openviking-rule-search`, `ov-experience-memory`) and a stdio MCP proxy exposing the server's MCP tools as `mcp__openviking_openviking__*`. |
| Mod | `~/.commandcode/mods/openviking.ts` | Implements Command Code lifecycle hooks for OpenViking's shared flow: session-start injection, prompt recall, turn capture, pre-compaction capture/commit, session-end commit, `viking://` guard, and `session_history` session defaulting. |
| Runtime | `~/.commandcode/openviking/` | The Command Code host adapter plus a vendored copy of OpenViking's shared plugin library. |

## Requirements

- Command Code 1.98 or newer (tested with 1.99.0 on Linux).
- Node.js 22 or newer.
- A reachable OpenViking server (tested with 0.5.7) configured in `~/.openviking/ovcli.conf`, or
  through the standard `OPENVIKING_URL` / `OPENVIKING_API_KEY` environment variables. The MCP
  proxy and hooks both use the same credential resolution as the `ov` CLI.

## Install

```bash
git clone https://github.com/devnullvoid/commandcode-openviking.git
cd commandcode-openviking
node scripts/install.mjs
```

The installer:

1. Copies `src/mod/openviking.ts` to `~/.commandcode/mods/openviking.ts`.
2. Copies the host adapter and vendored flow to `~/.commandcode/openviking/`.
3. Installs `plugin/` with `cmd plugins add`. If a skill of the same name already exists at user
   level (`~/.commandcode/skills` or `~/.agents/skills`), that skill is omitted from the staged
   install so Command Code does not report a shadowed-skill warning.

Start a new `cmd` session (or run `/reload` in an existing one), then check:

- `/plugins` or `cmd plugins list` — the `openviking` plugin, its skills, and MCP server.
- `/mcp` — the `openviking_openviking` server connection and tools.
- `cmd mods list` — the `openviking` mod with no load warnings.

Set `OPENVIKING_DEBUG=1` in the environment that launches `cmd` to write shared-flow logs to
`~/.openviking/logs/commandcode-hooks.log`.

## How the hooks map

| Command Code hook | OpenViking stage | Behavior |
| --- | --- | --- |
| `onSessionStart` → injected via `transformContext` | `SessionStart` | Injects the user profile, memory index, and OpenViking skill catalog. |
| `transformMessage` → injected via `transformContext` | `UserPromptSubmit` | Recalls relevant memories, resources, and skills for each committed user message. The injected block is ephemeral and never written to the transcript. |
| `onRunEnd` | `Stop` (`turnEnd`) | Captures new conversation turns into OpenViking session `cmd-<command-code-session-id>` and sets the server auto-commit policy. |
| `cmd.on("compaction_start")` | `PreCompact` (`compactSoon`) | Captures and commits before compaction. |
| `onSessionEnd` | `SessionEnd` (`end`) | Spawns a detached worker to capture and commit, surviving Command Code's ~300 ms mod teardown grace. |
| `beforeToolCall` | `PreToolUse` (`toolCall`) | Denies file tools pointed at `viking://` URIs, warns on shell commands carrying one, and fills the current session into `session_history` MCP calls. |

Subagent runs are skipped so their internal turns are not mixed into the parent session; the
parent's tool call and result remain part of the captured conversation.

## Configuration

Behavior settings use the standard OpenViking plugin layers (environment variables,
`.openviking/config.local.json`, `.openviking/config.json`, and `plugin` sections in
`~/.openviking/ovcli.conf`). Useful switches:

- `OPENVIKING_AUTO_RECALL=0` — disable automatic prompt recall.
- `OPENVIKING_AUTO_CAPTURE=0` — disable capture and commits.
- `OPENVIKING_COMMANDCODE_DISABLED=1` — skip loading the Command Code mod entirely.
- `OPENVIKING_DEBUG=1` — enable shared-flow logging.

The Command Code host uses the config name `commandcode`, hook state under
`~/.openviking/hook-state/commandcode/`, and session prefix `cmd-`.

## Tests and verification

```bash
npm test
node scripts/verify.mjs
```

`npm test` runs the offline host-adapter tests (URI guard, `session_history` rewrite, turn
decoding/cursors) and Agent Plugin conformance checks. See [docs/VERIFICATION.md](docs/VERIFICATION.md)
for the live verification performed against a real OpenViking server and Command Code session.

## Updating the vendored OpenViking code

`src/runtime/lib`, `src/runtime/plugin.json`, `plugin/servers`, and `plugin/skills` come from
OpenViking's `examples/` and `agent-plugins/` trees (Apache-2.0). To refresh them from a local
OpenViking checkout:

```bash
node scripts/sync-upstream.mjs /path/to/OpenViking
npm test
node scripts/install.mjs
```

The sync script records the upstream commit and plugin version in `src/runtime/SOURCE.md` and
reapplies the `commandcode` client id in the MCP proxy.

## Limitations

- Command Code mod session hooks get roughly 300 ms of teardown time. The session-end commit
  therefore runs in a detached worker; if the OpenViking server is unreachable, the shared flow's
  offline queue and the server's idle/token auto-commit policy remain the fallback.
- Prompt recall is triggered from committed user messages, so it works in interactive and headless
  `-p` runs, but slash-command invocations and image-only prompts have no recall query.
- `ov-memory-doctor` is not bundled because its commands are specific to the other hook
  integrations. Use the OpenViking MCP tools or the `ov` CLI for diagnostics.
- The plugin targets the same OpenViking server/credentials as the other OpenViking plugins; do
  not configure a second server just for Command Code.

## License

Original code in this repository (the mod, host adapter, installer, tests, and docs) is licensed
under the MIT License; see [LICENSE](LICENSE).

Vendored and adapted OpenViking materials remain under the Apache License 2.0:

- `src/runtime/lib/` and `src/runtime/plugin.json` — from `examples/agent-hook-plugin`.
- `plugin/servers/`, `plugin/skills/`, and `plugin/LICENSE` — from `agent-plugins/` and
  `examples/agent-hook-plugin/skills/`.

See [NOTICE](NOTICE), `src/runtime/LICENSE-APACHE`, and `plugin/LICENSE`.

## Upstream contribution

OpenViking's contribution rules and the suggested path for a possible upstream PR are documented
in [docs/UPSTREAM.md](docs/UPSTREAM.md). The upstream tracking issue is
[volcengine/OpenViking#9520](https://github.com/volcengine/OpenViking/issues/9520).
