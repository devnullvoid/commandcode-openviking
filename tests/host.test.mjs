import assert from "node:assert/strict";
import test from "node:test";

import host, { decodeCommandCode } from "../src/runtime/host-commandcode.mjs";
import { runStage } from "../src/runtime/lib/flow/index.mjs";

const base = { session_id: "unit-test-session", cwd: "/workspace" };
const preTool = (toolName, input) => runStage(host, "PreToolUse", { ...base, toolName, input });

test("file tools aimed at viking:// URIs are denied with an MCP hint", async () => {
  const read = await preTool("read_file", { file_path: "viking://~/memories/profile.md" });
  assert.match(read.deny, /OpenViking MCP read/);

  const write = await preTool("write_file", {
    file_path: "viking://~/skills/demo/SKILL.md",
    content: "body",
  });
  assert.match(write.deny, /add_skill/);

  const local = await preTool("read_file", { file_path: "/workspace/note.txt" });
  assert.deepEqual(local, {});
});

test("shell commands carrying a viking:// URI get a notice, not a deny", async () => {
  const notice = await preTool("shell_command", {
    command: "cat viking://~/memories/profile.md",
  });
  assert.match(notice.notice, /URI guard/);
  assert.equal(notice.deny, undefined);

  const ovCommand = await preTool("shell_command", {
    command: "ov read viking://~/memories/profile.md",
  });
  assert.deepEqual(ovCommand, {});
});

test("OpenViking MCP tools are not treated as local file tools", async () => {
  const out = await preTool("mcp__openviking_openviking__read", {
    uri: "viking://~/memories/profile.md",
  });
  assert.deepEqual(out, {});
});

test("session_history gets the current OpenViking session filled in", async () => {
  const out = await preTool("mcp__openviking_openviking__session_history", { query: "hello" });
  assert.equal(out.input.session, "cmd-unit-test-session");
});

test("decode sends new messages and advances the cursor", () => {
  const messages = [
    { role: "user", content: [{ type: "text", text: "hello" }], meta: { messageId: "m1", createdAt: 1 } },
    {
      role: "assistant",
      content: [
        { type: "thinking", thinking: "hidden" },
        { type: "text", text: "hi" },
        { type: "tool_use", id: "t1", name: "read_file", input: { file_path: "/x" } },
      ],
      meta: { messageId: "m2" },
    },
    {
      role: "user",
      content: [{ type: "tool_result", tool_use_id: "t1", content: [{ type: "text", text: "file body" }] }],
      meta: { messageId: "m3" },
    },
    { role: "assistant", content: [{ type: "text", text: "done" }], meta: { messageId: "m4" } },
  ];

  const first = decodeCommandCode({ payload: { messages }, cursor: undefined });
  assert.equal(first.turns.length, 4);
  assert.deepEqual(first.turns.map((turn) => turn.turnId), ["m1", "m2", "m3", "m4"]);
  assert.equal(first.toolNames.t1, "read_file");
  assert.equal(first.turns[1].payload.content.some((block) => block.type === "thinking"), false);
  assert.equal(first.turns[2].payload.content[0].type, "tool_result");

  const cursor = first.cursorAfter(4);
  const second = decodeCommandCode({ payload: { messages }, cursor });
  assert.equal(second.turns.length, 0);

  const next = decodeCommandCode({
    payload: {
      messages: [...messages, { role: "user", content: [{ type: "text", text: "next" }], meta: { messageId: "m5" } }],
    },
    cursor,
  });
  assert.equal(next.turns.length, 1);
  assert.equal(next.turns[0].turnId, "m5");
});
