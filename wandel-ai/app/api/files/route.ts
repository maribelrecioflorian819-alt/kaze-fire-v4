import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";

const allowedMimeTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "text/markdown",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Adjunta un archivo." }, { status: 400 });
    }
    if (file.size === 0 || file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: "El archivo debe pesar entre 1 byte y 8 MB." }, { status: 413 });
    }
    if (!allowedMimeTypes.has(file.type)) {
      return NextResponse.json({ error: "Tipo de archivo no permitido." }, { status: 415 });
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
    const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await supabase.storage
      .from("wandel-files")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const { data, error } = await supabase.storage
      .from("wandel-files")
      .createSignedUrl(path, 60 * 10);
    if (error) throw error;
    return NextResponse.json(
      { path, name: file.name, type: file.type, size: file.size, signedUrl: data.signedUrl },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo almacenar el archivo.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
