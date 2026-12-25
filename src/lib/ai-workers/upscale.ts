import { submitFalJob } from "@/lib/ai-workers/fal";

export async function submitVideoUpscale(input: {
  videoUrl: string;
}): Promise<{ provider: string; modelId: string; requestId: string }> {
  const modelId = "fal-ai/bytedance-upscaler/upscale/video";
  const { requestId } = await submitFalJob({
    modelId,
    input: {
      video_url: input.videoUrl,
      target_resolution: "1080p",
      target_fps: 30,
      enhancement_preset: "aigc",
      enhancement_tier: "standard",
    },
  });
  return { provider: "fal", modelId, requestId };
}
