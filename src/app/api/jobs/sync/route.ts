import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncJob } from "@/lib/generation";
import type { GenerationJob } from "@/lib/types";

const bodySchema = z.object({
  projectId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const admin = createAdminClient();
    const { data: jobs, error } = await admin
      .from("generation_jobs")
      .select("*")
      .eq("user_id", userId)
      .eq("project_id", body.projectId)
      .in("status", ["queued", "processing"]);
    if (error) throw new Error(error.message);

    for (const job of (jobs ?? []) as GenerationJob[]) {
      await syncJob(job);
    }

    const { data: scenes } = await admin
      .from("scenes")
      .select("*")
      .eq("project_id", body.projectId)
      .order("scene_index", { ascending: true });
    const { data: project } = await admin
      .from("projects")
      .select("*")
      .eq("id", body.projectId)
      .single();
    const { data: profile } = await admin
      .from("profiles")
      .select("credit_balance")
      .eq("id", userId)
      .maybeSingle();

    return Response.json({
      project,
      scenes: scenes ?? [],
      creditBalance: Number(profile?.credit_balance ?? 0),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
