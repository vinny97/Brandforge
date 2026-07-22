import { Composition } from "remotion";
import { BrandMotionComposition } from "./BrandMotionComposition";
import { brandMotionPropsSchema, demoBrandMotionProps } from "./schema";

export function RemotionRoot() {
  return (
    <Composition
      id="BrandForgeInstagramStory"
      component={BrandMotionComposition}
      durationInFrames={240}
      fps={30}
      width={1080}
      height={1920}
      schema={brandMotionPropsSchema}
      defaultProps={demoBrandMotionProps}
    />
  );
}
