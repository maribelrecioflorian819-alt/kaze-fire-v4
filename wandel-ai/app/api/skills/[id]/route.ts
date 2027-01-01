import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";

type RouteContext = { params: Promise<{ id: string }> };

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

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const body = await readBody(request);
    if (!body) return NextResponse.json({ error: "El cuerpo de la solicitud debe ser un objeto JSON." }, { status: 400 });
    const update: Record<string, string> = {};
    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name || name.length > 60) {
        return NextResponse.json({ error: "El nombre debe tener entre 1 y 60 caracteres." }, { status: 400 });
      }
      update.name = name;
    }
    if (typeof body.description === "string") {
      const description = body.description.trim();
      if (description.length > 200) {
        return NextResponse.json({ error: "La descripción no puede superar 200 caracteres." }, { status: 400 });
      }
      update.description = description;
    }
    if (typeof body.instructions === "string") {
      const instructions = body.instructions.trim();
      if (!instructions || instructions.length > 6000) {
        return NextResponse.json({ error: "Las instrucciones deben tener entre 1 y 6000 caracteres." }, { status: 400 });
      }
      update.instructions = instructions;
    }
    if (typeof body.category === "string") {
      if (!["custom", "app", "photo", "video"].includes(body.category)) {
        return NextResponse.json({ error: "La categoría seleccionada no es válida." }, { status: 400 });
      }
      update.category = body.category;
    }
    if (!Object.keys(update).length) {
      return NextResponse.json({ error: "No hay cambios válidos." }, { status: 400 });
    }
    update.updated_at = new Date().toISOString();
    const { data, error } = await supabase
      .from("user_skills")
      .update(update)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id, name, description, instructions, category, created_at, updated_at")
      .maybeSingle();
    if (error?.code === "23505") {
      return NextResponse.json({ error: "Ya tienes una skill con ese nombre." }, { status: 409 });
    }
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Skill no encontrada." }, { status: 404 });
    return NextResponse.json({ skill: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo actualizar la skill.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const { data, error } = await supabase
      .from("user_skills")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Skill no encontrada." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo eliminar la skill.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
