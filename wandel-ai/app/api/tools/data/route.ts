import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { consumeToolQuota } from "@/lib/usage/tools";

function parseCsv(input: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoted && char === '"' && input[index + 1] === '"') {
      field += '"';
      index++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && char === ",") {
      row.push(field);
      field = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && input[index + 1] === "\n") index++;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("El CSV contiene comillas sin cerrar.");
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

export async function POST(request: NextRequest) {
  const { user } = await requireUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  try {
    const body = (await request.json()) as { csv?: unknown };
    if (typeof body.csv !== "string" || body.csv.length > 2_000_000) {
      return NextResponse.json({ error: "Sube un CSV de hasta 2 MB." }, { status: 400 });
    }
    const [headers, ...rows] = parseCsv(body.csv);
    if (!headers?.length || rows.length > 10000) {
      return NextResponse.json({ error: "El CSV debe tener columnas y un máximo de 10 000 filas." }, { status: 400 });
    }
    if (!(await consumeToolQuota(user.id, "data_analysis", 50))) {
      return NextResponse.json({ error: "Has alcanzado el límite diario de análisis de datos." }, { status: 429 });
    }
    const columns = headers.map((name, index) => {
      const cells = rows.map((row) => row[index] || "");
      const values = cells
        .filter((value) => value.trim() !== "")
        .map(Number)
        .filter((value) => Number.isFinite(value));
      if (values.length === 0) {
        return { name, type: "text", nonEmpty: cells.filter((cell) => cell.trim()).length };
      }
      const sum = values.reduce((total, value) => total + value, 0);
      return {
        name,
        type: "numeric",
        count: values.length,
        missing: rows.length - values.length,
        min: Math.min(...values),
        max: Math.max(...values),
        mean: sum / values.length,
        sum,
      };
    });
    return NextResponse.json({
      rowCount: rows.length,
      columnCount: headers.length,
      columns,
      preview: rows.slice(0, 10).map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] || ""]))),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron analizar los datos.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
