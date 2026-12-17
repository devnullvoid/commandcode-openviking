#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const source = process.argv[2] || process.env.OPENVIKING_SRC;

if (!source) {
  console.error("Usage: node scripts/sync-upstream.mjs <path-to-OpenViking-checkout>");
  process.exit(1);
}

const upstream = resolve(source);
const hookPlugin = join(upstream, "examples", "agent-hook-plugin");
const agentPlugins = join(upstream, "agent-plugins");

for (const required of [
  join(hookPlugin, "lib"),
  join(hookPlugin, "plugin.json"),
  join(hookPlugin, "skills"),
  join(upstream, "examples", "LICENSE"),
  join(agentPlugins, "servers"),
  join(agentPlugins, "mcp.json"),
  join(agentPlugins, "LICENSE"),
]) {
  if (!existsSync(required)) {
    console.error(`Missing upstream path: ${required}`);
    process.exit(1);
  }
}

const SKILLS = [
  "openviking-memory",
  "openviking-skills",
  "openviking-rule-search",
  "ov-experience-memory",
];

const commitResult = spawnSync("git", ["-C", upstream, "rev-parse", "HEAD"], { encoding: "utf8" });
const commit = commitResult.status === 0 ? commitResult.stdout.trim() : "unknown";
const hookManifest = JSON.parse(readFileSync(join(hookPlugin, "plugin.json"), "utf8"));
const version = String(hookManifest.version || "0.0.0");

const runtimeDir = join(repoRoot, "src", "runtime");
rmSync(join(runtimeDir, "lib"), { recursive: true, force: true });
cpSync(join(hookPlugin, "lib"), join(runtimeDir, "lib"), { recursive: true });
copyFileSync(join(hookPlugin, "plugin.json"), join(runtimeDir, "plugin.json"));
copyFileSync(join(upstream, "examples", "LICENSE"), join(runtimeDir, "LICENSE-APACHE"));

const pluginDir = join(repoRoot, "plugin");
rmSync(join(pluginDir, "servers"), { recursive: true, force: true });
cpSync(join(agentPlugins, "servers"), join(pluginDir, "servers"), { recursive: true });
copyFileSync(join(agentPlugins, "mcp.json"), join(pluginDir, "mcp.json"));
copyFileSync(join(agentPlugins, "LICENSE"), join(pluginDir, "LICENSE"));

const proxyPath = join(pluginDir, "servers", "mcp-proxy.mjs");
const proxySource = readFileSync(proxyPath, "utf8");
const patchedProxy = proxySource.replace(
  'buildProxyConnection("agent-plugins"',
  'buildProxyConnection("commandcode"',
);
if (!patchedProxy.includes('buildProxyConnection("commandcode"')) {
  console.error(`Could not patch mcp-proxy.mjs: expected buildProxyConnection("agent-plugins"` + ")");
  process.exit(1);
}
writeFileSync(proxyPath, patchedProxy);

rmSync(join(pluginDir, "skills"), { recursive: true, force: true });
mkdirSync(join(pluginDir, "skills"), { recursive: true });
for (const skill of SKILLS) {
  const src = join(hookPlugin, "skills", skill);
  if (!existsSync(src)) {
    console.error(`Missing upstream skill: ${skill}`);
    process.exit(1);
  }
  cpSync(src, join(pluginDir, "skills", skill), { recursive: true });
}

const manifestPath = join(pluginDir, "plugin.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.version = version;
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

writeFileSync(
  join(runtimeDir, "SOURCE.md"),
  `# Vendored OpenViking sources\n\n` +
    `- Repository: https://github.com/volcengine/OpenViking\n` +
    `- Commit: ${commit}\n` +
    `- agent-hook-plugin version: ${version}\n` +
    `- Synced: ${new Date().toISOString().slice(0, 10)}\n\n` +
    `- \`src/runtime/lib/\` and \`src/runtime/plugin.json\` come from\n` +
    `  \`examples/agent-hook-plugin/\`.\n` +
    `- \`plugin/servers/\`, \`plugin/skills/\`, \`plugin/mcp.json\`, and \`plugin/LICENSE\`\n` +
    `  come from \`agent-plugins/\` and \`examples/agent-hook-plugin/skills/\`.\n\n` +
    `These files are licensed under Apache-2.0; see \`LICENSE-APACHE\` and \`plugin/LICENSE\`.\n` +
    `Regenerate with \`node scripts/sync-upstream.mjs <OpenViking checkout>\`.\n`,
);

console.log(`Synced OpenViking ${commit.slice(0, 12)} (agent-hook-plugin ${version}).`);
console.log("Run `npm test` and `node scripts/install.mjs` next.");
