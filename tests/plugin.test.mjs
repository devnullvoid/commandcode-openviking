import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "plugin");
const EXPECTED_SKILLS = [
  "openviking-memory",
  "openviking-rule-search",
  "openviking-skills",
  "ov-experience-memory",
];

const readJson = (rel) => JSON.parse(readFileSync(join(PLUGIN_ROOT, rel), "utf8"));

test("plugin.json is a valid Agent Plugins 1.0 manifest", () => {
  const manifest = readJson("plugin.json");
  assert.equal(manifest.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  assert.equal(manifest.name, "openviking");
  assert.match(manifest.version, /^\d+\.\d+\.\d+/);
  assert.equal(manifest.license, "Apache-2.0");
  assert.equal(typeof manifest.description, "string");
});

test("mcp.json declares the OpenViking stdio proxy", () => {
  const manifest = readJson("plugin.json");
  const mcp = readJson("mcp.json");
  assert.equal(mcp.$schema, "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json");
  assert.equal(manifest.$schema.split("/")[4], mcp.$schema.split("/")[4]);
  const server = mcp.mcpServers?.openviking;
  assert.ok(server, "openviking server missing");
  assert.equal(server.type, "stdio");
  assert.equal(server.command, "node");
  assert.deepEqual(server.args, ["${PLUGIN_ROOT}/servers/mcp-proxy.mjs"]);
  assert.ok(existsSync(join(PLUGIN_ROOT, "servers", "mcp-proxy.mjs")));
});

test("proxy identifies itself as the commandcode harness", () => {
  const proxy = readFileSync(join(PLUGIN_ROOT, "servers", "mcp-proxy.mjs"), "utf8");
  assert.match(proxy, /buildProxyConnection\("commandcode"/);
});

test("skills match the documented set and frontmatter", () => {
  const skillsDir = join(PLUGIN_ROOT, "skills");
  const found = readdirSync(skillsDir)
    .filter((entry) => statSync(join(skillsDir, entry)).isDirectory())
    .sort();
  assert.deepEqual(found, EXPECTED_SKILLS);

  for (const name of found) {
    const raw = readFileSync(join(skillsDir, name, "SKILL.md"), "utf8");
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(raw);
    assert.ok(frontmatter, `${name} lacks frontmatter`);
    assert.match(frontmatter[1], new RegExp(`^name:\\s*${name}$`, "m"));
    assert.match(frontmatter[1], /^description:/m);
  }
});

test("all plugin .mjs files pass node --check", () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith(".mjs")) files.push(full);
    }
  };
  walk(PLUGIN_ROOT);
  assert.ok(files.length > 0);
  for (const file of files) {
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    assert.equal(result.status, 0, `node --check failed for ${file}: ${result.stderr}`);
  }
});
