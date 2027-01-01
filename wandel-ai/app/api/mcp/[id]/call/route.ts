import { NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { McpError } from "@/lib/mcp/errors";
import { callMcpTool, listMcpTools } from "@/lib/mcp/protocol";
import {
  credentialsFor,
  errorResponse,
  getOwnedServer,
  readJson,
  refreshAccessToken,
  saveCredentials,
} from "@/lib/mcp/server";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: Context) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const body = await readJson(request, 128 * 1024);
    if (
      typeof body.name !== "string" ||
      !body.name ||
      body.name.length > 256 ||
      /[\u0000-\u001f\u007f]/.test(body.name)
    ) {
      throw new McpError("Indica el nombre válido de la herramienta.", "MCP_INPUT_INVALID", 400);
    }
    if (
      body.arguments !== undefined &&
      (body.arguments === null || typeof body.arguments !== "object" || Array.isArray(body.arguments))
    ) {
      throw new McpError("arguments debe ser un objeto JSON.", "MCP_INPUT_INVALID", 400);
    }
    const server = await getOwnedServer(supabase, id);
    if (!server.connected) {
      throw new McpError("Conecta el servidor MCP antes de ejecutar herramientas.", "MCP_NOT_CONNECTED", 409);
    }
    const credentials = await refreshAccessToken(supabase, server, credentialsFor(server));
    const availableTools = await listMcpTools(server, credentials);
    if (!availableTools.some(
      (tool) => tool && typeof tool === "object" && (tool as { name?: unknown }).name === body.name,
    )) {
      throw new McpError("La herramienta seleccionada no existe en este servidor MCP.", "MCP_TOOL_NOT_FOUND", 404);
    }
    const result = await callMcpTool(
      server,
      credentials,
      body.name,
      (body.arguments ?? {}) as Record<string, unknown>,
    );
    await saveCredentials(supabase, server.id, credentials);
    return Response.json({ result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
