# Verification

Offline tests run anywhere:

```bash
npm test
node scripts/verify.mjs
```

The host-adapter tests cover the `viking://` URI guard (read/write deny, shell notice, `ov`
command exemption), OpenViking MCP tool non-interference, `session_history` session defaulting,
and turn decoding/cursor advancement. The plugin tests cover the Agent Plugins 1.0 manifests,
skill layout, proxy identity, and syntax-check every plugin `.mjs` file.

## Live validation performed

Environment:

- Linux x86_64
- Command Code 1.99.0
- Node.js 22.23.3
- OpenViking server 0.5.7 via `~/.openviking/ovcli.conf` (credentials and endpoint omitted)

Observed results:

| Check | Command / prompt shape | Result |
| --- | --- | --- |
| Plugin load | `cmd plugins list` | `openviking` plugin loaded with skills and server `openviking_openviking` (`mcp__openviking_openviking__*`); no rejected plugins or skipped files. |
| Mod load | `cmd mods list` | `openviking · user · ~/.commandcode/mods/openviking.ts`, no warnings. |
| Session-start injection | Headless prompt asking for the `<openviking-context>` source attribute | Model replied `BLOCK session-start`. |
| Prompt recall | Headless prompt about a stored memory; `OPENVIKING_DEBUG=1` | Logged `UserPromptSubmit` recall (`entries: 10`, `usedTokens: 1553`); the model answered from the recalled context. |
| MCP tool call | Ask the model to call the `*__find` OpenViking tool | Model called `mcp__openviking_openviking__find` and received a matching memory URI. |
| `viking://` guard | Ask the model to call `read_file` on `viking://~/memories/profile.md` | Tool was blocked with the OpenViking MCP `read` hint; no filesystem read occurred. |
| Turn capture | Headless runs with capture enabled | Hook log recorded `Stop` capture (`sent: 2`, `sent: 4`, `sent: 6` messages across runs) and `commit_policy` status 200. |
| Session-end commit | Worker log / OpenViking session state | `SessionEnd` commit returned `ok: true, status: "accepted"`; `capturedSinceCommit` reset to 0 and temp payloads were cleaned up. |

Example live prompts (require a running Command Code session with model access and a reachable
OpenViking server):

```text
If the conversation contains an <openviking-context> block, reply exactly BLOCK followed by its source attribute; otherwise reply NONE.
```

```text
Call the OpenViking MCP tool whose name ends with __find with query '<your query>' and limit 1. Report the exact tool name you called and whether it succeeded.
```

```text
You must call the read_file tool once with file_path set exactly to viking://~/memories/profile.md. Then quote the exact tool result you received.
```

The live run created OpenViking sessions with the `cmd-` prefix; their IDs are not recorded here.
