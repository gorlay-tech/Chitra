import { fal } from "@fal-ai/client";
import { getFalKey } from "@/lib/env";
import { webhookUrl } from "@/lib/ai-workers/provider";

let configured = false;

export function configureFal(): void {
  if (configured) {
    return;
  }
  fal.config({ credentials: getFalKey() });
  configured = true;
}

export async function submitFalJob(options: {
  modelId: string;
  input: Record<string, unknown>;
  webhookPath?: string;
}): Promise<{ requestId: string }> {
  configureFal();
  const submitted = await fal.queue.submit(options.modelId, {
    input: options.input,
    webhookUrl: webhookUrl(options.webhookPath ?? "/api/webhooks/generation"),
  });
  if (!submitted.request_id) {
    throw new Error(`fal.ai did not return a request id for ${options.modelId}`);
  }
  return { requestId: submitted.request_id };
}

export async function getFalJobStatus(modelId: string, requestId: string) {
  configureFal();
  return fal.queue.status(modelId, { requestId, logs: true });
}

export async function getFalJobResult<T>(modelId: string, requestId: string): Promise<T> {
  configureFal();
  const result = await fal.queue.result(modelId, { requestId });
  return result.data as T;
}

export function mapFalStatus(status: string): "queued" | "processing" | "completed" | "failed" {
  if (status === "IN_QUEUE") return "queued";
  if (status === "IN_PROGRESS") return "processing";
  if (status === "COMPLETED") return "completed";
  return "failed";
}
