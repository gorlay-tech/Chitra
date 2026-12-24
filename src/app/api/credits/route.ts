import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { supabase, userId } = await requireUser();
    const { data, error } = await supabase
      .from("profiles")
      .select("credit_balance")
      .eq("id", userId)
      .single();
    if (error) throw new Error(error.message);
    return Response.json({ creditBalance: Number(data?.credit_balance ?? 0) });
  } catch (error) {
    return jsonError(error);
  }
}
