import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({
  projectId: z.string().uuid(),
  sceneIds: z.array(z.string().uuid()).min(1),
});

export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const admin = createAdminClient();

    for (const [index, sceneId] of body.sceneIds.entries()) {
      const { error } = await admin
        .from("scenes")
        .update({ scene_index: index + 1000 })
        .eq("id", sceneId)
        .eq("project_id", body.projectId)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
    }

    for (const [index, sceneId] of body.sceneIds.entries()) {
      const { error } = await admin
        .from("scenes")
        .update({ scene_index: index })
        .eq("id", sceneId)
        .eq("project_id", body.projectId)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
    }

    const { data: scenes } = await admin
      .from("scenes")
      .select("*")
      .eq("project_id", body.projectId)
      .order("scene_index", { ascending: true });

    return Response.json({ scenes: scenes ?? [] });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
