import { Composition } from "remotion";
import { BrandMotionComposition } from "./BrandMotionComposition";
import { brandMotionPropsSchema, demoBrandMotionProps } from "./schema";
import { BrandForgeReel } from "./BrandForgeReel";
import { FounderReality } from "./FounderReality";
import { ProductFeatures } from "./ProductFeatures";
import { ApplicationTour } from "./ApplicationTour";
import {
  BrandForgeUsp,
  USP_DURATION,
  USP_FPS,
  USP_HEIGHT,
  USP_WIDTH,
} from "./BrandForgeUsp";
import { BrandForgeLaunch } from "./launch/BrandForgeLaunch";
import { brandForgeLaunchSchema, defaultBrandForgeLaunchProps } from "./launch/schema";
import { launchTimings } from "./launch/timings";
import { BrandForgeAutopilotV2 } from "./launch/BrandForgeAutopilotV2";
import { AiVideoReel } from "./AiVideoReel";
import {
  aiVideoReelDuration,
  aiVideoReelInputSchema,
  type AiVideoReelInput,
} from "../lib/brandforge/video/ai-video-reel";
import {
  reelDuration,
  reelInputSchema,
  remotionCompositionId,
  type ReelInput,
} from "../lib/brandforge/video/types";

const reelDefaults: ReelInput = {
  composition: "product_spotlight",
  motionStyle: "premium",
  brand: {
    name: "BrandForge",
    logoUrl: null,
    colours: {
      background: "#151716",
      foreground: "#F7F5EF",
      accent: "#FF6B3D",
      secondary: "#74D68C",
    },
    fonts: { heading: "Arial", body: "Arial" },
  },
  scenes: [
    {
      durationFrames: 45,
      headline: "Your creative employee.",
      body: "",
      imageUrl: null,
      motionPreset: "rise",
      transitionPreset: "fade",
    },
    {
      durationFrames: 75,
      headline: "From Brand Brain to campaign.",
      body: "Planned, created, checked, and ready for review.",
      imageUrl: null,
      motionPreset: "pan",
      transitionPreset: "fade",
    },
    {
      durationFrames: 45,
      headline: "Ready when you are.",
      body: "",
      imageUrl: null,
      motionPreset: "scale",
      transitionPreset: "fade",
    },
  ],
  callToAction: "Start creating",
  fps: 30,
  audioUrl: null,
  audioVolume: 0.2,
};

const reelCompositions: ReelInput["composition"][] = [
  "animated_offer",
  "product_spotlight",
  "service_spotlight",
  "three_quick_tips",
  "testimonial",
  "carousel_to_reel",
];

export function RemotionRoot() {
  const aiVideoReelDefaults: AiVideoReelInput = {
    clipUrl: "https://example.com/clip.mp4",
    durationSeconds: 5,
    fps: 30,
    brandName: "BrandForge",
    headline: "Make your next move.",
    callToAction: "Learn more",
    primaryColour: "#151716",
    accentColour: "#FF6B3D",
  };
  return (
    <>
      <Composition
        id="Ai-Video-Reel"
        component={AiVideoReel}
        width={720}
        height={1280}
        fps={30}
        durationInFrames={aiVideoReelDuration(aiVideoReelDefaults)}
        schema={aiVideoReelInputSchema}
        defaultProps={aiVideoReelDefaults}
        calculateMetadata={({ props }) => ({
          fps: props.fps,
          durationInFrames: aiVideoReelDuration(props),
        })}
      />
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
      <Composition
        id="FounderReality"
        component={FounderReality}
        durationInFrames={600}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="ProductFeatures"
        component={ProductFeatures}
        durationInFrames={750}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="ApplicationTour"
        component={ApplicationTour}
        durationInFrames={780}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="BrandForgeUsp"
        component={BrandForgeUsp}
        durationInFrames={USP_DURATION}
        fps={USP_FPS}
        width={USP_WIDTH}
        height={USP_HEIGHT}
      />
      <Composition
        id="BrandForgeLaunch"
        component={BrandForgeLaunch}
        durationInFrames={launchTimings.duration}
        fps={30}
        width={1080}
        height={1920}
        schema={brandForgeLaunchSchema}
        defaultProps={defaultBrandForgeLaunchProps}
      />
      <Composition
        id="BrandForgeLaunchV2"
        component={BrandForgeAutopilotV2}
        durationInFrames={630}
        fps={30}
        width={1080}
        height={1920}
        schema={brandForgeLaunchSchema}
        defaultProps={{
          ...defaultBrandForgeLaunchProps,
          headline: "Social media that keeps up with your business.",
          subheadline: "BrandForge learns what your business sells, notices what is happening around it, and keeps your social channels active with timely content.",
        }}
      />
      {reelCompositions.map((composition) => (
        <Composition
          key={composition}
          id={remotionCompositionId(composition)}
          component={BrandForgeReel}
          width={1080}
          height={1920}
          fps={30}
          durationInFrames={reelDuration(reelDefaults)}
          defaultProps={{ ...reelDefaults, composition }}
          schema={reelInputSchema}
          calculateMetadata={({ props }) => ({
            fps: props.fps,
            durationInFrames: reelDuration(props),
          })}
        />
      ))}
    </>
  );
}
