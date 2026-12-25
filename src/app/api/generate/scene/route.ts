import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { generateScene, upgradeSceneToFinal } from "@/lib/generation";
import { SCENE_RESOLUTIONS } from "@/lib/types";

const bodySchema = z.object({
  sceneId: z.string().uuid(),
  resolution: z.enum(SCENE_RESOLUTIONS).optional(),
  upgrade: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const scene = body.upgrade
      ? await upgradeSceneToFinal({ userId, sceneId: body.sceneId })
      : await generateScene({
          userId,
          sceneId: body.sceneId,
          resolution: body.resolution,
        });
    return Response.json({ scene });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    const status =
      error instanceof Error && error.message === "Insufficient credits" ? 402 : 500;
    return jsonError(error, status);
  }
}
