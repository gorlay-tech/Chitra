import { fal } from "@fal-ai/client";
import { configureFal } from "@/lib/ai-workers/fal";
import type { VisualDnaType } from "@/lib/types";

export async function generateDnaReferenceImage(input: {
  prompt: string;
  type: VisualDnaType;
}): Promise<string> {
  configureFal();
  const imageSize =
    input.type === "location" ? "landscape_16_9" : input.type === "product" ? "square_hd" : "portrait_16_9";
  const result = await fal.subscribe("fal-ai/flux/dev", {
    input: {
      prompt: input.prompt,
      image_size: imageSize,
      num_images: 1,
      output_format: "jpeg",
    },
  });
  const payload = result.data as { images?: Array<{ url?: string }> };
  const url = payload.images?.[0]?.url;
  if (!url) {
    throw new Error("fal.ai Flux did not return a reference image");
  }
  return url;
}
