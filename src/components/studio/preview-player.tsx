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
  const spec = getPlatformSpec(platform);

  const inputProps = useMemo(
    () => ({
      platform,
      scenes: scenes.map((scene) => ({
        id: scene.id,
        videoUrl: scene.video_url,
        voiceoverUrl: scene.voiceover_url,
        sfxUrl: scene.audio_url,
        durationSec: Number(scene.duration_sec),
        trimStartSec: Number(scene.trim_start_sec ?? 0),
        trimEndSec: scene.trim_end_sec == null ? null : Number(scene.trim_end_sec),
        captions: scene.caption_words ?? [],
      })),
    }),
    [platform, scenes],
  );

  const durationInFrames = Math.max(1, compositionDuration(inputProps, spec.fps));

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
        className="max-h-full max-w-full overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl"
        style={{
          height: spec.aspectRatio === "16:9" ? "auto" : "100%",
          width: spec.aspectRatio === "16:9" ? "min(100%, 860px)" : "auto",
          aspectRatio: `${spec.width} / ${spec.height}`,
        }}
      >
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
