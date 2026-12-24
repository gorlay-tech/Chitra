import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAppUrl, hasSupabasePublicConfig } from "@/lib/env";

export async function POST() {
  if (hasSupabasePublicConfig()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(`${getAppUrl()}/`, { status: 303 });
}
