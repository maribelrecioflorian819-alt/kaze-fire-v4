import { NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { McpError } from "@/lib/mcp/errors";
import { errorResponse, readJson } from "@/lib/mcp/server";
import { validateRemoteUrl } from "@/lib/mcp/security";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
    const { data, error } = await supabase
      .from("mcp_servers")
      .select("id, name, server_url, connected, protocol_version, created_at, updated_at")
      .order("created_at", { ascending: true });
    if (error) throw new McpError("No se pudieron cargar los servidores MCP.", "MCP_STORAGE_ERROR", 503);
    return Response.json(
      { servers: data ?? [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
    const body = await readJson(request);
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 80) {
      throw new McpError("El nombre debe tener entre 1 y 80 caracteres.", "MCP_INPUT_INVALID", 400);
    }
    if (typeof body.serverUrl !== "string") {
      throw new McpError("serverUrl es obligatorio.", "MCP_INPUT_INVALID", 400);
    }
    const safeUrl = await validateRemoteUrl(body.serverUrl);
    const { data, error } = await supabase
      .from("mcp_servers")
      .insert({ user_id: user.id, name: body.name.trim(), server_url: safeUrl.url.toString() })
      .select("id, name, server_url, connected, protocol_version, created_at, updated_at")
      .single();
    if (error || !data) throw new McpError("No se pudo guardar el servidor MCP.", "MCP_STORAGE_ERROR", 503);
    return Response.json({ server: data }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
