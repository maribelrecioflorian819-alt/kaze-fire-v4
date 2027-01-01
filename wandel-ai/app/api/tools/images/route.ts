import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, requireUser } from "@/lib/supabase/server";
import { consumeToolQuota } from "@/lib/usage/tools";

export async function POST(request: NextRequest) {
  const { supabase, user } = await requireUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "La generación de imágenes requiere configurar OPENAI_API_KEY en el servidor." },
      { status: 503 },
    );
  }
  try {
    const body = (await request.json()) as {
      prompt?: unknown;
      size?: unknown;
      conversationId?: unknown;
      mode?: unknown;
      skillId?: unknown;
    };
    const userPrompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!userPrompt || userPrompt.length > 4000) {
      return NextResponse.json({ error: "Describe la imagen (máximo 4000 caracteres)." }, { status: 400 });
    }
    let prompt = userPrompt;
    if (typeof body.skillId === "string" && body.skillId) {
      const { data: skill, error: skillError } = await supabase
        .from("user_skills")
        .select("name, instructions")
        .eq("id", body.skillId)
        .eq("user_id", user.id)
        .eq("category", "photo")
        .maybeSingle();
      if (skillError) throw skillError;
      if (!skill) {
        return NextResponse.json({ error: "La skill de imagen no existe o no pertenece a tu cuenta." }, { status: 404 });
      }
      prompt = `${userPrompt}\n\nInstrucciones de la skill "${skill.name}":\n${skill.instructions}`.slice(0, 10000);
    }
    const conversationId =
      typeof body.conversationId === "string" ? body.conversationId : "";
    const mode = body.mode === "code" ? "code" : "normal";
    if (conversationId) {
      const { data, error } = await supabase
        .from("conversations")
        .select("id, mode")
        .eq("id", conversationId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: "Conversación no encontrada." }, { status: 404 });
      if (data.mode !== mode) return NextResponse.json({ error: "El modo no coincide con la conversación." }, { status: 409 });
    }
    if (!(await consumeToolQuota(user.id, "image_generation", 5))) {
      return NextResponse.json({ error: "Has alcanzado el límite de cinco imágenes diarias." }, { status: 429 });
    }
    const size =
      body.size === "1024x1536" || body.size === "1536x1024" ? body.size : "1024x1024";
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-image-1",
        prompt,
        size,
        n: 1,
      }),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 800);
      return NextResponse.json(
        { error: `El generador de imágenes respondió ${response.status}: ${detail}` },
        { status: 502 },
      );
    }
    const result = (await response.json()) as {
      data?: Array<{ url?: string; b64_json?: string; revised_prompt?: string }>;
    };
    const image = result.data?.[0];
    if (!image?.b64_json) {
      return NextResponse.json({ error: "El proveedor no devolvió una imagen." }, { status: 502 });
    }
    let conversation = conversationId;
    if (!conversation) {
      const { data, error } = await supabase
        .from("conversations")
        .insert({
          user_id: user.id,
          mode,
          title: userPrompt.replace(/\s+/g, " ").slice(0, 80),
          model_id: "openai:gpt-image-1",
        })
        .select("id")
        .single();
      if (error) throw error;
      conversation = data.id;
    }

    const bytes = Uint8Array.from(Buffer.from(image.b64_json, "base64"));
    const path = `${user.id}/${crypto.randomUUID()}-generated.png`;
    const { error: uploadError } = await supabase.storage
      .from("wandel-files")
      .upload(path, bytes, { contentType: "image/png", upsert: false });
    if (uploadError) throw uploadError;
    const { data: signed, error: signedError } = await supabase.storage
      .from("wandel-files")
      .createSignedUrl(path, 60 * 10);
    if (signedError) throw signedError;

    const { error: userMessageError } = await supabase.from("messages").insert({
      user_id: user.id,
      conversation_id: conversation,
      role: "user",
      content: userPrompt,
      attachments: [],
      model_id: "openai:gpt-image-1",
      token_count: Math.ceil(userPrompt.length / 4),
    });
    if (userMessageError) throw userMessageError;
    const admin = createAdminClient();
    const { error: assistantMessageError } = await admin.from("messages").insert({
      user_id: user.id,
      conversation_id: conversation,
      role: "assistant",
      content: "Imagen generada.",
      attachments: [{ name: "wandel-ai-image.png", type: "image/png", size: bytes.length, storagePath: path }],
      model_id: "openai:gpt-image-1",
      token_count: 0,
    });
    if (assistantMessageError) throw assistantMessageError;
    await supabase
      .from("conversations")
      .update({ model_id: "openai:gpt-image-1", updated_at: new Date().toISOString() })
      .eq("id", conversation)
      .eq("user_id", user.id);
    return NextResponse.json({
      conversationId: conversation,
      image: { url: signed.signedUrl, name: "wandel-ai-image.png", type: "image/png", size: bytes.length },
      revisedPrompt: image.revised_prompt,
      model: "gpt-image-1",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo generar la imagen.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
