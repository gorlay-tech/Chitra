import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";

const bodySchema = z.object({
  projectId: z.string().uuid(),
  sceneIds: z.array(z.string().uuid()).min(1),
});

export async function POST(request: Request) {
  try {
    const { supabase, userId } = await requireUser();
    const body = bodySchema.parse(await request.json());

    for (const [index, sceneId] of body.sceneIds.entries()) {
      const { error } = await supabase
        .from("scenes")
        .update({ scene_index: index + 1000 })
        .eq("id", sceneId)
        .eq("project_id", body.projectId)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
    }

    for (const [index, sceneId] of body.sceneIds.entries()) {
      const { error } = await supabase
        .from("scenes")
        .update({ scene_index: index })
        .eq("id", sceneId)
        .eq("project_id", body.projectId)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
    }

    const { data: scenes, error: scenesError } = await supabase
      .from("scenes")
      .select("*")
      .eq("project_id", body.projectId)
      .eq("user_id", userId)
      .order("scene_index", { ascending: true });
    if (scenesError) throw new Error(scenesError.message);

    return Response.json({ scenes: scenes ?? [] });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
