import { createAdminClient } from "@/lib/supabase/server";

export async function consumeToolQuota(userId: string, tool: string, dailyLimit: number) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("consume_tool_quota", {
    p_user_id: userId,
    p_tool: tool,
    p_daily_limit: dailyLimit,
  });
  if (error) throw error;
  return data === true;
}
