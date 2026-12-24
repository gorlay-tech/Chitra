import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  Sequence,
  useVideoConfig,
} from "remotion";
import { getPlatformSpec } from "@/lib/platforms";
import { AnimatedCaptions } from "@/remotion/Captions";
import type { ChitraCompositionProps } from "@/remotion/types";

export function sceneDurationFrames(
  durationSec: number,
  trimStartSec: number,
  trimEndSec: number | null,
  fps: number,
): number {
  const end = trimEndSec ?? durationSec;
  const playable = Math.max(0.5, end - trimStartSec);
  return Math.round(playable * fps);
}

export function compositionDuration(props: ChitraCompositionProps, fps: number): number {
  return props.scenes.reduce(
    (total, scene) =>
      total +
      sceneDurationFrames(scene.durationSec, scene.trimStartSec, scene.trimEndSec, fps),
    0,
  );
}

export const ChitraComposition: React.FC<ChitraCompositionProps> = ({
  platform,
  scenes,
}) => {
  const { fps } = useVideoConfig();
  const spec = getPlatformSpec(platform);
  let cursor = 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "#050505" }}>
      {scenes.map((scene) => {
        const durationInFrames = sceneDurationFrames(
          scene.durationSec,
          scene.trimStartSec,
          scene.trimEndSec,
          fps,
        );
        const from = cursor;
        cursor += durationInFrames;
        const startFrom = Math.round(scene.trimStartSec * fps);

        return (
          <Sequence key={scene.id} from={from} durationInFrames={durationInFrames}>
            <AbsoluteFill>
              {scene.videoUrl ? (
                <OffthreadVideo
                  src={scene.videoUrl}
                  trimBefore={startFrom}
                  style={{
                    width: spec.width,
                    height: spec.height,
                    objectFit: "cover",
                  }}
                />
              ) : (
                <AbsoluteFill
                  style={{
                    background:
                      "radial-gradient(circle at 30% 20%, #3b0764 0%, #09090b 55%, #000 100%)",
                    color: "white",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: "Inter, Arial, sans-serif",
                    fontSize: 42,
                    letterSpacing: 1,
                  }}
                >
                  Scene pending
                </AbsoluteFill>
              )}
              {scene.voiceoverUrl ? <Audio src={scene.voiceoverUrl} /> : null}
              {scene.sfxUrl ? <Audio src={scene.sfxUrl} volume={0.55} /> : null}
              <AnimatedCaptions words={scene.captions} sceneStartFrame={0} />
            </AbsoluteFill>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
