#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const testsDir = join(repoRoot, "tests");
const testFiles = readdirSync(testsDir)
  .filter((name) => name.endsWith(".test.mjs"))
  .map((name) => join(testsDir, name));

console.log(`Node ${process.version} on ${process.platform}/${process.arch}`);
if (Number(process.versions.node.split(".")[0]) < 18) {
  console.error("Node.js 18 or newer is required.");
  process.exit(1);
}

const testResult = spawnSync(process.execPath, ["--test", ...testFiles], { stdio: "inherit" });
if (testResult.status !== 0) process.exit(testResult.status ?? 1);

const home = homedir();
const installedMod = join(home, ".commandcode", "mods", "openviking.ts");
const installedRuntime = join(home, ".commandcode", "openviking", "host-commandcode.mjs");
console.log(`\nInstalled mod:     ${existsSync(installedMod) ? installedMod : "not found"}`);
console.log(`Installed runtime: ${existsSync(installedRuntime) ? installedRuntime : "not found"}`);

const commandCodeBin = process.env.CMD_BIN || (process.platform === "win32" ? "cmd.cmd" : "cmd");
const plugins = spawnSync(commandCodeBin, ["plugins", "list"], { encoding: "utf8", timeout: 15_000 });
if (!plugins.error && plugins.status === 0) {
  console.log("\n--- cmd plugins list ---");
  process.stdout.write(plugins.stdout);
} else {
  console.log("\nSkipped `cmd plugins list` (Command Code CLI not available here).");
}
