import { notFound, redirect } from "next/navigation";
import { StudioApp } from "@/components/studio/studio-app";
import { hasSupabasePublicConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Project, Scene, TrainedLora, VisualDnaAsset } from "@/lib/types";

const PREVIEW_PROJECT: Project = {
  id: "00000000-0000-4000-8000-000000000001",
  user_id: "00000000-0000-4000-8000-000000000002",
  title: "Studio preview",
  idea: "A ceramic mug launch with tactile closeups and morning light.",
  platform_preset: "tiktok_9_16",
  product_image_url: null,
  lora_id: null,
  video_model: "wan-2.2-14b",
  tts_model: "kokoro",
  default_resolution: "480p",
  status: "queued",
  export_url: null,
  export_status: null,
  error_message: null,
  created_at: new Date(0).toISOString(),
  updated_at: new Date(0).toISOString(),
};

const PREVIEW_SCENES: Scene[] = [
  {
    id: "00000000-0000-4000-8000-000000000011",
    project_id: PREVIEW_PROJECT.id,
    user_id: PREVIEW_PROJECT.user_id,
    scene_index: 0,
    title: "Hook pour",
    prompt: "Close-up of coffee pouring into a handmade ceramic mug, steam, morning light.",
    camera_motion: "dolly_in",
    duration_sec: 5,
    trim_start_sec: 0,
    trim_end_sec: 5,
    voiceover_script: "Start the morning with a mug that feels handmade.",
    sfx_cue: "soft pour and ceramic clink",
    video_url: null,
    draft_video_url: null,
    audio_url: null,
    voiceover_url: null,
    caption_words: [
      { word: "Start", start: 0, end: 0.4 },
      { word: "the", start: 0.4, end: 0.6 },
      { word: "morning", start: 0.6, end: 1.1 },
    ],
    video_model: "wan-2.2-14b",
    character_ids: [],
    location_id: null,
    resolution: "480p",
    status: "queued",
    video_status: "queued",
    sfx_status: "queued",
    voiceover_status: "queued",
    caption_status: "queued",
    error_message: null,
  },
];

export default async function StudioPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  if (projectId === "preview") {
    return (
      <StudioApp
        preview
        project={PREVIEW_PROJECT}
        scenes={PREVIEW_SCENES}
        loras={[]}
        visualDna={[]}
        creditBalance={0}
      />
    );
  }

  if (!hasSupabasePublicConfig()) {
    redirect("/studio/preview");
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) {
    redirect(`/login?next=/studio/${projectId}`);
  }

  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!project) notFound();

  const { data: scenes } = await supabase
    .from("scenes")
    .select("*")
    .eq("project_id", projectId)
    .order("scene_index", { ascending: true });
  const { data: loras } = await supabase
    .from("trained_loras")
    .select("*")
    .eq("user_id", userId);
  const { data: visualDna } = await supabase
    .from("visual_dna_assets")
    .select("*")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  const { data: profile } = await supabase
    .from("profiles")
    .select("credit_balance")
    .eq("id", userId)
    .maybeSingle();

  return (
    <StudioApp
      preview={false}
      project={project as Project}
      scenes={(scenes ?? []) as Scene[]}
      loras={(loras ?? []) as TrainedLora[]}
      visualDna={(visualDna ?? []) as VisualDnaAsset[]}
      creditBalance={Number(profile?.credit_balance ?? 0)}
    />
  );
}
