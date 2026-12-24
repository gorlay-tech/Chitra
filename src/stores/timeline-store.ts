import { create } from "zustand";
import type {
  PlatformPreset,
  Project,
  Scene,
  TrainedLora,
  TtsModel,
  VideoModel,
} from "@/lib/types";

type TimelineState = {
  project: Project | null;
  scenes: Scene[];
  loras: TrainedLora[];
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
  hydrate: (payload: {
    project: Project;
    scenes: Scene[];
    loras: TrainedLora[];
    creditBalance: number;
  }) => void;
  setIdea: (idea: string) => void;
  setPlatform: (platform: PlatformPreset) => void;
  setVideoModel: (model: VideoModel) => void;
  setTtsModel: (model: TtsModel) => void;
  setLoraId: (loraId: string | null) => void;
  setProductImageUrl: (url: string | null) => void;
  setScenes: (scenes: Scene[]) => void;
  upsertScene: (scene: Scene) => void;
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
  hydrate: ({ project, scenes, loras, creditBalance }) =>
    set({
      project,
      scenes: scenes.slice().sort((a, b) => a.scene_index - b.scene_index),
      loras,
      creditBalance,
      idea: project.idea,
      platform: project.platform_preset,
      videoModel: project.video_model,
      ttsModel: project.tts_model,
      loraId: project.lora_id,
      productImageUrl: project.product_image_url,
      selectedSceneId: scenes[0]?.id ?? null,
    }),
  setIdea: (idea) => set({ idea }),
  setPlatform: (platform) => set({ platform }),
  setVideoModel: (videoModel) => set({ videoModel }),
  setTtsModel: (ttsModel) => set({ ttsModel }),
  setLoraId: (loraId) => set({ loraId }),
  setProductImageUrl: (productImageUrl) => set({ productImageUrl }),
  setScenes: (scenes) =>
    set({
      scenes: scenes.slice().sort((a, b) => a.scene_index - b.scene_index),
    }),
  upsertScene: (scene) => {
    const next = get()
      .scenes.filter((item) => item.id !== scene.id)
      .concat(scene)
      .sort((a, b) => a.scene_index - b.scene_index);
    set({ scenes: next });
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
