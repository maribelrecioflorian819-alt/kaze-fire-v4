import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { consumeToolQuota } from "@/lib/usage/tools";

export async function POST(request: NextRequest) {
  const { user } = await requireUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "La búsqueda web no está configurada. Añade TAVILY_API_KEY al servidor." },
      { status: 503 },
    );
  }
  try {
    const body = (await request.json()) as { query?: unknown };
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (!query || query.length > 500) {
      return NextResponse.json({ error: "La búsqueda debe tener entre 1 y 500 caracteres." }, { status: 400 });
    }
    if (!(await consumeToolQuota(user.id, "web_search", 100))) {
      return NextResponse.json({ error: "Has alcanzado el límite diario de búsquedas web." }, { status: 429 });
    }
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        max_results: 8,
        search_depth: "advanced",
        include_answer: true,
      }),
    });
    if (!response.ok) {
      return NextResponse.json({ error: `El proveedor de búsqueda respondió ${response.status}.` }, { status: 502 });
    }
    const result = (await response.json()) as {
      answer?: string;
      results?: Array<{ title?: string; url?: string; content?: string; score?: number }>;
    };
    return NextResponse.json({
      answer: result.answer || null,
      results: (result.results || []).map((item) => ({
        title: item.title || "Resultado",
        url: item.url || "",
        content: item.content || "",
        score: item.score,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo realizar la búsqueda web.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
