import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { VISUAL_DNA_TYPES } from "@/lib/types";

const createSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().min(1).max(80),
  type: z.enum(VISUAL_DNA_TYPES),
  referenceImageUrl: z.string().url().optional().nullable(),
  visualPromptAnchors: z.string().max(2000).optional(),
  voiceId: z.string().min(1).max(64).optional().nullable(),
});

export async function GET(request: Request) {
  try {
    const { supabase, userId } = await requireUser();
    const projectId = new URL(request.url).searchParams.get("projectId");
    if (!projectId) {
      return Response.json({ error: "projectId is required" }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("visual_dna_assets")
      .select("*")
      .eq("project_id", projectId)
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return Response.json({ assets: data ?? [] });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, userId } = await requireUser();
    const body = createSchema.parse(await request.json());
    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select("id")
      .eq("id", body.projectId)
      .eq("user_id", userId)
      .single();
    if (projectError || !project) {
      throw new Error(projectError?.message ?? "Project not found");
    }

    const { data, error } = await supabase
      .from("visual_dna_assets")
      .insert({
        user_id: userId,
        project_id: body.projectId,
        name: body.name.trim(),
        type: body.type,
        reference_image_url: body.referenceImageUrl ?? null,
        visual_prompt_anchors: body.visualPromptAnchors?.trim() ?? "",
        voice_id: body.voiceId ?? null,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to save Visual DNA");
    return Response.json({ asset: data });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
