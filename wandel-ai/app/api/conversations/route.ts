import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const mode = request.nextUrl.searchParams.get("mode");
    let query = supabase
      .from("conversations")
      .select("id, title, mode, model_id, created_at, updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(100);
    if (mode === "normal" || mode === "code") query = query.eq("mode", mode);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ conversations: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cargar el historial.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const body = (await request.json()) as { mode?: unknown; title?: unknown; modelId?: unknown };
    const mode = body.mode === "code" ? "code" : "normal";
    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : "Nueva conversación";
    const modelId = typeof body.modelId === "string" ? body.modelId : null;
    const { data, error } = await supabase
      .from("conversations")
      .insert({ user_id: user.id, mode, title, model_id: modelId })
      .select("id, title, mode, model_id, created_at, updated_at")
      .single();
    if (error) throw error;
    return NextResponse.json({ conversation: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo crear la conversación.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
