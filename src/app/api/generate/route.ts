import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { generateScene } from "@/lib/generation";
import { createAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({
  projectId: z.string().uuid(),
  sceneId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const admin = createAdminClient();

    if (body.sceneId) {
      const scene = await generateScene({ userId, sceneId: body.sceneId });
      return Response.json({ scenes: [scene] });
    }

    const { data: scenes, error } = await admin
      .from("scenes")
      .select("id")
      .eq("project_id", body.projectId)
      .eq("user_id", userId)
      .order("scene_index", { ascending: true });
    if (error) throw new Error(error.message);
    if (!scenes || scenes.length === 0) {
      throw new Error("Generate a storyboard before rendering scenes");
    }

    const generated = [];
    for (const scene of scenes) {
      generated.push(await generateScene({ userId, sceneId: scene.id }));
    }
    return Response.json({ scenes: generated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    const status =
      error instanceof Error && error.message === "Insufficient credits" ? 402 : 500;
    return jsonError(error, status);
  }
}
