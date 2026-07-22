"use client";

import { Player } from "@remotion/player";
import { BrandMotionComposition } from "@/remotion/BrandMotionComposition";
import type { BrandMotionProps } from "@/remotion/schema";

export function BrandMotionPreview({
  inputProps,
}: {
  inputProps: BrandMotionProps;
}) {
  return (
    <Player
      component={BrandMotionComposition}
      inputProps={inputProps}
      durationInFrames={240}
      compositionWidth={1080}
      compositionHeight={1920}
      fps={30}
      controls
      style={{
        width: "100%",
        aspectRatio: "9 / 16",
        borderRadius: 18,
        overflow: "hidden",
      }}
    />
  );
}
