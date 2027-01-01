import { NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { McpError } from "@/lib/mcp/errors";
import { encryptSecret } from "@/lib/mcp/crypto";
import {
  connectMcpServer,
  credentialsFor,
  discoverAndStartOAuth,
  errorResponse,
  getOwnedServer,
} from "@/lib/mcp/server";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, context: Context) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const server = await getOwnedServer(supabase, id);
    const credentials = credentialsFor(server);
    // Fail before contacting the remote endpoint if encrypted state cannot be stored.
    encryptSecret({});
    await connectMcpServer(supabase, server, credentials);
    return Response.json(
      {
        connected: true,
        protocolVersion: credentials.protocolVersion,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof McpError && error.code === "MCP_OAUTH_REQUIRED") {
      try {
        const { supabase, user } = await requireUser();
        if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
        const { id } = await context.params;
        const server = await getOwnedServer(supabase, id);
        const result = await discoverAndStartOAuth(
          supabase,
          server,
          error.context?.wwwAuthenticate,
        );
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      } catch (discoveryError) {
        return errorResponse(discoveryError);
      }
    }
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const server = await getOwnedServer(supabase, id);
    const { error } = await supabase
      .from("mcp_servers")
      .update({
        credentials_encrypted: null,
        connected: false,
        protocol_version: null,
        oauth_pending_encrypted: null,
        oauth_state_hash: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", server.id);
    if (error) throw new McpError("No se pudo desconectar el servidor MCP.", "MCP_STORAGE_ERROR", 503);
    return Response.json({ connected: false }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
