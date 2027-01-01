import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const { data, error } = await supabase
      .from("profiles")
      .select("display_name, memory_enabled, memory, theme")
      .eq("user_id", user.id)
      .single();
    if (error) throw error;
    return NextResponse.json({ profile: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cargar el perfil.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const body = (await request.json()) as Record<string, unknown>;
    const update: Record<string, string | boolean> = {};
    if (typeof body.displayName === "string") {
      const name = body.displayName.trim();
      if (!name || name.length > 60) {
        return NextResponse.json({ error: "El nombre debe tener entre 1 y 60 caracteres." }, { status: 400 });
      }
      update.display_name = name;
    }
    if (typeof body.memoryEnabled === "boolean") update.memory_enabled = body.memoryEnabled;
    if (typeof body.memory === "string") {
      if (body.memory.length > 4000) {
        return NextResponse.json({ error: "La memoria no puede superar 4000 caracteres." }, { status: 400 });
      }
      update.memory = body.memory;
    }
    if (body.theme === "dark" || body.theme === "light" || body.theme === "system") {
      update.theme = body.theme;
    }
    if (!Object.keys(update).length) {
      return NextResponse.json({ error: "No hay cambios válidos." }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("profiles")
      .update(update)
      .eq("user_id", user.id)
      .select("display_name, memory_enabled, memory, theme")
      .single();
    if (error) throw error;
    return NextResponse.json({ profile: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo guardar el perfil.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
