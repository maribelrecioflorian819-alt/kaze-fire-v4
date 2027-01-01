import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(new URL(`/?authError=${encodeURIComponent(error.message)}`, request.url));
    }
  }
  const destination =
    request.nextUrl.searchParams.get("flow") === "recovery" ? "/?passwordReset=1" : "/";
  return NextResponse.redirect(new URL(destination, request.url));
}
