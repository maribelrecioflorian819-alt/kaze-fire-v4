import assert from "node:assert/strict";
import { test } from "node:test";
import { isPublicAddress, validateRemoteUrl } from "./security";

test("public-address filter rejects reserved and private IPv4 and IPv6 ranges", () => {
  for (const address of [
    "0.1.2.3",
    "10.1.2.3",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.1.2",
    "172.20.0.1",
    "192.168.1.2",
    "198.51.100.2",
    "224.0.0.1",
    "::",
    "::1",
    "fc00::1",
    "fe80::1",
    "2001:db8::1",
    "2001::1",
    "::ffff:127.0.0.1",
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
});

test("URL validator rejects non-HTTPS and local targets before network access", async () => {
  for (const url of [
    "http://example.com/mcp",
    "https://localhost/mcp",
    "https://127.0.0.1/mcp",
    "https://[::1]/mcp",
    "https://user:pass@example.com/mcp",
    "https://server.local/mcp",
    "https://example.com/mcp?api_key=hidden",
    "https://example.com/mcp?key=hidden",
  ]) {
    await assert.rejects(validateRemoteUrl(url), { name: "McpError" }, url);
  }
});
