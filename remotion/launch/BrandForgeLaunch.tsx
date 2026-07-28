import { AbsoluteFill, Audio, Sequence } from "remotion";
import type { BrandForgeLaunchProps } from "./types";
import { launchTimings } from "./timings";
import { ProblemScene } from "./scenes/ProblemScene";
import { GoalScene } from "./scenes/GoalScene";
import { IntelligenceScene } from "./scenes/IntelligenceScene";
import { InstagramScene, TikTokScene, XScene } from "./scenes/ChannelScenes";
import { CampaignOverviewScene } from "./scenes/CampaignOverviewScene";
import { EndCardScene } from "./scenes/EndCardScene";

export function BrandForgeLaunch(props: BrandForgeLaunchProps) {
  return <AbsoluteFill style={{ overflow: "hidden" }}>
    <Sequence from={launchTimings.problem} durationInFrames={90}><ProblemScene /></Sequence>
    <Sequence from={launchTimings.goal} durationInFrames={90}><GoalScene businessGoal={props.businessGoal} /></Sequence>
    <Sequence from={launchTimings.intelligence} durationInFrames={60}><IntelligenceScene /></Sequence>
    <Sequence from={launchTimings.tiktok} durationInFrames={120}><TikTokScene plan={props.tiktok} /></Sequence>
    <Sequence from={launchTimings.instagram} durationInFrames={120}><InstagramScene plan={props.instagram} /></Sequence>
    <Sequence from={launchTimings.x} durationInFrames={120}><XScene plan={props.x} /></Sequence>
    <Sequence from={launchTimings.overview} durationInFrames={90}><CampaignOverviewScene businessGoal={props.businessGoal} tiktok={props.tiktok} instagram={props.instagram} x={props.x} /></Sequence>
    <Sequence from={launchTimings.end} durationInFrames={120}><EndCardScene companyName={props.companyName} website={props.website} headline={props.headline} subheadline={props.subheadline} cta={props.cta} primaryColor={props.primaryColor} /></Sequence>
    {props.musicUrl ? <Audio src={props.musicUrl} volume={props.musicVolume ?? 0.18} /> : null}
    {props.voiceoverUrl ? <Audio src={props.voiceoverUrl} volume={props.voiceoverVolume ?? 1} /> : null}
  </AbsoluteFill>;
}
