import { readFile, rm } from "node:fs/promises";

import { createAgentLogger, loadAgentHookConfig } from "./lib/agent-hook-runtime.mjs";
import { runStage } from "./lib/flow/index.mjs";
import host from "./host-commandcode.mjs";

const file = process.argv[2];

try {
  const payload = JSON.parse(await readFile(file, "utf8"));
  const cfg = loadAgentHookConfig(host.id, payload.cwd || process.cwd(), host.config);
  try {
    await runStage(host, "SessionEnd", payload, { cfg });
  } catch (error) {
    createAgentLogger(host.id, "SessionEnd", cfg).logError("worker", error);
  }
} catch (error) {
  if (process.env.OPENVIKING_DEBUG) {
    console.error("[openviking] session-end worker failed:", error);
  }
} finally {
  if (file) await rm(file, { force: true }).catch(() => {});
  process.exit(0);
}
