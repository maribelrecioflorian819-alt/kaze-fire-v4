import { NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { McpError } from "@/lib/mcp/errors";
import { listMcpTools } from "@/lib/mcp/protocol";
import {
  credentialsFor,
  errorResponse,
  getOwnedServer,
  refreshAccessToken,
  saveCredentials,
} from "@/lib/mcp/server";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const server = await getOwnedServer(supabase, id);
    if (!server.connected) {
      throw new McpError("Conecta el servidor MCP antes de consultar herramientas.", "MCP_NOT_CONNECTED", 409);
    }
    const credentials = await refreshAccessToken(supabase, server, credentialsFor(server));
    const tools = await listMcpTools(server, credentials);
    await saveCredentials(supabase, server.id, credentials);
    return Response.json({ tools }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
