import { completeGenerationJob } from "@/lib/generation";
import { jsonError, optionalEnv } from "@/lib/env";
import type { JobStatus } from "@/lib/types";

function verifySecret(request: Request) {
  const expected = optionalEnv("FAL_WEBHOOK_SECRET");
  if (!expected) {
    return;
  }
  const provided =
    request.headers.get("x-fal-webhook-secret") ??
    new URL(request.url).searchParams.get("secret");
  if (provided !== expected) {
    throw new Error("Forbidden");
  }
}

function mapIncomingStatus(payload: Record<string, unknown>): JobStatus {
  const status = String(payload.status ?? payload.request_status ?? "").toUpperCase();
  if (["OK", "COMPLETED", "SUCCEEDED", "SUCCESS"].includes(status)) return "completed";
  if (["ERROR", "FAILED", "FAILURE"].includes(status)) return "failed";
  if (["IN_PROGRESS", "PROCESSING"].includes(status)) return "processing";
  return "queued";
}

export async function POST(request: Request) {
  try {
    verifySecret(request);
    const payload = (await request.json()) as Record<string, unknown>;
    const providerJobId = String(
      payload.request_id ?? payload.id ?? payload.job_id ?? "",
    );
    if (!providerJobId) {
      return Response.json({ error: "Missing provider job id" }, { status: 400 });
    }

    const provider =
      typeof payload.provider === "string"
        ? payload.provider
        : payload.request_id
          ? "fal"
          : payload.version
            ? "replicate"
            : "runpod";

    const status = mapIncomingStatus(payload);
    const resultPayload =
      payload.payload ?? payload.output ?? payload.result ?? payload;

    await completeGenerationJob({
      provider,
      providerJobId,
      status,
      payload: resultPayload,
      errorMessage:
        typeof payload.error === "string"
          ? payload.error
          : status === "failed"
            ? "Worker reported failure"
            : null,
    });

    return Response.json({ ok: true, status });
  } catch (error) {
    return jsonError(error, error instanceof Error && error.message === "Forbidden" ? 403 : 500);
  }
}
