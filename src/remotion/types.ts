import type { CaptionWord, PlatformPreset } from "@/lib/types";

export type CompositionScene = {
  id: string;
  videoUrl: string | null;
  voiceoverUrl: string | null;
  sfxUrl: string | null;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number | null;
  captions: CaptionWord[];
};

export type ChitraCompositionProps = {
  platform: PlatformPreset;
  scenes: CompositionScene[];
};
