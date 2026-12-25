import { z } from "zod";
import { generateStoryboard } from "@/lib/openrouter";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { PLATFORM_PRESETS, type VisualDnaAsset } from "@/lib/types";
import { findDnaByTag } from "@/lib/visual-dna";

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
    let visualDna: VisualDnaAsset[] = [];
    if (body.projectId) {
      const { data: dnaRows, error: dnaError } = await supabase
        .from("visual_dna_assets")
        .select("*")
        .eq("project_id", body.projectId)
        .eq("user_id", userId);
      if (dnaError) throw new Error(dnaError.message);
      visualDna = (dnaRows ?? []) as VisualDnaAsset[];
    }

    const storyboard = await generateStoryboard({
      idea: body.idea,
      platform: body.platform,
      productImageUrl: body.productImageUrl,
      loraTriggerWord: body.loraTriggerWord,
      visualDna,
    });

    if (body.persist && body.projectId) {
      const { data: project, error } = await supabase
        .from("projects")
        .select("id, video_model, default_resolution")
        .eq("id", body.projectId)
        .eq("user_id", userId)
        .single();
      if (error || !project) {
        throw new Error(error?.message ?? "Project not found");
      }

      const { error: deleteError } = await supabase
        .from("scenes")
        .delete()
        .eq("project_id", body.projectId)
        .eq("user_id", userId);
      if (deleteError) {
        throw new Error(deleteError.message);
      }
      const rows = storyboard.scenes.map((scene, index) => {
        const characterIds = scene.character_tags
          .map((tag) => findDnaByTag(visualDna, tag)?.id)
          .filter((id): id is string => Boolean(id));
        const location = findDnaByTag(
          visualDna.filter((asset) => asset.type === "location"),
          scene.location_tag,
        );
        return {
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
          character_ids: characterIds,
          location_id: location?.id ?? null,
          resolution: project.default_resolution === "1080p" ? "1080p" : "480p",
          status: "queued",
        };
      });
      const { error: insertError } = await supabase.from("scenes").insert(rows);
      if (insertError) {
        throw new Error(insertError.message);
      }
      const { error: updateError } = await supabase
        .from("projects")
        .update({
          title: storyboard.title,
          idea: body.idea,
          platform_preset: body.platform,
          product_image_url: body.productImageUrl ?? null,
        })
        .eq("id", body.projectId)
        .eq("user_id", userId);
      if (updateError) {
        throw new Error(updateError.message);
      }
    }

    return Response.json({ storyboard });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const details = error.issues
        .map((issue) => `${issue.path.join(".") || "storyboard"}: ${issue.message}`)
        .join("; ");
      return Response.json({ error: details }, { status: 400 });
    }
    return jsonError(error);
  }
}
