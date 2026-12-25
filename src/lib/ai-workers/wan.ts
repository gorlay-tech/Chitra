import { requireEnv } from "@/lib/env";
import { getPlatformSpec } from "@/lib/platforms";
import type { PlatformPreset, SceneResolution, VideoModel } from "@/lib/types";
import { submitFalJob } from "@/lib/ai-workers/fal";
import { getVideoProvider } from "@/lib/ai-workers/provider";
import { submitReplicateJob } from "@/lib/ai-workers/replicate";
import { submitRunPodJob } from "@/lib/ai-workers/runpod";

export type WanSubmitInput = {
  prompt: string;
  durationSec: number;
  platform: PlatformPreset;
  productImageUrl?: string | null;
  loraUrl?: string | null;
  resolution?: SceneResolution;
  model: Extract<VideoModel, "wan-2.2-14b" | "wan-2.2-5b">;
};

function framesForDuration(durationSec: number, fps: number): number {
  const frames = Math.round(durationSec * fps);
  return Math.min(161, Math.max(17, frames));
}

export function wanModelId(input: WanSubmitInput): string {
  const useLora = Boolean(input.loraUrl);
  const imageToVideo = Boolean(input.productImageUrl);
  if (input.model === "wan-2.2-5b") {
    return imageToVideo
      ? "fal-ai/wan/v2.2-5b/image-to-video"
      : "fal-ai/wan/v2.2-5b/text-to-video";
  }
  if (useLora && imageToVideo) return "fal-ai/wan/v2.2-a14b/image-to-video/lora";
  if (useLora) return "fal-ai/wan/v2.2-a14b/text-to-video/lora";
  if (imageToVideo) return "fal-ai/wan/v2.2-a14b/image-to-video";
  return "fal-ai/wan/v2.2-a14b/text-to-video";
}

export async function submitWanVideo(input: WanSubmitInput): Promise<{
  provider: string;
  modelId: string;
  requestId: string;
}> {
  const provider = getVideoProvider();
  const spec = getPlatformSpec(input.platform);
  const fps = input.model === "wan-2.2-5b" ? 24 : 16;
  const payload: Record<string, unknown> = {
    prompt: input.prompt,
    aspect_ratio: spec.wanAspect,
    resolution: input.resolution === "480p" ? "480p" : "720p",
    num_frames: framesForDuration(input.durationSec, fps),
    frames_per_second: fps,
  };

  if (input.productImageUrl) {
    payload.image_url = input.productImageUrl;
  }
  if (input.loraUrl) {
    payload.loras = [{ path: input.loraUrl, scale: 1, transformer: "low" }];
  }

  if (provider === "fal") {
    const modelId = wanModelId(input);
    const { requestId } = await submitFalJob({ modelId, input: payload });
    return { provider, modelId, requestId };
  }

  if (provider === "replicate") {
    const version = input.productImageUrl
      ? requireEnv(["REPLICATE_WAN_I2V_VERSION"]).REPLICATE_WAN_I2V_VERSION
      : requireEnv(["REPLICATE_WAN_T2V_VERSION"]).REPLICATE_WAN_T2V_VERSION;
    const { requestId } = await submitReplicateJob({ version, input: payload });
    return { provider, modelId: version, requestId };
  }

  const endpointId = requireEnv(["RUNPOD_WAN_ENDPOINT_ID"]).RUNPOD_WAN_ENDPOINT_ID;
  const { requestId } = await submitRunPodJob({
    endpointId,
    input: {
      ...payload,
      model: input.model,
      product_image_url: input.productImageUrl ?? null,
      lora_url: input.loraUrl ?? null,
    },
  });
  return { provider, modelId: endpointId, requestId };
}

export function extractWanVideoUrl(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const video = record.video;
  if (typeof video === "string") return video;
  if (video && typeof video === "object" && "url" in video) {
    const url = (video as { url?: unknown }).url;
    if (typeof url === "string") return url;
  }
  if (typeof record.video_url === "string") return record.video_url;
  return null;
}
