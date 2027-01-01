import { NextResponse } from "next/server";
import { getConfiguredModels } from "@/lib/ai/models";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ models: getConfiguredModels() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron cargar los modelos.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
