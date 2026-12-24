import { createAdminClient } from "@/lib/supabase/admin";
import { creditsForDuration, deductCredits } from "@/lib/credits";
import { downloadToBuffer, uploadBuffer } from "@/lib/storage";
import {
  extractAudioUrl,
  extractCaptionWords,
  extractLoraUrl,
  extractMediaUrl,
  extractWanVideoUrl,
  getFalJobResult,
  getFalJobStatus,
  getReplicatePrediction,
  getRunPodJob,
  mapFalStatus,
  mapReplicateStatus,
  mapRunPodStatus,
  resolveTtsModel,
  submitLtxVideo,
  submitMmaudio,
  submitVoiceover,
  submitWanVideo,
  submitWhisper,
} from "@/lib/ai-workers";
import type {
  GenerationJob,
  JobStatus,
  PlatformPreset,
  Scene,
  TtsModel,
  VideoModel,
} from "@/lib/types";

function asScene(row: Record<string, unknown>): Scene {
  return {
    ...(row as unknown as Scene),
    duration_sec: Number(row.duration_sec),
    trim_start_sec: Number(row.trim_start_sec ?? 0),
    trim_end_sec: row.trim_end_sec == null ? null : Number(row.trim_end_sec),
    caption_words: Array.isArray(row.caption_words) ? (row.caption_words as Scene["caption_words"]) : [],
  };
}

async function insertJob(job: {
  userId: string;
  projectId?: string | null;
  sceneId?: string | null;
  loraId?: string | null;
  kind: GenerationJob["kind"];
  provider: string;
  modelId: string;
  providerJobId: string;
  payload?: Record<string, unknown>;
}) {
  const admin = createAdminClient();
  const { error } = await admin.from("generation_jobs").insert({
    user_id: job.userId,
    project_id: job.projectId ?? null,
    scene_id: job.sceneId ?? null,
    lora_id: job.loraId ?? null,
    kind: job.kind,
    provider: job.provider,
    model_id: job.modelId,
    provider_job_id: job.providerJobId,
    status: "queued",
    payload: job.payload ?? {},
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function generateScene(options: {
  userId: string;
  sceneId: string;
}): Promise<Scene> {
  const admin = createAdminClient();
  const { data: sceneRow, error: sceneError } = await admin
    .from("scenes")
    .select("*")
    .eq("id", options.sceneId)
    .eq("user_id", options.userId)
    .single();
  if (sceneError || !sceneRow) {
    throw new Error(sceneError?.message ?? "Scene not found");
  }
  const scene = asScene(sceneRow);

  const { data: project, error: projectError } = await admin
    .from("projects")
    .select("*")
    .eq("id", scene.project_id)
    .single();
  if (projectError || !project) {
    throw new Error(projectError?.message ?? "Project not found");
  }

  let loraUrl: string | null = null;
  if (project.lora_id) {
    const { data: lora } = await admin
      .from("trained_loras")
      .select("safetensors_url, status")
      .eq("id", project.lora_id)
      .single();
    if (lora?.status === "completed") {
      loraUrl = lora.safetensors_url;
    }
  }

  const amount = creditsForDuration(scene.duration_sec);
  await deductCredits(
    options.userId,
    amount,
    `Scene ${scene.scene_index + 1} video generation (${scene.duration_sec}s)`,
  );

  const videoModel = (scene.video_model || project.video_model) as VideoModel;
  const submitted =
    videoModel === "ltx-2.5"
      ? await submitLtxVideo({
          prompt: scene.prompt,
          durationSec: scene.duration_sec,
          platform: project.platform_preset as PlatformPreset,
          cameraMotion: scene.camera_motion,
          productImageUrl: project.product_image_url,
        })
      : await submitWanVideo({
          prompt: scene.prompt,
          durationSec: scene.duration_sec,
          platform: project.platform_preset as PlatformPreset,
          productImageUrl: project.product_image_url,
          loraUrl,
          model: videoModel === "wan-2.2-5b" ? "wan-2.2-5b" : "wan-2.2-14b",
        });

  await insertJob({
    userId: options.userId,
    projectId: scene.project_id,
    sceneId: scene.id,
    kind: "video",
    provider: submitted.provider,
    modelId: submitted.modelId,
    providerJobId: submitted.requestId,
  });

  const { data: updated, error: updateError } = await admin
    .from("scenes")
    .update({
      status: "queued",
      video_status: "queued",
      sfx_status: "queued",
      voiceover_status: "queued",
      caption_status: "queued",
      error_message: null,
    })
    .eq("id", scene.id)
    .select("*")
    .single();

  if (updateError || !updated) {
    throw new Error(updateError?.message ?? "Failed to update scene");
  }

  await admin
    .from("projects")
    .update({ status: "processing", error_message: null })
    .eq("id", scene.project_id);

  return asScene(updated);
}

async function persistRemoteFile(options: {
  userId: string;
  sceneId: string;
  url: string;
  filename: string;
  contentType: string;
}): Promise<string> {
  const body = await downloadToBuffer(options.url);
  return uploadBuffer({
    bucket: "generated-clips",
    path: `${options.userId}/${options.sceneId}/${options.filename}`,
    body,
    contentType: options.contentType,
  });
}

async function refreshSceneStatus(sceneId: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("scenes").select("*").eq("id", sceneId).single();
  if (!data) return;
  const scene = asScene(data);
  const parts: JobStatus[] = [
    scene.video_status,
    scene.sfx_status,
    scene.voiceover_status,
    scene.caption_status,
  ];
  let status: JobStatus = "processing";
  if (parts.every((part) => part === "completed")) status = "completed";
  if (parts.some((part) => part === "failed")) status = "failed";
  if (parts.every((part) => part === "queued")) status = "queued";
  await admin.from("scenes").update({ status }).eq("id", sceneId);

  const { data: scenes } = await admin
    .from("scenes")
    .select("status")
    .eq("project_id", scene.project_id);
  if (scenes && scenes.length > 0) {
    const projectStatus: JobStatus = scenes.every((row) => row.status === "completed")
      ? "completed"
      : scenes.some((row) => row.status === "failed")
        ? "failed"
        : "processing";
    await admin.from("projects").update({ status: projectStatus }).eq("id", scene.project_id);
  }
}

async function startFollowupJobs(scene: Scene, ttsModel: TtsModel) {
  const admin = createAdminClient();
  if (scene.video_url && scene.sfx_status === "queued") {
    const sfx = await submitMmaudio({
      videoUrl: scene.video_url,
      prompt: scene.sfx_cue || "natural product ambience and subtle foley",
    });
    await insertJob({
      userId: scene.user_id,
      projectId: scene.project_id,
      sceneId: scene.id,
      kind: "sfx",
      provider: sfx.provider,
      modelId: sfx.modelId,
      providerJobId: sfx.requestId,
    });
    await admin.from("scenes").update({ sfx_status: "queued" }).eq("id", scene.id);
  }

  if (scene.voiceover_script && scene.voiceover_status === "queued") {
    const voice = await submitVoiceover({
      text: scene.voiceover_script,
      model: ttsModel,
    });
    await insertJob({
      userId: scene.user_id,
      projectId: scene.project_id,
      sceneId: scene.id,
      kind: "voiceover",
      provider: voice.provider,
      modelId: voice.modelId,
      providerJobId: voice.requestId,
    });
  }
}

export async function completeGenerationJob(options: {
  provider: string;
  providerJobId: string;
  status: JobStatus;
  payload?: unknown;
  errorMessage?: string | null;
}) {
  const admin = createAdminClient();
  const { data: jobRow, error } = await admin
    .from("generation_jobs")
    .select("*")
    .eq("provider", options.provider)
    .eq("provider_job_id", options.providerJobId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!jobRow) {
    throw new Error(`Unknown generation job ${options.providerJobId}`);
  }

  const job = jobRow as GenerationJob;
  if (job.status === "completed" && options.status === "completed") {
    return job;
  }

  if (options.status !== "completed") {
    await admin
      .from("generation_jobs")
      .update({
        status: options.status,
        error_message: options.errorMessage ?? null,
      })
      .eq("id", job.id);

    if (job.scene_id && options.status === "failed") {
      const patch: Record<string, unknown> = {
        error_message: options.errorMessage ?? "Generation failed",
        status: "failed",
      };
      if (job.kind === "video") patch.video_status = "failed";
      if (job.kind === "sfx") patch.sfx_status = "failed";
      if (job.kind === "voiceover") patch.voiceover_status = "failed";
      if (job.kind === "captions") patch.caption_status = "failed";
      await admin.from("scenes").update(patch).eq("id", job.scene_id);
    }
    return job;
  }

  let resultUrl: string | null = null;
  const payload = options.payload ?? {};

  if (job.kind === "video") {
    resultUrl =
      extractWanVideoUrl(payload) ??
      extractMediaUrl(payload) ??
      extractAudioUrl(payload);
  } else if (job.kind === "sfx" || job.kind === "voiceover") {
    resultUrl = extractAudioUrl(payload) ?? extractMediaUrl(payload);
  } else if (job.kind === "lora") {
    resultUrl = extractLoraUrl(payload);
  }

  if (job.kind !== "captions" && !resultUrl) {
    throw new Error(`Completed ${job.kind} job did not include a media URL`);
  }

  if (job.scene_id && resultUrl && job.kind !== "captions") {
    const contentType = job.kind === "video" ? "video/mp4" : "audio/wav";
    const filename =
      job.kind === "video" ? "clip.mp4" : job.kind === "sfx" ? "sfx.wav" : "voiceover.wav";
    resultUrl = await persistRemoteFile({
      userId: job.user_id,
      sceneId: job.scene_id,
      url: resultUrl,
      filename,
      contentType,
    });
  }

  await admin
    .from("generation_jobs")
    .update({
      status: "completed",
      result_url: resultUrl,
      error_message: null,
    })
    .eq("id", job.id);

  if (!job.scene_id) {
    return job;
  }

  if (job.kind === "video" && resultUrl) {
    await admin
      .from("scenes")
      .update({ video_url: resultUrl, video_status: "completed" })
      .eq("id", job.scene_id);

    const { data: sceneRow } = await admin.from("scenes").select("*").eq("id", job.scene_id).single();
    const { data: project } = await admin
      .from("projects")
      .select("tts_model")
      .eq("id", job.project_id)
      .single();
    if (sceneRow) {
      await startFollowupJobs(asScene(sceneRow), resolveTtsModel(project?.tts_model));
    }
  }

  if (job.kind === "sfx" && resultUrl) {
    await admin
      .from("scenes")
      .update({ audio_url: resultUrl, sfx_status: "completed" })
      .eq("id", job.scene_id);
  }

  if (job.kind === "voiceover" && resultUrl) {
    await admin
      .from("scenes")
      .update({ voiceover_url: resultUrl, voiceover_status: "completed" })
      .eq("id", job.scene_id);

    const captions = await submitWhisper({ audioUrl: resultUrl });
    await insertJob({
      userId: job.user_id,
      projectId: job.project_id,
      sceneId: job.scene_id,
      kind: "captions",
      provider: captions.provider,
      modelId: captions.modelId,
      providerJobId: captions.requestId,
    });
  }

  if (job.kind === "captions") {
    const words = extractCaptionWords(payload);
    await admin
      .from("scenes")
      .update({
        caption_words: words,
        caption_status: "completed",
      })
      .eq("id", job.scene_id);
  }

  await refreshSceneStatus(job.scene_id);
  return job;
}

export async function syncJob(job: GenerationJob): Promise<JobStatus> {
  if (job.provider === "fal") {
    const status = await getFalJobStatus(job.model_id, job.provider_job_id);
    const mapped = mapFalStatus(status.status);
    if (mapped === "completed") {
      const result = await getFalJobResult<unknown>(job.model_id, job.provider_job_id);
      await completeGenerationJob({
        provider: "fal",
        providerJobId: job.provider_job_id,
        status: "completed",
        payload: result,
      });
    } else if (mapped === "failed") {
      await completeGenerationJob({
        provider: "fal",
        providerJobId: job.provider_job_id,
        status: "failed",
        errorMessage: "fal.ai job failed",
      });
    } else {
      await createAdminClient()
        .from("generation_jobs")
        .update({ status: mapped })
        .eq("id", job.id);
      if (job.scene_id && job.kind === "video") {
        await createAdminClient()
          .from("scenes")
          .update({ video_status: mapped, status: "processing" })
          .eq("id", job.scene_id);
      }
    }
    return mapped;
  }

  if (job.provider === "replicate") {
    const prediction = await getReplicatePrediction(job.provider_job_id);
    const mapped = mapReplicateStatus(prediction.status);
    if (mapped === "completed") {
      await completeGenerationJob({
        provider: "replicate",
        providerJobId: job.provider_job_id,
        status: "completed",
        payload: prediction.output,
      });
    } else if (mapped === "failed") {
      await completeGenerationJob({
        provider: "replicate",
        providerJobId: job.provider_job_id,
        status: "failed",
        errorMessage: prediction.error ?? "Replicate job failed",
      });
    }
    return mapped;
  }

  const runpod = await getRunPodJob(job.model_id, job.provider_job_id);
  const mapped = mapRunPodStatus(runpod.status);
  if (mapped === "completed") {
    await completeGenerationJob({
      provider: "runpod",
      providerJobId: job.provider_job_id,
      status: "completed",
      payload: runpod.output,
    });
  } else if (mapped === "failed") {
    await completeGenerationJob({
      provider: "runpod",
      providerJobId: job.provider_job_id,
      status: "failed",
      errorMessage: runpod.error ?? "RunPod job failed",
    });
  }
  return mapped;
}
