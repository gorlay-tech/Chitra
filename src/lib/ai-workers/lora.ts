import JSZip from "jszip";
import { requireEnv } from "@/lib/env";
import { downloadToBuffer, uploadBuffer } from "@/lib/storage";
import { submitFalJob } from "@/lib/ai-workers/fal";
import { getVideoProvider } from "@/lib/ai-workers/provider";
import { submitReplicateJob } from "@/lib/ai-workers/replicate";
import { submitRunPodJob } from "@/lib/ai-workers/runpod";

export async function packageBrandDataset(options: {
  userId: string;
  loraId: string;
  imageUrls: string[];
  triggerWord: string;
}): Promise<string> {
  if (options.imageUrls.length < 10 || options.imageUrls.length > 20) {
    throw new Error("Brand LoRA training requires 10 to 20 images");
  }

  const zip = new JSZip();
  for (const [index, url] of options.imageUrls.entries()) {
    const buffer = await downloadToBuffer(url);
    const filename = `brand_${String(index + 1).padStart(2, "0")}.jpg`;
    zip.file(filename, buffer);
    zip.file(
      `brand_${String(index + 1).padStart(2, "0")}.txt`,
      `${options.triggerWord} brand product photo, studio lighting, sharp detail`,
    );
  }

  const archive = await zip.generateAsync({ type: "nodebuffer" });
  return uploadBuffer({
    bucket: "loras",
    path: `${options.userId}/${options.loraId}/dataset.zip`,
    body: archive,
    contentType: "application/zip",
  });
}

export async function submitLoraTraining(input: {
  datasetUrl: string;
  triggerWord: string;
}): Promise<{ provider: string; modelId: string; requestId: string }> {
  const provider = getVideoProvider();
  const payload = {
    training_data_url: input.datasetUrl,
    trigger_phrase: input.triggerWord,
    number_of_steps: 400,
    learning_rate: 0.0002,
    auto_scale_input: true,
  };

  if (provider === "fal") {
    const modelId = "fal-ai/wan-22-trainer/t2v-a14b";
    const { requestId } = await submitFalJob({
      modelId,
      input: payload,
      webhookPath: "/api/webhooks/lora",
    });
    return { provider, modelId, requestId };
  }

  if (provider === "replicate") {
    const version = requireEnv([
      "REPLICATE_WAN_LORA_TRAINER_VERSION",
    ]).REPLICATE_WAN_LORA_TRAINER_VERSION;
    const { requestId } = await submitReplicateJob({
      version,
      input: payload,
      webhookPath: "/api/webhooks/lora",
    });
    return { provider, modelId: version, requestId };
  }

  const endpointId = requireEnv(["RUNPOD_LORA_ENDPOINT_ID"]).RUNPOD_LORA_ENDPOINT_ID;
  const { requestId } = await submitRunPodJob({
    endpointId,
    input: {
      ...payload,
      trainer: "musubi-tuner",
      architecture: "wan2.2",
    },
    webhookPath: "/api/webhooks/lora",
  });
  return { provider, modelId: endpointId, requestId };
}

export function extractLoraUrl(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const file = record.lora_file ?? record.diffusers_lora_file ?? record.safetensors;
  if (typeof file === "string") return file;
  if (file && typeof file === "object" && "url" in file) {
    const url = (file as { url?: unknown }).url;
    if (typeof url === "string") return url;
  }
  if (typeof record.safetensors_url === "string") return record.safetensors_url;
  return null;
}
