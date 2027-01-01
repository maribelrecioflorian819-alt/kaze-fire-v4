import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMcpResponse } from "./protocol";

test("MCP JSON-RPC response parser accepts JSON and server-sent events", () => {
  assert.deepEqual(
    parseMcpResponse("application/json", '{"jsonrpc":"2.0","id":1,"result":{"tools":[]}}'),
    { jsonrpc: "2.0", id: 1, result: { tools: [] } },
  );
  assert.deepEqual(
    parseMcpResponse(
      "text/event-stream",
      'event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"ok":true}}\n\n',
    ),
    { jsonrpc: "2.0", id: 2, result: { ok: true } },
  );
});

test("MCP parser rejects malformed JSON-RPC and tolerates empty notification responses", () => {
  assert.equal(parseMcpResponse("application/json", ""), null);
  assert.throws(() => parseMcpResponse("application/json", '{"result":true}'), {
    name: "McpError",
  });
  assert.throws(() => parseMcpResponse("application/json", "{bad"), {
    name: "McpError",
  });
});
