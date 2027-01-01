import assert from "node:assert/strict";
import { test } from "node:test";
import {
  authorizationServerMetadataUrl,
  extractProtectedResourceMetadataUrl,
  protectedResourceMetadataUrl,
} from "./oauth-discovery";

test("protected resource metadata URL preserves the MCP path", () => {
  assert.equal(
    protectedResourceMetadataUrl("https://mcp.example.com/roblox/mcp"),
    "https://mcp.example.com/.well-known/oauth-protected-resource/roblox/mcp",
  );
  assert.equal(
    protectedResourceMetadataUrl("https://mcp.example.com/"),
    "https://mcp.example.com/.well-known/oauth-protected-resource",
  );
});

test("authorization server metadata URL preserves issuer path", () => {
  assert.equal(
    authorizationServerMetadataUrl("https://auth.example.com/tenant/"),
    "https://auth.example.com/.well-known/oauth-authorization-server/tenant",
  );
});

test("OAuth challenge resource_metadata parameter accepts quoted and bare URLs", () => {
  assert.equal(
    extractProtectedResourceMetadataUrl(
      'Bearer realm="MCP", resource_metadata="https://mcp.example.com/.well-known/oauth-protected-resource"',
    ),
    "https://mcp.example.com/.well-known/oauth-protected-resource",
  );
  assert.equal(
    extractProtectedResourceMetadataUrl("Bearer resource_metadata=https://mcp.example.com/oauth-meta"),
    "https://mcp.example.com/oauth-meta",
  );
  assert.equal(extractProtectedResourceMetadataUrl("Bearer realm=mcp"), null);
});
