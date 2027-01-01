import { NextRequest, NextResponse } from "next/server";
import { getConfiguredModels } from "@/lib/ai/models";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

function isAdmin(userId: string) {
  const allowed = (process.env.WANDEL_ADMIN_USER_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return allowed.includes(userId);
}

export async function GET() {
  try {
    const { user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    if (!isAdmin(user.id)) return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    const admin = createAdminClient();
    const [{ data: authData, error: authError }, { data: profiles, error: profileError }] =
      await Promise.all([
        admin.auth.admin.listUsers({ page: 1, perPage: 100 }),
        admin.from("profiles").select("user_id, display_name, daily_token_limit, is_admin"),
      ]);
    if (authError) throw authError;
    if (profileError) throw profileError;
    const now = Date.now();
    const users = authData.users.map((userItem) => ({
      id: userItem.id,
      email: userItem.email,
      createdAt: userItem.created_at,
      lastSignInAt: userItem.last_sign_in_at,
      bannedUntil: userItem.banned_until,
      isSuspended: Boolean(userItem.banned_until && Date.parse(userItem.banned_until) > now),
      profile: profiles?.find((profile) => profile.user_id === userItem.id) || null,
    }));
    return NextResponse.json({
      users,
      models: getConfiguredModels(),
      stats: { registeredUsers: authData.users.length },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cargar el panel.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireUser();
    if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    if (!isAdmin(user.id)) return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    const body = (await request.json()) as {
      userId?: unknown;
      dailyTokenLimit?: unknown;
      suspended?: unknown;
    };
    if (typeof body.userId !== "string") {
      return NextResponse.json({ error: "Indica el usuario objetivo." }, { status: 400 });
    }
    const admin = createAdminClient();
    if (typeof body.dailyTokenLimit === "number") {
      if (!Number.isInteger(body.dailyTokenLimit) || body.dailyTokenLimit < 1000 || body.dailyTokenLimit > 10000000) {
        return NextResponse.json({ error: "El límite debe estar entre 1 000 y 10 000 000 tokens." }, { status: 400 });
      }
      const { error } = await admin
        .from("profiles")
        .update({ daily_token_limit: body.dailyTokenLimit })
        .eq("user_id", body.userId);
      if (error) throw error;
    }
    if (typeof body.suspended === "boolean") {
      const { error } = await admin.auth.admin.updateUserById(body.userId, {
        ban_duration: body.suspended ? "876000h" : "none",
      });
      if (error) throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo guardar el cambio administrativo.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
