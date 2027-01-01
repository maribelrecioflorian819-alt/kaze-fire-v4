import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type RouteContext = { params: Promise<{ action: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { action } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const supabase = await createClient();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;

    if (action === "signup") {
      if (!email || password.length < 12) {
        return NextResponse.json(
          { error: "Usa un correo válido y una contraseña de al menos 12 caracteres." },
          { status: 400 },
        );
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${appUrl}/auth/callback` },
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({
        user: data.user ? { id: data.user.id, email: data.user.email } : null,
        needsEmailConfirmation: !data.session,
      });
    }

    if (action === "login") {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return NextResponse.json({ error: error.message }, { status: 401 });
      return NextResponse.json({ user: { id: data.user.id, email: data.user.email } });
    }

    if (action === "logout" || action === "logout-all") {
      const { error } = await supabase.auth.signOut({
        scope: action === "logout-all" ? "global" : "local",
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    if (action === "reset-password") {
      if (!email) return NextResponse.json({ error: "Indica tu correo." }, { status: 400 });
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${appUrl}/auth/callback?flow=recovery`,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    if (action === "update-password") {
      if (password.length < 12) {
        return NextResponse.json(
          { error: "La contraseña debe tener al menos 12 caracteres." },
          { status: 400 },
        );
      }
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ user: { id: data.user.id, email: data.user.email } });
    }

    return NextResponse.json({ error: "Acción de autenticación desconocida." }, { status: 404 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo completar la solicitud.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const { action } = await context.params;
  if (action !== "me") {
    return NextResponse.json({ error: "Método no permitido." }, { status: 405 });
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return NextResponse.json({ user: null }, { status: 200 });
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("display_name, memory_enabled, memory, theme")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    return NextResponse.json({
      user: {
        id: data.user.id,
        email: data.user.email,
        displayName: profile?.display_name || data.user.email?.split("@")[0] || "Usuario",
        profile: profile
          ? {
              memoryEnabled: profile.memory_enabled,
              memory: profile.memory,
              theme: profile.theme,
              isAdmin: (process.env.WANDEL_ADMIN_USER_IDS || "")
                .split(",")
                .map((id) => id.trim())
                .includes(data.user.id),
            }
          : null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cargar el perfil.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
