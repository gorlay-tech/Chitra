import { requireEnv } from "@/lib/env";
import type { CaptionWord } from "@/lib/types";
import { submitFalJob } from "@/lib/ai-workers/fal";
import { getVideoProvider } from "@/lib/ai-workers/provider";
import { submitReplicateJob } from "@/lib/ai-workers/replicate";
import { submitRunPodJob } from "@/lib/ai-workers/runpod";

export async function submitWhisper(input: {
  audioUrl: string;
}): Promise<{ provider: string; modelId: string; requestId: string }> {
  const provider = getVideoProvider();
  const payload = {
    audio_url: input.audioUrl,
    task: "transcribe",
    chunk_level: "word",
  };

  if (provider === "fal") {
    const modelId = "fal-ai/whisper";
    const { requestId } = await submitFalJob({ modelId, input: payload });
    return { provider, modelId, requestId };
  }

  if (provider === "replicate") {
    const version = requireEnv(["REPLICATE_WHISPER_VERSION"]).REPLICATE_WHISPER_VERSION;
    const { requestId } = await submitReplicateJob({ version, input: payload });
    return { provider, modelId: version, requestId };
  }

  const endpointId = requireEnv(["RUNPOD_WHISPER_ENDPOINT_ID"]).RUNPOD_WHISPER_ENDPOINT_ID;
  const { requestId } = await submitRunPodJob({ endpointId, input: payload });
  return { provider, modelId: endpointId, requestId };
}

export function extractCaptionWords(payload: unknown): CaptionWord[] {
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  const chunks = Array.isArray(record.chunks) ? record.chunks : [];
  const words: CaptionWord[] = [];

  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== "object") continue;
    const item = chunk as { text?: unknown; timestamp?: unknown };
    const text = typeof item.text === "string" ? item.text.trim() : "";
    if (!text) continue;
    const timestamp = Array.isArray(item.timestamp) ? item.timestamp : [];
    const start = Number(timestamp[0] ?? 0);
    const end = Number(timestamp[1] ?? start);
    words.push({
      word: text,
      start: Number.isFinite(start) ? start : 0,
      end: Number.isFinite(end) ? end : start,
    });
  }

  if (words.length === 0 && typeof record.text === "string" && record.text.trim()) {
    const tokens = record.text.trim().split(/\s+/);
    tokens.forEach((word, index) => {
      words.push({ word, start: index * 0.35, end: index * 0.35 + 0.32 });
    });
  }

  return words;
}
