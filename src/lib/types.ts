export const PLATFORM_PRESETS = [
  "tiktok_9_16",
  "youtube_16_9",
  "instagram_4_5",
  "product_ad",
] as const;

export type PlatformPreset = (typeof PLATFORM_PRESETS)[number];

export const JOB_STATUSES = ["queued", "processing", "completed", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const VIDEO_MODELS = [
  "wan-2.2-14b",
  "wan-2.2-5b",
  "ltx-2.5",
] as const;
export type VideoModel = (typeof VIDEO_MODELS)[number];

export const TTS_MODELS = ["kokoro", "f5-tts"] as const;
export type TtsModel = (typeof TTS_MODELS)[number];

export const SCENE_RESOLUTIONS = ["480p", "1080p"] as const;
export type SceneResolution = (typeof SCENE_RESOLUTIONS)[number];

export const VISUAL_DNA_TYPES = ["character", "location", "product"] as const;
export type VisualDnaType = (typeof VISUAL_DNA_TYPES)[number];

export const KOKORO_VOICES = [
  "af_heart",
  "af_bella",
  "af_sarah",
  "am_adam",
  "am_michael",
  "bf_emma",
  "bm_george",
] as const;
export type KokoroVoice = (typeof KOKORO_VOICES)[number];

export type CaptionWord = {
  word: string;
  start: number;
  end: number;
};

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  credit_balance: number;
  stripe_customer_id: string | null;
};

export type Project = {
  id: string;
  user_id: string;
  title: string;
  idea: string;
  platform_preset: PlatformPreset;
  product_image_url: string | null;
  lora_id: string | null;
  video_model: VideoModel;
  tts_model: TtsModel;
  default_resolution: SceneResolution;
  status: JobStatus;
  export_url: string | null;
  export_status: JobStatus | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};

export type Scene = {
  id: string;
  project_id: string;
  user_id: string;
  scene_index: number;
  title: string;
  prompt: string;
  camera_motion: string;
  duration_sec: number;
  trim_start_sec: number;
  trim_end_sec: number | null;
  voiceover_script: string;
  sfx_cue: string;
  video_url: string | null;
  draft_video_url: string | null;
  audio_url: string | null;
  voiceover_url: string | null;
  caption_words: CaptionWord[];
  video_model: VideoModel;
  character_ids: string[];
  location_id: string | null;
  resolution: SceneResolution;
  status: JobStatus;
  video_status: JobStatus;
  sfx_status: JobStatus;
  voiceover_status: JobStatus;
  caption_status: JobStatus;
  error_message: string | null;
};

export type TrainedLora = {
  id: string;
  user_id: string;
  name: string;
  trigger_word: string;
  safetensors_url: string | null;
  dataset_zip_url: string | null;
  status: JobStatus;
  provider_job_id: string | null;
  error_message: string | null;
};

export type GenerationKind =
  | "video"
  | "sfx"
  | "voiceover"
  | "captions"
  | "lora"
  | "render";

export type GenerationJob = {
  id: string;
  user_id: string;
  project_id: string | null;
  scene_id: string | null;
  lora_id: string | null;
  kind: GenerationKind;
  provider: string;
  model_id: string;
  provider_job_id: string;
  status: JobStatus;
  result_url: string | null;
  error_message: string | null;
  payload: Record<string, unknown>;
};

export type VisualDnaAsset = {
  id: string;
  user_id: string;
  project_id: string;
  name: string;
  type: VisualDnaType;
  reference_image_url: string | null;
  visual_prompt_anchors: string;
  voice_id: string | null;
  created_at: string;
  updated_at: string;
};

export type StoryboardScene = {
  title: string;
  prompt: string;
  camera_motion: string;
  duration_sec: number;
  voiceover_script: string;
  sfx_cue: string;
  character_tags: string[];
  location_tag: string | null;
};

export type Storyboard = {
  title: string;
  hook: string;
  scenes: StoryboardScene[];
};

export type PlatformSpec = {
  id: PlatformPreset;
  label: string;
  width: number;
  height: number;
  fps: number;
  aspectRatio: "9:16" | "16:9" | "1:1" | "4:5";
  wanAspect: "9:16" | "16:9" | "1:1";
};
