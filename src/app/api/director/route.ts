import { z } from "zod";
import { generateStoryboard } from "@/lib/openrouter";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { PLATFORM_PRESETS } from "@/lib/types";
import { createAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({
  projectId: z.string().uuid().optional(),
  idea: z.string().min(8),
  platform: z.enum(PLATFORM_PRESETS),
  productImageUrl: z.string().url().optional().nullable(),
  loraTriggerWord: z.string().min(1).optional().nullable(),
  persist: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const { userId, supabase } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const storyboard = await generateStoryboard({
      idea: body.idea,
      platform: body.platform,
      productImageUrl: body.productImageUrl,
      loraTriggerWord: body.loraTriggerWord,
    });

    if (body.persist && body.projectId) {
      const { data: project, error } = await supabase
        .from("projects")
        .select("id, video_model")
        .eq("id", body.projectId)
        .eq("user_id", userId)
        .single();
      if (error || !project) {
        throw new Error(error?.message ?? "Project not found");
      }

      const admin = createAdminClient();
      await admin.from("scenes").delete().eq("project_id", body.projectId);
      const rows = storyboard.scenes.map((scene, index) => ({
        project_id: body.projectId,
        user_id: userId,
        scene_index: index,
        title: scene.title,
        prompt: scene.prompt,
        camera_motion: scene.camera_motion,
        duration_sec: scene.duration_sec,
        voiceover_script: scene.voiceover_script,
        sfx_cue: scene.sfx_cue,
        video_model: project.video_model,
        status: "queued",
      }));
      const { error: insertError } = await admin.from("scenes").insert(rows);
      if (insertError) {
        throw new Error(insertError.message);
      }
      await admin
        .from("projects")
        .update({
          title: storyboard.title,
          idea: body.idea,
          platform_preset: body.platform,
          product_image_url: body.productImageUrl ?? null,
        })
        .eq("id", body.projectId);
    }

    return Response.json({ storyboard });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
