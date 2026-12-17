# OpenViking Agent Plugin for Command Code

This is the OpenViking Agent Plugins 1.0 package adapted for Command Code. It bundles:

- Agent Skills under `skills/`:
  - `openviking-memory`
  - `openviking-skills`
  - `openviking-rule-search`
  - `ov-experience-memory`
- A stdio MCP proxy, `servers/mcp-proxy.mjs`, registered as the `openviking` server in
  `mcp.json`. It connects to the OpenViking server's streamable-HTTP `/mcp` endpoint using the
  shared `~/.openviking/ovcli.conf` credentials.
- The hook-driven lifecycle (recall, capture, commits, URI guard) is supplied separately by the
  Command Code mod in this repository.

Install or refresh the plugin from the repository root with:

```bash
node scripts/install.mjs
```

or directly:

```bash
cmd plugins add ./plugin
```

The installer omits a plugin skill when a user-level skill with the same name already exists, so
Command Code does not report a shadowed-skill warning.

The `servers/shared/` modules are generated copies from the OpenViking repository's
`examples/agent-hook-plugin/lib` and should not be edited by hand. Refresh them with
`node scripts/sync-upstream.mjs <OpenViking checkout>`.

License: Apache-2.0 (see `LICENSE`).
