import { z } from "zod";
import { jsonError } from "@/lib/env";
import { requireUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { packageBrandDataset, submitLoraTraining } from "@/lib/ai-workers/lora";
import { deductCredits } from "@/lib/credits";

const bodySchema = z.object({
  name: z.string().min(2),
  triggerWord: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[a-zA-Z0-9_]+$/),
  imageUrls: z.array(z.string().url()).min(10).max(20),
});

export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    await deductCredits(userId, 25, `Brand LoRA training: ${body.name}`);

    const admin = createAdminClient();
    const { data: lora, error } = await admin
      .from("trained_loras")
      .insert({
        user_id: userId,
        name: body.name,
        trigger_word: body.triggerWord,
        status: "queued",
      })
      .select("*")
      .single();
    if (error || !lora) {
      throw new Error(error?.message ?? "Failed to create LoRA record");
    }

    const datasetUrl = await packageBrandDataset({
      userId,
      loraId: lora.id,
      imageUrls: body.imageUrls,
      triggerWord: body.triggerWord,
    });

    const submitted = await submitLoraTraining({
      datasetUrl,
      triggerWord: body.triggerWord,
    });

    await admin
      .from("trained_loras")
      .update({
        dataset_zip_url: datasetUrl,
        provider_job_id: submitted.requestId,
        status: "queued",
      })
      .eq("id", lora.id);

    await admin.from("generation_jobs").insert({
      user_id: userId,
      lora_id: lora.id,
      kind: "lora",
      provider: submitted.provider,
      model_id: submitted.modelId,
      provider_job_id: submitted.requestId,
      status: "queued",
    });

    return Response.json({ loraId: lora.id, status: "queued" });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return jsonError(error);
  }
}
