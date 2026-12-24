import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition, ensureBrowser } from "@remotion/renderer";
import { optionalEnv } from "@/lib/env";
import { getPlatformSpec } from "@/lib/platforms";
import { uploadBuffer } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ChitraCompositionProps } from "@/remotion/types";
import type { PlatformPreset, Scene } from "@/lib/types";

function runFfmpeg(args: string[]): Promise<void> {
  const ffmpeg = optionalEnv("FFMPEG_PATH") ?? "ffmpeg";
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr}`));
      }
    });
  });
}

function toCompositionScenes(scenes: Scene[]): ChitraCompositionProps["scenes"] {
  return scenes
    .slice()
    .sort((a, b) => a.scene_index - b.scene_index)
    .map((scene) => ({
      id: scene.id,
      videoUrl: scene.video_url,
      voiceoverUrl: scene.voiceover_url,
      sfxUrl: scene.audio_url,
      durationSec: Number(scene.duration_sec),
      trimStartSec: Number(scene.trim_start_sec ?? 0),
      trimEndSec: scene.trim_end_sec == null ? null : Number(scene.trim_end_sec),
      captions: scene.caption_words ?? [],
    }));
}

export async function renderProjectMp4(options: {
  userId: string;
  projectId: string;
}): Promise<string> {
  const admin = createAdminClient();
  const { data: project, error: projectError } = await admin
    .from("projects")
    .select("*")
    .eq("id", options.projectId)
    .eq("user_id", options.userId)
    .single();
  if (projectError || !project) {
    throw new Error(projectError?.message ?? "Project not found");
  }

  const { data: sceneRows, error: sceneError } = await admin
    .from("scenes")
    .select("*")
    .eq("project_id", options.projectId)
    .order("scene_index", { ascending: true });
  if (sceneError) {
    throw new Error(sceneError.message);
  }
  const scenes = (sceneRows ?? []) as Scene[];
  if (scenes.length === 0) {
    throw new Error("Project has no scenes to render");
  }
  if (scenes.some((scene) => !scene.video_url)) {
    throw new Error("Every scene needs a generated video before export");
  }

  await admin
    .from("projects")
    .update({ export_status: "processing", error_message: null })
    .eq("id", options.projectId);

  const workdir = await mkdtemp(path.join(tmpdir(), "chitra-render-"));
  const remotionOut = path.join(workdir, "remotion.mp4");
  const ffmpegOut = path.join(workdir, "final.mp4");

  try {
    await ensureBrowser();
    const bundled = await bundle({
      entryPoint: path.join(process.cwd(), "src/remotion/index.ts"),
      webpackOverride: (config) => config,
    });

    const inputProps: ChitraCompositionProps = {
      platform: project.platform_preset as PlatformPreset,
      scenes: toCompositionScenes(scenes),
    };

    const composition = await selectComposition({
      serveUrl: bundled,
      id: "ChitraVideo",
      inputProps,
    });

    await renderMedia({
      composition,
      serveUrl: bundled,
      codec: "h264",
      outputLocation: remotionOut,
      inputProps,
      browserExecutable: optionalEnv("REMOTION_CHROME_EXECUTABLE") ?? null,
    });

    const spec = getPlatformSpec(project.platform_preset as PlatformPreset);
    await runFfmpeg([
      "-y",
      "-i",
      remotionOut,
      "-vf",
      `scale=${spec.width}:${spec.height}:force_original_aspect_ratio=increase,crop=${spec.width}:${spec.height},fps=${spec.fps}`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-movflags",
      "+faststart",
      ffmpegOut,
    ]);

    const mp4 = await readFile(ffmpegOut);
    const exportUrl = await uploadBuffer({
      bucket: "final-renders",
      path: `${options.userId}/${options.projectId}/export.mp4`,
      body: mp4,
      contentType: "video/mp4",
    });

    await admin
      .from("projects")
      .update({
        export_url: exportUrl,
        export_status: "completed",
        status: "completed",
      })
      .eq("id", options.projectId);

    return exportUrl;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Render failed";
    await admin
      .from("projects")
      .update({ export_status: "failed", error_message: message })
      .eq("id", options.projectId);
    throw error;
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}
