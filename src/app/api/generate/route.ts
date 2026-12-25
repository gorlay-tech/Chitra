import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { generateScene, upgradeSceneToFinal } from "@/lib/generation";
import { createAdminClient } from "@/lib/supabase/admin";
import { SCENE_RESOLUTIONS } from "@/lib/types";

const bodySchema = z.object({
  projectId: z.string().uuid(),
  sceneId: z.string().uuid().optional(),
  resolution: z.enum(SCENE_RESOLUTIONS).optional(),
  upgrade: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const admin = createAdminClient();

    if (body.sceneId) {
      const scene = body.upgrade
        ? await upgradeSceneToFinal({ userId, sceneId: body.sceneId })
        : await generateScene({
            userId,
            sceneId: body.sceneId,
            resolution: body.resolution,
          });
      return Response.json({ scenes: [scene] });
    }

    const { data: scenes, error } = await admin
      .from("scenes")
      .select("*")
      .eq("project_id", body.projectId)
      .eq("user_id", userId)
      .order("scene_index", { ascending: true });
    if (error) throw new Error(error.message);
    if (!scenes || scenes.length === 0) {
      throw new Error("Generate a storyboard before rendering scenes");
    }

    const generated = [];
    for (const scene of scenes) {
      if (body.upgrade) {
        const hasDraft = Boolean(scene.draft_video_url || scene.video_url);
        const alreadyFinal =
          scene.resolution === "1080p" &&
          scene.video_url &&
          scene.video_url !== scene.draft_video_url;
        if (!hasDraft || alreadyFinal) continue;
        generated.push(await upgradeSceneToFinal({ userId, sceneId: scene.id }));
        continue;
      }
      generated.push(
        await generateScene({
          userId,
          sceneId: scene.id,
          resolution: body.resolution,
        }),
      );
    }
    if (body.upgrade && generated.length === 0) {
      throw new Error("No 480p drafts are ready to upgrade");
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
