import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const { data: conversation, error: conversationError } = await supabase
      .from("conversations")
      .select("id, title, mode, model_id, created_at, updated_at")
      .eq("user_id", user.id)
      .eq("id", id)
      .maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) return NextResponse.json({ error: "Conversación no encontrada." }, { status: 404 });
    const { data: messages, error } = await supabase
      .from("messages")
      .select("id, role, content, attachments, created_at, model_id, token_count")
      .eq("user_id", user.id)
      .eq("conversation_id", id)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) throw error;
    const resolvedMessages = await Promise.all(
      (messages || []).map(async (message) => {
        if (!Array.isArray(message.attachments)) return message;
        const attachments = await Promise.all(
          message.attachments.map(async (attachment: unknown) => {
            if (
              typeof attachment !== "object" ||
              attachment === null ||
              !("storagePath" in attachment) ||
              typeof attachment.storagePath !== "string"
            ) {
              return attachment;
            }
            const { data: signed, error: signedError } = await supabase.storage
              .from("wandel-files")
              .createSignedUrl(attachment.storagePath, 60 * 10);
            if (signedError) throw signedError;
            return { ...attachment, url: signed.signedUrl };
          }),
        );
        return { ...message, attachments };
      }),
    );
    return NextResponse.json({ conversation, messages: resolvedMessages });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cargar la conversación.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const body = (await request.json()) as { title?: unknown; modelId?: unknown };
    const update: Record<string, string> = {};
    if (typeof body.title === "string") update.title = body.title.trim().slice(0, 120);
    if (typeof body.modelId === "string") update.model_id = body.modelId;
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "No hay cambios válidos." }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("conversations")
      .update(update)
      .eq("user_id", user.id)
      .eq("id", id)
      .select("id, title, mode, model_id, updated_at")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Conversación no encontrada." }, { status: 404 });
    return NextResponse.json({ conversation: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo actualizar la conversación.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const { id } = await context.params;
    const { error } = await supabase
      .from("conversations")
      .delete()
      .eq("user_id", user.id)
      .eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo eliminar la conversación.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
