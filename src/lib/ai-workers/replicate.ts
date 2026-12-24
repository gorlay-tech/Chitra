import { requireEnv } from "@/lib/env";
import { webhookUrl } from "@/lib/ai-workers/provider";

type ReplicatePrediction = {
  id: string;
  status: "starting" | "processing" | "succeeded" | "failed" | "canceled";
  output?: unknown;
  error?: string | null;
};

export async function submitReplicateJob(options: {
  version: string;
  input: Record<string, unknown>;
  webhookPath?: string;
}): Promise<{ requestId: string }> {
  const { REPLICATE_API_TOKEN } = requireEnv(["REPLICATE_API_TOKEN"]);
  const response = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${REPLICATE_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      version: options.version,
      input: options.input,
      webhook: webhookUrl(options.webhookPath ?? "/api/webhooks/generation"),
      webhook_events_filter: ["completed"],
    }),
  });

  if (!response.ok) {
    throw new Error(`Replicate request failed (${response.status}): ${await response.text()}`);
  }

  const prediction = (await response.json()) as ReplicatePrediction;
  if (!prediction.id) {
    throw new Error("Replicate did not return a prediction id");
  }
  return { requestId: prediction.id };
}

export async function getReplicatePrediction(id: string): Promise<ReplicatePrediction> {
  const { REPLICATE_API_TOKEN } = requireEnv(["REPLICATE_API_TOKEN"]);
  const response = await fetch(`https://api.replicate.com/v1/predictions/${id}`, {
    headers: { Authorization: `Bearer ${REPLICATE_API_TOKEN}` },
  });
  if (!response.ok) {
    throw new Error(`Replicate status failed (${response.status}): ${await response.text()}`);
  }
  return (await response.json()) as ReplicatePrediction;
}

export function mapReplicateStatus(
  status: ReplicatePrediction["status"],
): "queued" | "processing" | "completed" | "failed" {
  if (status === "starting") return "queued";
  if (status === "processing") return "processing";
  if (status === "succeeded") return "completed";
  return "failed";
}

export function extractMediaUrl(output: unknown): string | null {
  if (typeof output === "string") return output;
  if (Array.isArray(output) && typeof output[0] === "string") return output[0];
  if (output && typeof output === "object") {
    const record = output as Record<string, unknown>;
    for (const key of ["video", "audio", "url", "audio_url"]) {
      const value = record[key];
      if (typeof value === "string") return value;
      if (value && typeof value === "object" && "url" in value) {
        const nested = (value as { url?: unknown }).url;
        if (typeof nested === "string") return nested;
      }
    }
  }
  return null;
}
