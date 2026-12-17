# Vendored OpenViking sources

- Repository: https://github.com/volcengine/OpenViking
- Commit: b745f52686c0ca90b1fd81b7d30342148ae9b8c6
- agent-hook-plugin version: 1.0.6
- Synced: 2026-12-17

- `src/runtime/lib/` and `src/runtime/plugin.json` come from
  `examples/agent-hook-plugin/`.
- `plugin/servers/`, `plugin/skills/`, `plugin/mcp.json`, and `plugin/LICENSE`
  come from `agent-plugins/` and `examples/agent-hook-plugin/skills/`.

These files are licensed under Apache-2.0; see `LICENSE-APACHE` and `plugin/LICENSE`.
Regenerate with `node scripts/sync-upstream.mjs <OpenViking checkout>`.
