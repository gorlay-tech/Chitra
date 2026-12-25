import { createAdminClient } from "@/lib/supabase/admin";
import {
  addCredits,
  creditsForDuration,
  deductCredits,
  upgradeCreditsForDuration,
} from "@/lib/credits";
import { weaveDnaPrompt } from "@/lib/visual-dna";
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
  requireVideoProviderConfig,
  resolveTtsModel,
  submitLtxVideo,
  submitMmaudio,
  submitSeedanceReferenceVideo,
  submitVideoUpscale,
  submitVoiceover,
  submitWanVideo,
  submitWhisper,
} from "@/lib/ai-workers";
import type {
  GenerationJob,
  JobStatus,
  PlatformPreset,
  Scene,
  SceneResolution,
  TtsModel,
  VideoModel,
  VisualDnaAsset,
} from "@/lib/types";

function asScene(row: Record<string, unknown>): Scene {
  return {
    ...(row as unknown as Scene),
    duration_sec: Number(row.duration_sec),
    trim_start_sec: Number(row.trim_start_sec ?? 0),
    trim_end_sec: row.trim_end_sec == null ? null : Number(row.trim_end_sec),
    caption_words: Array.isArray(row.caption_words) ? (row.caption_words as Scene["caption_words"]) : [],
    character_ids: Array.isArray(row.character_ids) ? (row.character_ids as string[]) : [],
    location_id: typeof row.location_id === "string" ? row.location_id : null,
    resolution: row.resolution === "1080p" ? "1080p" : "480p",
    draft_video_url: typeof row.draft_video_url === "string" ? row.draft_video_url : null,
  };
}

function asDna(row: Record<string, unknown>): VisualDnaAsset {
  return row as unknown as VisualDnaAsset;
}

function sceneResolution(
  requested: SceneResolution | undefined,
  scene: Scene,
  projectDefault: unknown,
): SceneResolution {
  if (requested === "1080p" || requested === "480p") return requested;
  if (scene.resolution === "1080p" || scene.resolution === "480p") return scene.resolution;
  return projectDefault === "1080p" ? "1080p" : "480p";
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
  resolution?: SceneResolution;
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

  requireVideoProviderConfig();

  const { data: dnaRows } = await admin
    .from("visual_dna_assets")
    .select("*")
    .eq("project_id", scene.project_id)
    .eq("user_id", options.userId);
  const dnaAssets = ((dnaRows ?? []) as Record<string, unknown>[]).map(asDna);
  const assignedDna = dnaAssets.filter(
    (asset) => scene.character_ids.includes(asset.id) || asset.id === scene.location_id,
  );
  const sceneDna =
    assignedDna.length > 0
      ? assignedDna
      : dnaAssets.filter((asset) => Boolean(asset.reference_image_url));
  const referenceImages = [
    ...sceneDna.map((asset) => asset.reference_image_url),
    project.product_image_url,
  ].filter((url): url is string => Boolean(url));
  const prompt = weaveDnaPrompt(scene.prompt, sceneDna.length > 0 ? sceneDna : dnaAssets);
  const resolution = sceneResolution(options.resolution, scene, project.default_resolution);

  const amount = creditsForDuration(scene.duration_sec, resolution);
  await deductCredits(
    options.userId,
    amount,
    `Scene ${scene.scene_index + 1} ${resolution} video generation (${scene.duration_sec}s)`,
  );

  try {
    const videoModel = (scene.video_model || project.video_model) as VideoModel;
    const submitted =
      referenceImages.length > 0
        ? await submitSeedanceReferenceVideo({
            prompt,
            durationSec: scene.duration_sec,
            platform: project.platform_preset as PlatformPreset,
            resolution,
            imageUrls: referenceImages,
          })
        : videoModel === "ltx-2.5"
          ? await submitLtxVideo({
              prompt,
              durationSec: scene.duration_sec,
              platform: project.platform_preset as PlatformPreset,
              cameraMotion: scene.camera_motion,
              productImageUrl: project.product_image_url,
              resolution,
            })
          : await submitWanVideo({
              prompt,
              durationSec: scene.duration_sec,
              platform: project.platform_preset as PlatformPreset,
              productImageUrl: referenceImages[0] ?? project.product_image_url,
              loraUrl,
              resolution,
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
      payload: { resolution, upgrade: false },
    });

    const { data: updated, error: updateError } = await admin
      .from("scenes")
      .update({
        status: "queued",
        video_status: "queued",
        sfx_status: scene.audio_url ? scene.sfx_status : "queued",
        voiceover_status: scene.voiceover_url ? scene.voiceover_status : "queued",
        caption_status: scene.caption_words.length > 0 ? scene.caption_status : "queued",
        resolution,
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
      .update({ status: "processing", error_message: null, default_resolution: resolution })
      .eq("id", scene.project_id);

    return asScene(updated);
  } catch (error) {
    await addCredits(
      options.userId,
      amount,
      `Refund scene ${scene.scene_index + 1}: video job did not start`,
    );
    throw error;
  }
}

export async function upgradeSceneToFinal(options: {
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
  const sourceUrl = scene.draft_video_url ?? scene.video_url;
  if (!sourceUrl) {
    throw new Error("Generate a 480p draft before upgrading to 1080p");
  }
  if (scene.resolution === "1080p" && scene.video_url && scene.video_url !== scene.draft_video_url) {
    return scene;
  }

  requireVideoProviderConfig();
  const amount = upgradeCreditsForDuration(scene.duration_sec);
  if (amount > 0) {
    await deductCredits(
      options.userId,
      amount,
      `Scene ${scene.scene_index + 1} upgrade to 1080p (${scene.duration_sec}s)`,
    );
  }

  try {
    const submitted = await submitVideoUpscale({ videoUrl: sourceUrl });
    await insertJob({
      userId: options.userId,
      projectId: scene.project_id,
      sceneId: scene.id,
      kind: "video",
      provider: submitted.provider,
      modelId: submitted.modelId,
      providerJobId: submitted.requestId,
      payload: { resolution: "1080p", upgrade: true },
    });
    const { data: updated, error: updateError } = await admin
      .from("scenes")
      .update({
        status: "processing",
        video_status: "queued",
        draft_video_url: scene.draft_video_url ?? sourceUrl,
        error_message: null,
      })
      .eq("id", scene.id)
      .select("*")
      .single();
    if (updateError || !updated) {
      throw new Error(updateError?.message ?? "Failed to queue 1080p upgrade");
    }
    await admin
      .from("projects")
      .update({ status: "processing", error_message: null })
      .eq("id", scene.project_id);
    return asScene(updated);
  } catch (error) {
    if (amount > 0) {
      await addCredits(
        options.userId,
        amount,
        `Refund scene ${scene.scene_index + 1}: 1080p upgrade did not start`,
      );
    }
    throw error;
  }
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

async function loadSceneVoice(scene: Scene): Promise<string | undefined> {
  if (scene.character_ids.length === 0) return undefined;
  const admin = createAdminClient();
  const { data } = await admin
    .from("visual_dna_assets")
    .select("voice_id")
    .in("id", scene.character_ids)
    .eq("type", "character")
    .limit(1)
    .maybeSingle();
  return data?.voice_id ?? undefined;
}

async function startFollowupJobs(scene: Scene, ttsModel: TtsModel, voiceId?: string) {
  const admin = createAdminClient();
  if (scene.video_url && scene.sfx_status === "queued") {
    const sfx = await submitMmaudio({
      videoUrl: scene.draft_video_url ?? scene.video_url,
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
      voice: voiceId,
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
    const upgrade = Boolean(job.payload?.upgrade);
    const resolution = job.payload?.resolution === "1080p" ? "1080p" : "480p";
    const needsUpscale =
      !upgrade &&
      resolution === "1080p" &&
      job.model_id !== "bytedance/seedance-2.0/reference-to-video" &&
      job.model_id !== "lightricks/ltx-2.5/text-to-video/pro" &&
      job.model_id !== "lightricks/ltx-2.5/image-to-video/pro";

    if (needsUpscale) {
      const submitted = await submitVideoUpscale({ videoUrl: resultUrl });
      await insertJob({
        userId: job.user_id,
        projectId: job.project_id,
        sceneId: job.scene_id,
        kind: "video",
        provider: submitted.provider,
        modelId: submitted.modelId,
        providerJobId: submitted.requestId,
        payload: { resolution: "1080p", upgrade: true },
      });
      await admin
        .from("scenes")
        .update({
          draft_video_url: resultUrl,
          video_url: resultUrl,
          video_status: "queued",
          status: "processing",
        })
        .eq("id", job.scene_id);
    } else {
      const patch: Record<string, unknown> = {
        video_url: resultUrl,
        video_status: "completed",
        resolution: upgrade ? "1080p" : resolution,
      };
      if (!upgrade && resolution === "480p") {
        patch.draft_video_url = resultUrl;
      }
      await admin.from("scenes").update(patch).eq("id", job.scene_id);

      if (!upgrade) {
        const { data: sceneRow } = await admin.from("scenes").select("*").eq("id", job.scene_id).single();
        const { data: project } = await admin
          .from("projects")
          .select("tts_model")
          .eq("id", job.project_id)
          .single();
        if (sceneRow) {
          const scene = asScene(sceneRow);
          const voiceAsset = await loadSceneVoice(scene);
          await startFollowupJobs(scene, resolveTtsModel(project?.tts_model), voiceAsset);
        }
      }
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
