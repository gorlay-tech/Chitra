import { getPlatformSpec } from "@/lib/platforms";
import type { PlatformPreset, SceneResolution } from "@/lib/types";
import { submitFalJob } from "@/lib/ai-workers/fal";

function seedanceDuration(durationSec: number): string {
  const rounded = Math.min(15, Math.max(4, Math.round(durationSec)));
  return String(rounded);
}

export async function submitSeedanceReferenceVideo(input: {
  prompt: string;
  durationSec: number;
  platform: PlatformPreset;
  resolution: SceneResolution;
  imageUrls: string[];
}): Promise<{ provider: string; modelId: string; requestId: string }> {
  const spec = getPlatformSpec(input.platform);
  const modelId = "bytedance/seedance-2.0/reference-to-video";
  const taggedPrompt = input.imageUrls
    .map((_, index) => `@Image${index + 1}`)
    .join(" ");
  const { requestId } = await submitFalJob({
    modelId,
    input: {
      prompt: `${taggedPrompt} ${input.prompt}`.trim(),
      image_urls: input.imageUrls.slice(0, 9),
      resolution: input.resolution === "1080p" ? "1080p" : "480p",
      duration: seedanceDuration(input.durationSec),
      aspect_ratio: spec.aspectRatio === "4:5" ? "3:4" : spec.wanAspect,
      generate_audio: false,
    },
  });
  return { provider: "fal", modelId, requestId };
}
