import { NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { McpError } from "@/lib/mcp/errors";
import { errorResponse, readJson } from "@/lib/mcp/server";
import { validateRemoteUrl } from "@/lib/mcp/security";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const body = await readJson(request);
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name || name.length > 80) {
        throw new McpError("El nombre debe tener entre 1 y 80 caracteres.", "MCP_INPUT_INVALID", 400);
      }
      update.name = name;
    } else if (body.name !== undefined) {
      throw new McpError("name debe ser una cadena.", "MCP_INPUT_INVALID", 400);
    }
    if (typeof body.serverUrl === "string") {
      const safeUrl = await validateRemoteUrl(body.serverUrl);
      update.server_url = safeUrl.url.toString();
      update.connected = false;
      update.protocol_version = null;
      update.credentials_encrypted = null;
      update.oauth_pending_encrypted = null;
      update.oauth_state_hash = null;
    } else if (body.serverUrl !== undefined) {
      throw new McpError("serverUrl debe ser una cadena.", "MCP_INPUT_INVALID", 400);
    }
    if (Object.keys(update).length === 1) {
      throw new McpError("Indica name o serverUrl para actualizar.", "MCP_INPUT_INVALID", 400);
    }
    const { data, error } = await supabase
      .from("mcp_servers")
      .update(update)
      .eq("id", id)
      .select("id, name, server_url, connected, protocol_version, created_at, updated_at")
      .maybeSingle();
    if (error) throw new McpError("No se pudo actualizar el servidor MCP.", "MCP_STORAGE_ERROR", 503);
    if (!data) throw new McpError("Servidor MCP no encontrado.", "MCP_SERVER_NOT_FOUND", 404);
    return Response.json({ server: data });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const { data, error } = await supabase
      .from("mcp_servers")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) throw new McpError("No se pudo eliminar el servidor MCP.", "MCP_STORAGE_ERROR", 503);
    if (!data) throw new McpError("Servidor MCP no encontrado.", "MCP_SERVER_NOT_FOUND", 404);
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
