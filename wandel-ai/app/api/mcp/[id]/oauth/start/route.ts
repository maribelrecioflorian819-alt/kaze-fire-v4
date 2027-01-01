import { NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import {
  beginOAuth,
  errorResponse,
  getOwnedServer,
  readJson,
} from "@/lib/mcp/server";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: Context) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const server = await getOwnedServer(supabase, id);
    const authorizationUrl = await beginOAuth(supabase, server, await readJson(request));
    return Response.json({ authorizationUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
