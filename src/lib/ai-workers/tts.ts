import { optionalEnv, requireEnv } from "@/lib/env";
import type { TtsModel } from "@/lib/types";
import { submitFalJob } from "@/lib/ai-workers/fal";
import { getVideoProvider } from "@/lib/ai-workers/provider";
import { submitReplicateJob } from "@/lib/ai-workers/replicate";
import { submitRunPodJob } from "@/lib/ai-workers/runpod";

export function resolveTtsModel(requested?: string | null): TtsModel {
  const value = (requested ?? optionalEnv("TTS_PROVIDER") ?? "kokoro").toLowerCase();
  if (value === "f5-tts" || value === "f5") return "f5-tts";
  return "kokoro";
}

export async function submitVoiceover(input: {
  text: string;
  model: TtsModel;
  voice?: string;
}): Promise<{ provider: string; modelId: string; requestId: string }> {
  const provider = getVideoProvider();

  if (provider === "fal") {
    if (input.model === "f5-tts") {
      const refAudio =
        optionalEnv("F5_TTS_REF_AUDIO_URL") ??
        "https://storage.googleapis.com/falserverless/example_inputs/reference_audio.wav";
      const modelId = "fal-ai/f5-tts";
      const { requestId } = await submitFalJob({
        modelId,
        input: {
          gen_text: input.text,
          ref_audio_url: refAudio,
          model_type: "F5-TTS",
          remove_silence: true,
        },
      });
      return { provider, modelId, requestId };
    }

    const modelId = "fal-ai/kokoro/american-english";
    const { requestId } = await submitFalJob({
      modelId,
      input: {
        prompt: input.text,
        voice: input.voice ?? "af_heart",
        speed: 1,
      },
    });
    return { provider, modelId, requestId };
  }

  if (provider === "replicate") {
    const version =
      input.model === "f5-tts"
        ? requireEnv(["REPLICATE_F5_TTS_VERSION"]).REPLICATE_F5_TTS_VERSION
        : requireEnv(["REPLICATE_KOKORO_VERSION"]).REPLICATE_KOKORO_VERSION;
    const { requestId } = await submitReplicateJob({
      version,
      input: { text: input.text, prompt: input.text },
    });
    return { provider, modelId: version, requestId };
  }

  const endpointId = requireEnv(["RUNPOD_TTS_ENDPOINT_ID"]).RUNPOD_TTS_ENDPOINT_ID;
  const { requestId } = await submitRunPodJob({
    endpointId,
    input: { text: input.text, model: input.model },
  });
  return { provider, modelId: endpointId, requestId };
}
