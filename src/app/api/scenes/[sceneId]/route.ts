import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";

const patchSchema = z.object({
  scene_index: z.number().int().min(0).optional(),
  trim_start_sec: z.number().min(0).optional(),
  trim_end_sec: z.number().min(0).nullable().optional(),
  prompt: z.string().min(1).optional(),
  duration_sec: z.number().min(1).max(12).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ sceneId: string }> },
) {
  try {
    const { sceneId } = await context.params;
    const { supabase, userId } = await requireUser();
    const body = patchSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("scenes")
      .update(body)
      .eq("id", sceneId)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to update scene");
    return Response.json({ scene: data });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
