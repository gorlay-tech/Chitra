import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { submitWhisper } from "@/lib/ai-workers/whisper";

const bodySchema = z.object({
  sceneId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const admin = createAdminClient();
    const { data: scene, error } = await admin
      .from("scenes")
      .select("*")
      .eq("id", body.sceneId)
      .eq("user_id", userId)
      .single();
    if (error || !scene) throw new Error(error?.message ?? "Scene not found");
    if (!scene.voiceover_url) {
      throw new Error("Scene has no voiceover to caption");
    }

    const submitted = await submitWhisper({ audioUrl: scene.voiceover_url });
    await admin.from("generation_jobs").insert({
      user_id: userId,
      project_id: scene.project_id,
      scene_id: scene.id,
      kind: "captions",
      provider: submitted.provider,
      model_id: submitted.modelId,
      provider_job_id: submitted.requestId,
      status: "queued",
    });
    await admin
      .from("scenes")
      .update({ caption_status: "queued" })
      .eq("id", scene.id);

    return Response.json({ status: "queued", requestId: submitted.requestId });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
