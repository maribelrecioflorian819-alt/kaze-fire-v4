import { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { errorResponse, finishOAuth } from "@/lib/mcp/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return Response.json({ error: "Inicia sesión para terminar la autorización MCP." }, { status: 401 });
    const state = request.nextUrl.searchParams.get("state");
    const code = request.nextUrl.searchParams.get("code");
    await finishOAuth(supabase, user.id, state, code);
    const redirectUri = process.env.WANDEL_MCP_OAUTH_REDIRECT_URI;
    if (!redirectUri) return Response.json({ connected: true });
    const destination = new URL("/", redirectUri);
    destination.searchParams.set("mcp", "connected");
    return NextResponse.redirect(destination, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
