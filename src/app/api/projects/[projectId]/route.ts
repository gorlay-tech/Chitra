import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { PLATFORM_PRESETS, TTS_MODELS, VIDEO_MODELS } from "@/lib/types";

const patchSchema = z.object({
  title: z.string().min(1).optional(),
  idea: z.string().optional(),
  platform_preset: z.enum(PLATFORM_PRESETS).optional(),
  product_image_url: z.string().url().nullable().optional(),
  lora_id: z.string().uuid().nullable().optional(),
  video_model: z.enum(VIDEO_MODELS).optional(),
  tts_model: z.enum(TTS_MODELS).optional(),
  default_resolution: z.enum(["480p", "1080p"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  try {
    const { projectId } = await context.params;
    const { supabase, userId } = await requireUser();
    const { data: project, error } = await supabase
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .eq("user_id", userId)
      .single();
    if (error || !project) {
      return Response.json({ error: "Project not found" }, { status: 404 });
    }
    const { data: scenes, error: sceneError } = await supabase
      .from("scenes")
      .select("*")
      .eq("project_id", projectId)
      .order("scene_index", { ascending: true });
    if (sceneError) throw new Error(sceneError.message);
    const { data: loras } = await supabase
      .from("trained_loras")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    const { data: visualDna } = await supabase
      .from("visual_dna_assets")
      .select("*")
      .eq("project_id", projectId)
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    const { data: profile } = await supabase
      .from("profiles")
      .select("credit_balance")
      .eq("id", userId)
      .single();

    return Response.json({
      project,
      scenes: scenes ?? [],
      loras: loras ?? [],
      visualDna: visualDna ?? [],
      creditBalance: Number(profile?.credit_balance ?? 0),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  try {
    const { projectId } = await context.params;
    const { supabase, userId } = await requireUser();
    const body = patchSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("projects")
      .update(body)
      .eq("id", projectId)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to update project");
    return Response.json({ project: data });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
