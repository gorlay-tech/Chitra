import { z } from "zod";
import { jsonError } from "@/lib/env";
import { generateDnaReferenceImage } from "@/lib/ai-workers";
import { downloadToBuffer } from "@/lib/storage";
import { requireUser } from "@/lib/supabase/server";
import { VISUAL_DNA_TYPES } from "@/lib/types";

const bodySchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().min(1).max(80),
  type: z.enum(VISUAL_DNA_TYPES),
  description: z.string().min(8).max(1000),
  voiceId: z.string().min(1).max(64).optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const { supabase, userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select("id")
      .eq("id", body.projectId)
      .eq("user_id", userId)
      .single();
    if (projectError || !project) {
      throw new Error(projectError?.message ?? "Project not found");
    }

    const sheetPrompt = [
      body.description.trim(),
      body.type === "character"
        ? "Clean character sheet, single subject, neutral studio background, consistent face and outfit, photoreal."
        : body.type === "location"
          ? "Clean location plate, empty set, cinematic lighting, no people, photoreal."
          : "Clean product hero shot, centered, neutral background, photoreal packaging details.",
    ].join(" ");

    const remoteUrl = await generateDnaReferenceImage({
      prompt: sheetPrompt,
      type: body.type,
    });
    const bytes = await downloadToBuffer(remoteUrl);
    const objectPath = `${userId}/dna-${Date.now()}.jpg`;
    const { error: uploadError } = await supabase.storage.from("uploads").upload(objectPath, bytes, {
      contentType: "image/jpeg",
      upsert: true,
    });
    if (uploadError) throw new Error(uploadError.message);
    const { data: signed, error: signedError } = await supabase.storage
      .from("uploads")
      .createSignedUrl(objectPath, 60 * 60 * 24 * 7);
    if (signedError || !signed?.signedUrl) {
      throw new Error(signedError?.message ?? "Failed to sign Visual DNA image");
    }

    const { data, error } = await supabase
      .from("visual_dna_assets")
      .insert({
        user_id: userId,
        project_id: body.projectId,
        name: body.name.trim(),
        type: body.type,
        reference_image_url: signed.signedUrl,
        visual_prompt_anchors: body.description.trim(),
        voice_id: body.voiceId ?? null,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to save generated Visual DNA");
    return Response.json({ asset: data });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
