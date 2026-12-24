import { requireEnv } from "@/lib/env";
import { webhookUrl } from "@/lib/ai-workers/provider";

type RunPodJob = {
  id: string;
  status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | "CANCELLED" | "TIMED_OUT";
  output?: unknown;
  error?: string;
};

export async function submitRunPodJob(options: {
  endpointId: string;
  input: Record<string, unknown>;
  webhookPath?: string;
}): Promise<{ requestId: string }> {
  const { RUNPOD_API_KEY } = requireEnv(["RUNPOD_API_KEY"]);
  const response = await fetch(`https://api.runpod.ai/v2/${options.endpointId}/run`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RUNPOD_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: options.input,
      webhook: webhookUrl(options.webhookPath ?? "/api/webhooks/generation"),
    }),
  });

  if (!response.ok) {
    throw new Error(`RunPod request failed (${response.status}): ${await response.text()}`);
  }

  const job = (await response.json()) as RunPodJob;
  if (!job.id) {
    throw new Error("RunPod did not return a job id");
  }
  return { requestId: job.id };
}

export async function getRunPodJob(endpointId: string, jobId: string): Promise<RunPodJob> {
  const { RUNPOD_API_KEY } = requireEnv(["RUNPOD_API_KEY"]);
  const response = await fetch(
    `https://api.runpod.ai/v2/${endpointId}/status/${jobId}`,
    {
      headers: { Authorization: `Bearer ${RUNPOD_API_KEY}` },
    },
  );
  if (!response.ok) {
    throw new Error(`RunPod status failed (${response.status}): ${await response.text()}`);
  }
  return (await response.json()) as RunPodJob;
}

export function mapRunPodStatus(
  status: RunPodJob["status"],
): "queued" | "processing" | "completed" | "failed" {
  if (status === "IN_QUEUE") return "queued";
  if (status === "IN_PROGRESS") return "processing";
  if (status === "COMPLETED") return "completed";
  return "failed";
}
