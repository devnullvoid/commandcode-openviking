import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export default async function (cmd: any) {
  if (/^(0|false|no|off)$/i.test(String(process.env.OPENVIKING_COMMANDCODE_DISABLED || ""))) return;

  const base = join(homedir(), ".commandcode", "openviking");
  const [{ runStage }, { loadAgentHookConfig }, hostModule] = await Promise.all([
    import(pathToFileURL(join(base, "lib", "flow", "index.mjs")).href),
    import(pathToFileURL(join(base, "lib", "agent-hook-runtime.mjs")).href),
    import(pathToFileURL(join(base, "host-commandcode.mjs")).href),
  ]);
  const host = hostModule.default;

  const cwd = cmd.cwd || process.cwd();
  const cfgPromise = Promise.resolve().then(() => loadAgentHookConfig(host.id, cwd, host.config));
  const workerPath = join(base, "worker-end.mjs");

  let sessionId = "";
  let startPromise: Promise<string> | null = null;
  let startContext = "";
  let promptPromise: Promise<string> | null = null;
  let promptContext = "";
  let lastState: any = null;
  let subagentDepth = 0;
  let captureChain: Promise<unknown> = Promise.resolve();

  const logError = (label: string, error: unknown) => {
    if (process.env.OPENVIKING_DEBUG) {
      console.error(`[openviking] ${label}:`, error);
    }
  };

  const ensureStart = () => {
    if (!startPromise) startPromise = Promise.resolve("");
    return startPromise;
  };

  const isHumanTextMessage = (message: any) => {
    if (!message || message.role !== "user") return false;
    const source = String(message.meta?.source || "");
    if (source === "tool" || source === "model" || source === "mod" || source === "openviking") return false;
    const content = message.content;
    if (!Array.isArray(content)) return false;
    if (content.some((block: any) => block?.type === "tool_result")) return false;
    return content.some((block: any) => block?.type === "text" && typeof block.text === "string" && block.text.trim());
  };

  const messageText = (message: any) =>
    message.content
      .filter((block: any) => block?.type === "text" && typeof block.text === "string")
      .map((block: any) => block.text)
      .join("\n\n")
      .trim();

  const startPromptRecall = (text: string) => {
    if (subagentDepth > 0 || !text) return;
    promptContext = "";
    promptPromise = (async () => {
      try {
        await ensureStart();
        const cfg = await cfgPromise;
        const outcome = await runStage(
          host,
          "UserPromptSubmit",
          { session_id: sessionId, cwd, prompt: text },
          { cfg },
        );
        promptContext = outcome?.context || "";
        return promptContext;
      } catch (error) {
        logError("UserPromptSubmit", error);
        return "";
      }
    })();
  };

  const beginCapture = (state: any, event: string, extra: Record<string, unknown> = {}) => {
    const sid = sessionId;
    const messages = Array.isArray(state?.messages) ? state.messages : [];
    const work = captureChain.then(async () => {
      const cfg = await cfgPromise;
      return runStage(host, event, { session_id: sid, cwd, messages, ...extra }, { cfg });
    });
    captureChain = work.catch((error) => logError(event, error));
    return captureChain;
  };

  const spawnEndWorker = () => {
    if (!lastState || !sessionId) return;
    try {
      const dir = join(tmpdir(), "openviking-commandcode");
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const safe = String(sessionId).replace(/[^a-zA-Z0-9._-]/g, "_");
      const file = join(dir, `${safe}-${Date.now()}.json`);
      const payload = {
        session_id: sessionId,
        cwd,
        messages: Array.isArray(lastState.messages) ? lastState.messages : [],
      };
      writeFileSync(file, JSON.stringify(payload), { mode: 0o600 });
      const child = spawn(process.execPath, [workerPath, file], {
        detached: true,
        stdio: "ignore",
        cwd,
        env: process.env,
      });
      child.unref();
    } catch (error) {
      logError("SessionEnd-spawn", error);
    }
  };

  cmd.hooks({
    onSessionStart: ({ source, sessionId: id }: any) => {
      sessionId = String(id || sessionId || "");
      startContext = "";
      promptContext = "";
      promptPromise = null;
      startPromise = (async () => {
        try {
          const cfg = await cfgPromise;
          const outcome = await runStage(
            host,
            "SessionStart",
            { session_id: sessionId, cwd, source: source || "startup" },
            { cfg },
          );
          startContext = outcome?.context || "";
          return startContext;
        } catch (error) {
          logError("SessionStart", error);
          return "";
        }
      })();
    },

    transformMessage: ({ message }: any) => {
      if (isHumanTextMessage(message)) startPromptRecall(messageText(message));
      return message;
    },

    transformContext: async ({ messages }: any) => {
      if (subagentDepth > 0) return messages;
      const startBlock = (await ensureStart()) || startContext;
      const recallBlock = (promptPromise ? await promptPromise : "") || promptContext;
      const out = [];
      if (startBlock) {
        out.push({ role: "user", content: [{ type: "text", text: startBlock }], meta: { source: "openviking" } });
      }
      out.push(...messages);
      if (recallBlock) {
        out.push({ role: "user", content: [{ type: "text", text: recallBlock }], meta: { source: "openviking" } });
      }
      return out;
    },

    onRunEnd: async ({ state }: any) => {
      if (subagentDepth > 0) return;
      lastState = state;
      await beginCapture(state, "Stop");
      promptPromise = null;
      promptContext = "";
    },

    onSessionEnd: ({ reason }: any) => {
      if (reason === "reload" || subagentDepth > 0) return;
      spawnEndWorker();
    },

    beforeToolCall: async ({ toolName, input }: any) => {
      try {
        const outcome = await runStage(host, "PreToolUse", { session_id: sessionId, cwd, toolName, input });
        if (outcome?.deny) return { block: true, additionalContext: outcome.deny };
        if (outcome?.input) return { input: outcome.input };
        if (outcome?.notice) return { additionalContext: outcome.notice };
      } catch (error) {
        logError("PreToolUse", error);
      }
      return undefined;
    },
  });

  cmd.on("subagent_start", () => {
    subagentDepth += 1;
  });
  cmd.on("subagent_stop", () => {
    subagentDepth = Math.max(0, subagentDepth - 1);
  });
  cmd.on("compaction_start", () => {
    if (lastState && subagentDepth === 0) void beginCapture(lastState, "PreCompact");
  });
}
