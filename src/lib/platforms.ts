import type { PlatformPreset, PlatformSpec } from "@/lib/types";

export const PLATFORM_SPECS: Record<PlatformPreset, PlatformSpec> = {
  tiktok_9_16: {
    id: "tiktok_9_16",
    label: "TikTok 9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    aspectRatio: "9:16",
    wanAspect: "9:16",
  },
  youtube_16_9: {
    id: "youtube_16_9",
    label: "YouTube 16:9",
    width: 1920,
    height: 1080,
    fps: 30,
    aspectRatio: "16:9",
    wanAspect: "16:9",
  },
  instagram_4_5: {
    id: "instagram_4_5",
    label: "Instagram 4:5",
    width: 1080,
    height: 1350,
    fps: 30,
    aspectRatio: "4:5",
    wanAspect: "1:1",
  },
  product_ad: {
    id: "product_ad",
    label: "Product Ad 9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    aspectRatio: "9:16",
    wanAspect: "9:16",
  },
};

export function getPlatformSpec(preset: PlatformPreset): PlatformSpec {
  return PLATFORM_SPECS[preset];
}
