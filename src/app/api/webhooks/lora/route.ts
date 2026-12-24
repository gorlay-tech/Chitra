import { extractLoraUrl } from "@/lib/ai-workers/lora";
import { downloadToBuffer, uploadBuffer } from "@/lib/storage";
import { jsonError, optionalEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

function verifySecret(request: Request) {
  const expected = optionalEnv("FAL_WEBHOOK_SECRET");
  if (!expected) return;
  const provided =
    request.headers.get("x-fal-webhook-secret") ??
    new URL(request.url).searchParams.get("secret");
  if (provided !== expected) {
    throw new Error("Forbidden");
  }
}

export async function POST(request: Request) {
  try {
    verifySecret(request);
    const payload = (await request.json()) as Record<string, unknown>;
    const providerJobId = String(payload.request_id ?? payload.id ?? "");
    if (!providerJobId) {
      return Response.json({ error: "Missing provider job id" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: job, error } = await admin
      .from("generation_jobs")
      .select("*")
      .eq("provider_job_id", providerJobId)
      .eq("kind", "lora")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!job?.lora_id) {
      return Response.json({ error: "Unknown LoRA job" }, { status: 404 });
    }

    const status = String(payload.status ?? "").toUpperCase();
    if (status && !["OK", "COMPLETED", "SUCCEEDED"].includes(status)) {
      await admin
        .from("trained_loras")
        .update({
          status: status === "IN_PROGRESS" ? "processing" : "failed",
          error_message:
            typeof payload.error === "string" ? payload.error : "LoRA training failed",
        })
        .eq("id", job.lora_id);
      await admin
        .from("generation_jobs")
        .update({
          status: status === "IN_PROGRESS" ? "processing" : "failed",
        })
        .eq("id", job.id);
      return Response.json({ ok: true });
    }

    const remoteUrl = extractLoraUrl(payload.payload ?? payload.output ?? payload);
    if (!remoteUrl) {
      throw new Error("LoRA webhook completed without a safetensors URL");
    }

    const file = await downloadToBuffer(remoteUrl);
    const stored = await uploadBuffer({
      bucket: "loras",
      path: `${job.user_id}/${job.lora_id}/adapter.safetensors`,
      body: file,
      contentType: "application/octet-stream",
    });

    await admin
      .from("trained_loras")
      .update({
        status: "completed",
        safetensors_url: stored,
        error_message: null,
      })
      .eq("id", job.lora_id);
    await admin
      .from("generation_jobs")
      .update({ status: "completed", result_url: stored })
      .eq("id", job.id);

    return Response.json({ ok: true, safetensorsUrl: stored });
  } catch (error) {
    return jsonError(error);
  }
}
