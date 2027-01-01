import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { stopGeneration } from "@/lib/ai/active";

export async function POST(request: NextRequest) {
  const { user } = await requireUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  const body = (await request.json()) as { requestId?: unknown };
  if (typeof body.requestId !== "string") {
    return NextResponse.json({ error: "requestId requerido." }, { status: 400 });
  }
  return NextResponse.json({ stopped: stopGeneration(body.requestId, user.id) });
}
