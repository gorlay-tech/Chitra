import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { CaptionWord } from "@/lib/types";

export function AnimatedCaptions({
  words,
  sceneStartFrame,
}: {
  words: CaptionWord[];
  sceneStartFrame: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localTime = (frame - sceneStartFrame) / fps;
  const activeIndex = words.findIndex(
    (word) => localTime >= word.start && localTime <= word.end,
  );

  if (words.length === 0) {
    return null;
  }

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: 240,
        paddingLeft: 48,
        paddingRight: 48,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: 10,
          maxWidth: "90%",
        }}
      >
        {words.map((word, index) => {
          const active = index === activeIndex;
          const spoken = localTime >= word.start;
          const scale = active
            ? interpolate(localTime, [word.start, word.start + 0.08], [0.92, 1.08], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              })
            : 1;
          return (
            <span
              key={`${word.word}-${index}`}
              style={{
                fontFamily: "Inter, Arial, sans-serif",
                fontWeight: 800,
                fontSize: 54,
                lineHeight: 1.1,
                color: active ? "#111111" : spoken ? "#ffffff" : "rgba(255,255,255,0.55)",
                background: active ? "#facc15" : "transparent",
                padding: active ? "4px 10px" : "4px 0",
                borderRadius: 10,
                transform: `scale(${scale})`,
                textShadow: active ? "none" : "0 4px 18px rgba(0,0,0,0.65)",
              }}
            >
              {word.word}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}
