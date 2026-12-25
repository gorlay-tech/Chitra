import { requireEnv } from "@/lib/env";
import { getPlatformSpec } from "@/lib/platforms";
import type { PlatformPreset } from "@/lib/types";
import { submitFalJob } from "@/lib/ai-workers/fal";
import { getVideoProvider } from "@/lib/ai-workers/provider";
import { submitReplicateJob } from "@/lib/ai-workers/replicate";
import { submitRunPodJob } from "@/lib/ai-workers/runpod";

const LTX_CAMERA = new Set([
  "dolly_in",
  "dolly_out",
  "dolly_left",
  "dolly_right",
  "jib_up",
  "jib_down",
  "static",
  "focus_shift",
]);

function durationEnum(durationSec: number): "6" | "8" | "10" {
  if (durationSec <= 6) return "6";
  if (durationSec <= 8) return "8";
  return "10";
}

export async function submitLtxVideo(input: {
  prompt: string;
  durationSec: number;
  platform: PlatformPreset;
  cameraMotion: string;
  productImageUrl?: string | null;
  resolution?: "480p" | "1080p";
}): Promise<{ provider: string; modelId: string; requestId: string }> {
  const provider = getVideoProvider();
  const spec = getPlatformSpec(input.platform);
  const aspect = spec.wanAspect === "1:1" ? "9:16" : spec.wanAspect;
  const camera = LTX_CAMERA.has(input.cameraMotion) ? input.cameraMotion : "static";
  const payload: Record<string, unknown> = {
    prompt: `${input.prompt}. Camera motion: ${input.cameraMotion}.`,
    duration: durationEnum(input.durationSec),
    resolution: input.resolution === "480p" ? "720p" : "1080p",
    aspect_ratio: aspect,
    fps: 25,
    generate_audio: false,
    camera_motion: camera,
  };
  if (input.productImageUrl) {
    payload.image_url = input.productImageUrl;
  }

  if (provider === "fal") {
    const modelId = input.productImageUrl
      ? "lightricks/ltx-2.5/image-to-video/pro"
      : "lightricks/ltx-2.5/text-to-video/pro";
    const { requestId } = await submitFalJob({ modelId, input: payload });
    return { provider, modelId, requestId };
  }

  if (provider === "replicate") {
    const version = requireEnv(["REPLICATE_LTX_VERSION"]).REPLICATE_LTX_VERSION;
    const { requestId } = await submitReplicateJob({ version, input: payload });
    return { provider, modelId: version, requestId };
  }

  const endpointId = requireEnv(["RUNPOD_LTX_ENDPOINT_ID"]).RUNPOD_LTX_ENDPOINT_ID;
  const { requestId } = await submitRunPodJob({ endpointId, input: payload });
  return { provider, modelId: endpointId, requestId };
}
