import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { PLATFORM_PRESETS } from "@/lib/types";

const createSchema = z.object({
  title: z.string().min(1).default("Untitled project"),
  idea: z.string().optional(),
  platform: z.enum(PLATFORM_PRESETS).optional(),
});

export async function GET() {
  try {
    const { supabase, userId } = await requireUser();
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return Response.json({ projects: data ?? [] });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, userId } = await requireUser();
    const body = createSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("projects")
      .insert({
        user_id: userId,
        title: body.title,
        idea: body.idea ?? "",
        platform_preset: body.platform ?? "tiktok_9_16",
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to create project");
    return Response.json({ project: data });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
