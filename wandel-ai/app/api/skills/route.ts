import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";

const categories = new Set(["custom", "app", "photo", "video"]);

async function readBody(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? body as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const { data, error } = await supabase
      .from("user_skills")
      .select("id, name, description, instructions, category, created_at, updated_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ skills: data || [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron cargar las skills.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const body = await readBody(request);
    if (!body) return NextResponse.json({ error: "El cuerpo de la solicitud debe ser un objeto JSON." }, { status: 400 });
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const instructions = typeof body.instructions === "string" ? body.instructions.trim() : "";
    const category = typeof body.category === "string" ? body.category : "custom";
    if (!name || name.length > 60) {
      return NextResponse.json({ error: "El nombre debe tener entre 1 y 60 caracteres." }, { status: 400 });
    }
    if (description.length > 200) {
      return NextResponse.json({ error: "La descripción no puede superar 200 caracteres." }, { status: 400 });
    }
    if (!instructions || instructions.length > 6000) {
      return NextResponse.json({ error: "Las instrucciones deben tener entre 1 y 6000 caracteres." }, { status: 400 });
    }
    if (!categories.has(category)) {
      return NextResponse.json({ error: "La categoría seleccionada no es válida." }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("user_skills")
      .insert({ user_id: user.id, name, description, instructions, category })
      .select("id, name, description, instructions, category, created_at, updated_at")
      .single();
    if (error?.code === "23505") {
      return NextResponse.json({ error: "Ya tienes una skill con ese nombre." }, { status: 409 });
    }
    if (error) throw error;
    return NextResponse.json({ skill: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo guardar la skill.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
