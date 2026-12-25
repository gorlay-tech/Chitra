import { create } from "zustand";
import type {
  PlatformPreset,
  Project,
  Scene,
  SceneResolution,
  TrainedLora,
  TtsModel,
  VideoModel,
  VisualDnaAsset,
} from "@/lib/types";

function normalizeScene(scene: Scene): Scene {
  return {
    ...scene,
    duration_sec: Number(scene.duration_sec) || 5,
    trim_start_sec: Number(scene.trim_start_sec ?? 0),
    trim_end_sec: scene.trim_end_sec == null ? null : Number(scene.trim_end_sec),
    caption_words: Array.isArray(scene.caption_words) ? scene.caption_words : [],
    character_ids: Array.isArray(scene.character_ids) ? scene.character_ids : [],
    location_id: scene.location_id ?? null,
    resolution: scene.resolution === "1080p" ? "1080p" : "480p",
    draft_video_url: scene.draft_video_url ?? null,
  };
}

type TimelineState = {
  project: Project | null;
  scenes: Scene[];
  loras: TrainedLora[];
  visualDna: VisualDnaAsset[];
  selectedSceneId: string | null;
  playheadSec: number;
  isPlaying: boolean;
  creditBalance: number;
  idea: string;
  platform: PlatformPreset;
  videoModel: VideoModel;
  ttsModel: TtsModel;
  loraId: string | null;
  productImageUrl: string | null;
  resolution: SceneResolution;
  hydrate: (payload: {
    project: Project;
    scenes: Scene[];
    loras: TrainedLora[];
    visualDna: VisualDnaAsset[];
    creditBalance: number;
  }) => void;
  setIdea: (idea: string) => void;
  setPlatform: (platform: PlatformPreset) => void;
  setVideoModel: (model: VideoModel) => void;
  setTtsModel: (model: TtsModel) => void;
  setLoraId: (loraId: string | null) => void;
  setProductImageUrl: (url: string | null) => void;
  setResolution: (resolution: SceneResolution) => void;
  setScenes: (scenes: Scene[]) => void;
  setVisualDna: (assets: VisualDnaAsset[]) => void;
  upsertScene: (scene: Scene) => void;
  upsertVisualDna: (asset: VisualDnaAsset) => void;
  removeVisualDna: (assetId: string) => void;
  selectScene: (sceneId: string | null) => void;
  setPlayhead: (seconds: number) => void;
  setPlaying: (playing: boolean) => void;
  setCreditBalance: (balance: number) => void;
  reorderScenes: (fromIndex: number, toIndex: number) => void;
  trimScene: (sceneId: string, trimStart: number, trimEnd: number) => void;
};

export const useTimelineStore = create<TimelineState>((set, get) => ({
  project: null,
  scenes: [],
  loras: [],
  visualDna: [],
  selectedSceneId: null,
  playheadSec: 0,
  isPlaying: false,
  creditBalance: 0,
  idea: "",
  platform: "tiktok_9_16",
  videoModel: "wan-2.2-14b",
  ttsModel: "kokoro",
  loraId: null,
  productImageUrl: null,
  resolution: "480p",
  hydrate: ({ project, scenes, loras, visualDna, creditBalance }) =>
    set({
      project,
      scenes: scenes.map(normalizeScene).sort((a, b) => a.scene_index - b.scene_index),
      loras,
      visualDna,
      creditBalance,
      idea: project.idea,
      platform: project.platform_preset,
      videoModel: project.video_model,
      ttsModel: project.tts_model,
      loraId: project.lora_id,
      productImageUrl: project.product_image_url,
      resolution: project.default_resolution === "1080p" ? "1080p" : "480p",
      selectedSceneId: scenes[0]?.id ?? null,
    }),
  setIdea: (idea) => set({ idea }),
  setPlatform: (platform) => set({ platform }),
  setVideoModel: (videoModel) => set({ videoModel }),
  setTtsModel: (ttsModel) => set({ ttsModel }),
  setLoraId: (loraId) => set({ loraId }),
  setProductImageUrl: (productImageUrl) => set({ productImageUrl }),
  setResolution: (resolution) => set({ resolution }),
  setScenes: (scenes) =>
    set({
      scenes: scenes.map(normalizeScene).sort((a, b) => a.scene_index - b.scene_index),
    }),
  setVisualDna: (visualDna) => set({ visualDna }),
  upsertScene: (scene) => {
    const next = get()
      .scenes.filter((item) => item.id !== scene.id)
      .concat(normalizeScene(scene))
      .sort((a, b) => a.scene_index - b.scene_index);
    set({ scenes: next });
  },
  upsertVisualDna: (asset) => {
    const next = get()
      .visualDna.filter((item) => item.id !== asset.id)
      .concat(asset);
    set({ visualDna: next });
  },
  removeVisualDna: (assetId) => {
    set({ visualDna: get().visualDna.filter((item) => item.id !== assetId) });
  },
  selectScene: (selectedSceneId) => set({ selectedSceneId }),
  setPlayhead: (playheadSec) => set({ playheadSec }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setCreditBalance: (creditBalance) => set({ creditBalance }),
  reorderScenes: (fromIndex, toIndex) => {
    const scenes = get().scenes.slice();
    const [moved] = scenes.splice(fromIndex, 1);
    if (!moved) return;
    scenes.splice(toIndex, 0, moved);
    set({
      scenes: scenes.map((scene, index) => ({ ...scene, scene_index: index })),
    });
  },
  trimScene: (sceneId, trimStart, trimEnd) => {
    set({
      scenes: get().scenes.map((scene) =>
        scene.id === sceneId
          ? { ...scene, trim_start_sec: trimStart, trim_end_sec: trimEnd }
          : scene,
      ),
    });
  },
}));
