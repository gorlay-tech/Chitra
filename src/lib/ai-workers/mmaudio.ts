import { requireEnv } from "@/lib/env";
import { submitFalJob } from "@/lib/ai-workers/fal";
import { getVideoProvider } from "@/lib/ai-workers/provider";
import { submitReplicateJob } from "@/lib/ai-workers/replicate";
import { submitRunPodJob } from "@/lib/ai-workers/runpod";

export async function submitMmaudio(input: {
  videoUrl: string;
  prompt: string;
}): Promise<{ provider: string; modelId: string; requestId: string }> {
  const provider = getVideoProvider();
  const payload = {
    video_url: input.videoUrl,
    prompt: input.prompt,
  };

  if (provider === "fal") {
    const modelId = "fal-ai/mmaudio-v2";
    const { requestId } = await submitFalJob({ modelId, input: payload });
    return { provider, modelId, requestId };
  }

  if (provider === "replicate") {
    const version = requireEnv(["REPLICATE_MMAUDIO_VERSION"]).REPLICATE_MMAUDIO_VERSION;
    const { requestId } = await submitReplicateJob({ version, input: payload });
    return { provider, modelId: version, requestId };
  }

  const endpointId = requireEnv(["RUNPOD_MMAUDIO_ENDPOINT_ID"]).RUNPOD_MMAUDIO_ENDPOINT_ID;
  const { requestId } = await submitRunPodJob({ endpointId, input: payload });
  return { provider, modelId: endpointId, requestId };
}

export function extractAudioUrl(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  for (const key of ["audio", "audio_url", "video"]) {
    const value = record[key];
    if (typeof value === "string") return value;
    if (value && typeof value === "object" && "url" in value) {
      const url = (value as { url?: unknown }).url;
      if (typeof url === "string") return url;
    }
  }
  return null;
}
