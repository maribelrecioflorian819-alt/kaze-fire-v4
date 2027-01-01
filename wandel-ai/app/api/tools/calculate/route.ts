import { NextRequest, NextResponse } from "next/server";
import { calculate } from "@/lib/tools/calculator";
import { requireUser } from "@/lib/supabase/server";
import { consumeToolQuota } from "@/lib/usage/tools";

export async function POST(request: NextRequest) {
  const { user } = await requireUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  try {
    const body = (await request.json()) as { expression?: unknown };
    if (typeof body.expression !== "string") {
      return NextResponse.json({ error: "Indica una expresión matemática." }, { status: 400 });
    }
    const result = calculate(body.expression);
    if (!(await consumeToolQuota(user.id, "calculator", 1000))) {
      return NextResponse.json({ error: "Has alcanzado el límite diario de cálculos." }, { status: 429 });
    }
    return NextResponse.json({ expression: body.expression, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo evaluar la expresión.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
