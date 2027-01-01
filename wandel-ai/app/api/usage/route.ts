import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const [{ data: events, error: usageError }, { data: profile, error: profileError }] =
      await Promise.all([
        supabase
          .from("usage_events")
          .select("input_tokens, output_tokens")
          .eq("user_id", user.id)
          .gte("created_at", start.toISOString()),
        supabase.from("profiles").select("daily_token_limit").eq("user_id", user.id).single(),
      ]);
    if (usageError) throw usageError;
    if (profileError) throw profileError;
    const inputTokens = (events || []).reduce((sum, event) => sum + event.input_tokens, 0);
    const outputTokens = (events || []).reduce((sum, event) => sum + event.output_tokens, 0);
    return NextResponse.json({
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      dailyLimit: profile.daily_token_limit,
      resetAt: new Date(start.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cargar el uso de tokens.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
