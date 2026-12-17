/**
 * OpenViking host adapter for Command Code (in-process mod integration).
 *
 * Command Code events are passed to lib/flow's runStage by ~/.commandcode/mods/openviking.ts.
 * The host describes only how Commands Code's messages and tool payloads map to the shared flow.
 */

import { stableHash } from "./lib/agent-hook-runtime.mjs";
import { normalizeCaptureRole } from "./lib/capture-utils.mjs";
import { resumeTurns } from "./lib/flow/turns.mjs";

const CAPTURE_BLOCK_TYPES = new Set(["text", "tool_use", "tool_result"]);

function contentBlocks(message) {
  const content = message?.content;
  if (typeof content === "string") return content ? [{ type: "text", text: content }] : [];
  if (!Array.isArray(content)) return [];
  const blocks = [];
  for (const block of content) {
    if (!block || typeof block !== "object" || !CAPTURE_BLOCK_TYPES.has(block.type)) continue;
    if (block.type === "tool_result") {
      blocks.push({
        type: "tool_result",
        tool_use_id: block.tool_use_id,
        content: block.content,
        ...(block.is_error ? { is_error: true } : {}),
      });
    } else {
      blocks.push(block);
    }
  }
  return blocks;
}

function turnOf(message, index) {
  if (!message || typeof message !== "object") return null;
  const role = normalizeCaptureRole(message.role);
  const blocks = contentBlocks(message);
  if (!role || blocks.length === 0) return null;
  const meta = message.meta && typeof message.meta === "object" ? message.meta : {};
  const messageId = typeof meta.messageId === "string" && meta.messageId.trim() ? meta.messageId.trim() : "";
  const content = blocks.filter((block) => block.type === "text").map((block) => block.text).join("\n\n");
  const createdAtMs = Number(meta.createdAt);
  const createdAt = Number.isFinite(createdAtMs) && createdAtMs > 0
    ? new Date(createdAtMs).toISOString()
    : undefined;
  const turn = {
    role,
    content,
    turnId: messageId || `message-${index}-${stableHash(role, JSON.stringify(blocks)).slice(0, 24)}`,
    payload: { role, content: blocks },
  };
  if (createdAt) turn.createdAt = createdAt;
  return turn;
}

export function decodeCommandCode({ payload = {}, cursor } = {}) {
  const messages = Array.isArray(payload?.messages) ? payload.messages : [];
  const all = messages.map(turnOf).filter(Boolean);
  const resumed = resumeTurns(all, cursor);
  return {
    turns: resumed.turns,
    toolNames: resumed.toolNames,
    cursorAfter: resumed.cursorAfter,
  };
}

const NATIVE_TOOLS = new Map([
  ["read_file", "read"],
  ["read_directory", "glob"],
  ["write_file", "write"],
  ["edit_file", "edit"],
  ["shell_command", "shell"],
  ["glob", "glob"],
  ["grep", "grep"],
]);

const isSessionHistoryTool = (name) => /openviking/i.test(name) && /(?:^|__)session_history$/i.test(name);

export function commandCodeTool(payload = {}) {
  const name = String(payload.toolName || payload.tool_name || payload.name || "");
  const input = payload.input && typeof payload.input === "object" ? payload.input : {};
  if (!name) return null;
  if (isSessionHistoryTool(name)) return { history: input };
  const mapped = NATIVE_TOOLS.get(name);
  if (!mapped) return null;
  if (name === "read_file") {
    return {
      name: mapped,
      input: {
        ...input,
        path: input.file_path ?? input.absolute_path ?? input.path,
      },
    };
  }
  return { name: mapped, input };
}

export default {
  id: "commandcode",
  sessionPrefix: "cmd-",
  config: { logFile: "commandcode-hooks.log" },
  events: {
    SessionStart: "start",
    UserPromptSubmit: "prompt",
    Stop: "turnEnd",
    PreCompact: "compactSoon",
    SessionEnd: "end",
    PreToolUse: "toolCall",
  },
  budgets: {
    SessionStart: 25_000,
    UserPromptSubmit: 20_000,
    Stop: 25_000,
    PreCompact: 25_000,
    SessionEnd: 25_000,
  },
  facts: {
    transcript: false,
    historySession: "default",
    historyTool: "the OpenViking MCP tool session_history",
    resumeDropsStart: true,
  },
  read(event, payload = {}) {
    const sessionId = String(payload.session_id ?? payload.sessionId ?? "").trim();
    const read = {};
    if (sessionId) read.sessionId = sessionId;
    if (typeof payload.cwd === "string" && payload.cwd.trim()) read.cwd = payload.cwd;
    if (event === "UserPromptSubmit") {
      read.prompt = typeof payload.prompt === "string" ? payload.prompt.trim() : "";
    }
    if (event === "SessionStart") {
      read.resumed = payload.source === "resume" ? "resume" : "";
    }
    return read;
  },
  decode: decodeCommandCode,
  tool: commandCodeTool,
  emit() {
    return null;
  },
};
