"use client";

import { Player, type PlayerRef } from "@remotion/player";
import { useEffect, useMemo, useRef } from "react";
import { getPlatformSpec } from "@/lib/platforms";
import { ChitraComposition, compositionDuration } from "@/remotion/VideoComposition";
import { useTimelineStore } from "@/stores/timeline-store";

export function PreviewPlayer() {
  const playerRef = useRef<PlayerRef>(null);
  const platform = useTimelineStore((state) => state.platform);
  const scenes = useTimelineStore((state) => state.scenes);
  const selectedSceneId = useTimelineStore((state) => state.selectedSceneId);
  const spec = getPlatformSpec(platform);
  const selectedScene = scenes.find((scene) => scene.id === selectedSceneId) ?? scenes[0];
  const showDraftBadge =
    selectedScene?.resolution === "480p" &&
    Boolean(selectedScene.video_url || selectedScene.draft_video_url);

  const inputProps = useMemo(
    () => ({
      platform,
      scenes: scenes.map((scene) => ({
        id: scene.id,
        videoUrl: scene.video_url,
        voiceoverUrl: scene.voiceover_url,
        sfxUrl: scene.audio_url,
        durationSec: Number.isFinite(Number(scene.duration_sec))
          ? Number(scene.duration_sec)
          : 5,
        trimStartSec: Number.isFinite(Number(scene.trim_start_sec ?? 0))
          ? Number(scene.trim_start_sec ?? 0)
          : 0,
        trimEndSec:
          scene.trim_end_sec == null || !Number.isFinite(Number(scene.trim_end_sec))
            ? null
            : Number(scene.trim_end_sec),
        captions: scene.caption_words ?? [],
      })),
    }),
    [platform, scenes],
  );

  const computedDuration = compositionDuration(inputProps, spec.fps);
  const durationInFrames =
    Number.isFinite(computedDuration) && computedDuration > 1
      ? Math.round(computedDuration)
      : spec.fps;

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const onFrame = () => {
      const frame = player.getCurrentFrame();
      useTimelineStore.getState().setPlayhead(frame / spec.fps);
    };
    player.addEventListener("frameupdate", onFrame);
    return () => {
      player.removeEventListener("frameupdate", onFrame);
    };
  }, [spec.fps]);

  return (
    <div className="flex h-full min-h-0 items-center justify-center overflow-hidden bg-zinc-950 p-4">
      <div
        className="relative max-h-full max-w-full overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl"
        style={{
          height: spec.aspectRatio === "16:9" ? "auto" : "100%",
          width: spec.aspectRatio === "16:9" ? "min(100%, 860px)" : "auto",
          aspectRatio: `${spec.width} / ${spec.height}`,
        }}
      >
        {showDraftBadge ? (
          <div className="absolute left-3 top-3 z-10 rounded-md bg-amber-300 px-2 py-1 text-[10px] font-semibold tracking-wide text-black">
            DRAFT 480p
          </div>
        ) : null}
        <Player
          ref={playerRef}
          component={ChitraComposition}
          inputProps={inputProps}
          durationInFrames={durationInFrames}
          compositionWidth={spec.width}
          compositionHeight={spec.height}
          fps={spec.fps}
          style={{ width: "100%", height: "100%" }}
          controls
          loop
          acknowledgeRemotionLicense
        />
      </div>
    </div>
  );
}
