import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { VISUAL_DNA_TYPES } from "@/lib/types";

const patchSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  type: z.enum(VISUAL_DNA_TYPES).optional(),
  referenceImageUrl: z.string().url().nullable().optional(),
  visualPromptAnchors: z.string().max(2000).optional(),
  voiceId: z.string().min(1).max(64).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ assetId: string }> },
) {
  try {
    const { assetId } = await context.params;
    const { supabase, userId } = await requireUser();
    const body = patchSchema.parse(await request.json());
    const patch: Record<string, unknown> = {};
    if (body.name !== undefined) patch.name = body.name.trim();
    if (body.type !== undefined) patch.type = body.type;
    if (body.referenceImageUrl !== undefined) patch.reference_image_url = body.referenceImageUrl;
    if (body.visualPromptAnchors !== undefined) {
      patch.visual_prompt_anchors = body.visualPromptAnchors.trim();
    }
    if (body.voiceId !== undefined) patch.voice_id = body.voiceId;

    const { data, error } = await supabase
      .from("visual_dna_assets")
      .update(patch)
      .eq("id", assetId)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to update Visual DNA");
    return Response.json({ asset: data });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ assetId: string }> },
) {
  try {
    const { assetId } = await context.params;
    const { supabase, userId } = await requireUser();
    const { error } = await supabase
      .from("visual_dna_assets")
      .delete()
      .eq("id", assetId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
