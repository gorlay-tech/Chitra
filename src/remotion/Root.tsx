import { Composition } from "remotion";
import { getPlatformSpec } from "@/lib/platforms";
import { ChitraComposition, compositionDuration } from "@/remotion/VideoComposition";
import type { ChitraCompositionProps } from "@/remotion/types";

const defaultProps: ChitraCompositionProps = {
  platform: "tiktok_9_16",
  scenes: [],
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ChitraVideo"
      component={ChitraComposition}
      durationInFrames={30}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={defaultProps}
      calculateMetadata={({ props }) => {
        const spec = getPlatformSpec(props.platform);
        return {
          durationInFrames: Math.max(1, compositionDuration(props, spec.fps)),
          fps: spec.fps,
          width: spec.width,
          height: spec.height,
        };
      }}
    />
  );
};
