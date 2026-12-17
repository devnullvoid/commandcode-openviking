#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const home = homedir();
const commandCodeDir = join(home, ".commandcode");
const runtimeDest = join(commandCodeDir, "openviking");
const modDest = join(commandCodeDir, "mods", "openviking.ts");
const runtimeSrc = join(repoRoot, "src", "runtime");

const commandCodeBin = process.env.CMD_BIN || (process.platform === "win32" ? "cmd.cmd" : "cmd");

function installRuntimeAndMod() {
  mkdirSync(join(commandCodeDir, "mods"), { recursive: true });
  mkdirSync(runtimeDest, { recursive: true });

  for (const file of [
    "host-commandcode.mjs",
    "worker-end.mjs",
    "plugin.json",
    "LICENSE-APACHE",
    "SOURCE.md",
  ]) {
    const src = join(runtimeSrc, file);
    if (existsSync(src)) copyFileSync(src, join(runtimeDest, file));
  }

  rmSync(join(runtimeDest, "lib"), { recursive: true, force: true });
  cpSync(join(runtimeSrc, "lib"), join(runtimeDest, "lib"), { recursive: true });

  copyFileSync(join(repoRoot, "src", "mod", "openviking.ts"), modDest);

  console.log(`Installed mod      -> ${modDest}`);
  console.log(`Installed runtime  -> ${runtimeDest}`);
}

function stagePlugin() {
  const stageRoot = mkdtempSync(join(tmpdir(), "openviking-plugin-"));
  const stageDir = join(stageRoot, "plugin");
  cpSync(join(repoRoot, "plugin"), stageDir, { recursive: true });

  const userSkillDirs = [
    join(commandCodeDir, "skills"),
    join(home, ".agents", "skills"),
  ];
  const skillsDir = join(stageDir, "skills");
  for (const name of readdirSync(skillsDir)) {
    const skillDir = join(skillsDir, name);
    if (!statSync(skillDir).isDirectory()) continue;
    if (!existsSync(join(skillDir, "SKILL.md"))) continue;
    const providedAtUserLevel = userSkillDirs.some((dir) =>
      existsSync(join(dir, name, "SKILL.md")),
    );
    if (providedAtUserLevel) {
      rmSync(skillDir, { recursive: true, force: true });
      console.log(`Skipped plugin skill ${name} (already provided at user level)`);
    }
  }

  return { stageRoot, stageDir };
}

function installPlugin() {
  const { stageRoot, stageDir } = stagePlugin();
  try {
    const result = spawnSync(commandCodeBin, ["plugins", "add", stageDir], {
      stdio: "inherit",
    });
    if (result.error || result.status !== 0) {
      console.error(
        `\nCould not run \`${commandCodeBin} plugins add\`. Install it manually with:\n  cmd plugins add ${join(repoRoot, "plugin")}`,
      );
      process.exitCode = 1;
    }
  } finally {
    rmSync(stageRoot, { recursive: true, force: true });
  }
}

installRuntimeAndMod();
installPlugin();

console.log("\nRestart `cmd` or run /reload, then check `/plugins`, `/mcp`, and `cmd mods list`.");
