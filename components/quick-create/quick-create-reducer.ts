import type {
  AdminImageModelOption,
  AdminVideoModelOption,
} from "@/lib/quick-create/admin-models";
import type {
  QuickCreateBrandIdentity,
  QuickCreateFormat,
  QuickCreateLaunchContext,
  QuickCreateMediaAsset,
  QuickCreateProposal,
  QuickCreateResult,
  QuickCreateSession,
  QuickCreateVisualPreferenceOverride,
} from "./quick-create-types";

export type QuickCreateMachine = {
  session: QuickCreateSession | null;
  closeReturnState: QuickCreateSession["state"] | null;
};

export type QuickCreateAction =
  | { type: "OPEN"; context: QuickCreateLaunchContext; sessionId: string }
  | { type: "SET_PROMPT"; prompt: string }
  | { type: "SET_PLATFORM"; platform: string }
  | { type: "SET_FORMAT"; format: QuickCreateFormat }
  | { type: "SET_SLIDESHOW_TEMPLATE"; templateId?: string }
  | {
      type: "SET_SLIDESHOW_VISUAL_MODE";
      visualMode?: import("@/lib/creatives/tiktok-slideshow/types").TikTokSlideshowVisualMode;
    }
  | {
      type: "SET_VISUAL_PREFERENCE_OVERRIDE";
      preference: QuickCreateVisualPreferenceOverride;
    }
  | { type: "SET_ADMIN_IMAGE_MODEL"; model: AdminImageModelOption }
  | { type: "SET_ADMIN_VIDEO_MODEL"; model: AdminVideoModelOption }
  | { type: "TOGGLE_MEDIA_TRAY"; open?: boolean }
  | { type: "MEDIA_LOADING" }
  | {
      type: "MEDIA_LOADED";
      assets: QuickCreateMediaAsset[];
      recommendedAssetIds: string[];
      brandIdentity?: QuickCreateBrandIdentity;
    }
  | { type: "MEDIA_FAILED"; message: string }
  | { type: "ASSET_UPLOADED"; asset: QuickCreateMediaAsset }
  | { type: "TOGGLE_ASSET"; assetId: string }
  | { type: "PLAN_REQUESTED" }
  | { type: "PLAN_SUCCEEDED"; proposal: QuickCreateProposal }
  | { type: "PLAN_FAILED"; message: string }
  | { type: "SELECT_CONCEPT"; conceptId: string }
  | { type: "BACK_TO_DESCRIBE" }
  | { type: "GENERATION_REQUESTED" }
  | {
      type: "GENERATION_CONFIRMED";
      projectId: string;
      generationJobId: string;
    }
  | { type: "GENERATION_STAGE"; stage: string }
  | { type: "GENERATION_READY"; result: QuickCreateResult }
  | { type: "GENERATION_FAILED"; message: string }
  | { type: "REVISION_REQUESTED"; stage: string }
  | { type: "REVISION_FAILED"; message: string }
  | {
      type: "SCHEDULE_SUCCEEDED";
      scheduledFor: string;
      postStatus: string;
    }
  | { type: "RESULT_ACTION_FAILED"; message: string }
  | { type: "REQUEST_CLOSE" }
  | { type: "CANCEL_CLOSE" }
  | { type: "DISCARD" };

export const initialQuickCreateMachine: QuickCreateMachine = {
  session: null,
  closeReturnState: null,
};

export function quickCreateReducer(
  machine: QuickCreateMachine,
  action: QuickCreateAction,
): QuickCreateMachine {
  if (action.type === "OPEN") {
    return {
      closeReturnState: null,
      session: {
        id: action.sessionId,
        openedAt: new Date().toISOString(),
        workspaceId: action.context.workspaceId,
        source: action.context.source,
        state: "DESCRIBE",
        prompt: action.context.initialPrompt?.slice(0, 500) ?? "",
        platform:
          action.context.platform ??
          (action.context.initialFormat === "SLIDESHOW"
            ? "TIKTOK"
            : "INSTAGRAM"),
        format: action.context.initialFormat ?? "AUTO",
        slideshowTemplateId: action.context.initialSlideshowTemplateId,
        slideshowVisualMode: action.context.initialSlideshowVisualMode,
        visualPreferenceOverride: "workspace_default",
        adminImageModel: "auto",
        adminVideoModel: "auto",
        campaignId: action.context.campaignId,
        campaignItemId: action.context.campaignItemId,
        ideaId: action.context.ideaId,
        opportunityId: action.context.opportunityId,
        suggestedDate: action.context.suggestedDate,
        productOrServiceId: action.context.productOrServiceId,
        creativePatternId: action.context.creativePatternId,
        selectedAssetIds: [...(action.context.selectedAssetIds ?? [])],
        assets: [],
        recommendedAssetIds: [],
        mediaStatus: "IDLE",
        mediaTrayOpen: false,
        dirty: Boolean(
          action.context.initialPrompt ||
          action.context.selectedAssetIds?.length,
        ),
      },
    };
  }
  if (!machine.session) return machine;
  const session = machine.session;

  switch (action.type) {
    case "SET_PROMPT":
      return {
        ...machine,
        session: {
          ...session,
          prompt: action.prompt.slice(0, 500),
          dirty: true,
        },
      };
    case "SET_PLATFORM":
      return {
        ...machine,
        session: { ...session, platform: action.platform, dirty: true },
      };
    case "SET_FORMAT":
      return {
        ...machine,
        session: {
          ...session,
          format: action.format,
          ...(action.format === "SLIDESHOW" ? { platform: "TIKTOK" } : {}),
          dirty: true,
        },
      };
    case "SET_SLIDESHOW_TEMPLATE":
      return {
        ...machine,
        session: {
          ...session,
          slideshowTemplateId: action.templateId,
          dirty: true,
        },
      };
    case "SET_SLIDESHOW_VISUAL_MODE":
      return {
        ...machine,
        session: {
          ...session,
          slideshowVisualMode: action.visualMode,
          dirty: true,
        },
      };
    case "SET_VISUAL_PREFERENCE_OVERRIDE":
      return {
        ...machine,
        session: {
          ...session,
          visualPreferenceOverride: action.preference,
          dirty: true,
        },
      };
    case "SET_ADMIN_IMAGE_MODEL":
      return {
        ...machine,
        session: {
          ...session,
          adminImageModel: action.model,
        },
      };
    case "SET_ADMIN_VIDEO_MODEL":
      return {
        ...machine,
        session: {
          ...session,
          adminVideoModel: action.model,
        },
      };
    case "TOGGLE_MEDIA_TRAY":
      return {
        ...machine,
        session: {
          ...session,
          mediaTrayOpen: action.open ?? !session.mediaTrayOpen,
        },
      };
    case "MEDIA_LOADING":
      return {
        ...machine,
        session: {
          ...session,
          mediaStatus: "LOADING",
          mediaError: undefined,
        },
      };
    case "MEDIA_LOADED":
      return {
        ...machine,
        session: {
          ...session,
          assets: action.assets,
          brandIdentity: action.brandIdentity ?? session.brandIdentity,
          recommendedAssetIds: action.recommendedAssetIds,
          mediaStatus: "READY",
          mediaError: undefined,
        },
      };
    case "MEDIA_FAILED":
      return {
        ...machine,
        session: {
          ...session,
          mediaStatus: "ERROR",
          mediaError: action.message,
        },
      };
    case "ASSET_UPLOADED":
      return {
        ...machine,
        session: {
          ...session,
          assets: [
            action.asset,
            ...session.assets.filter((item) => item.id !== action.asset.id),
          ],
          selectedAssetIds: [
            ...session.selectedAssetIds.filter((id) => id !== action.asset.id),
            action.asset.id,
          ],
          mediaStatus: "READY",
          dirty: true,
        },
      };
    case "TOGGLE_ASSET": {
      const selected = session.selectedAssetIds.includes(action.assetId);
      return {
        ...machine,
        session: {
          ...session,
          selectedAssetIds: selected
            ? session.selectedAssetIds.filter((id) => id !== action.assetId)
            : [...session.selectedAssetIds, action.assetId],
          dirty: true,
        },
      };
    }
    case "PLAN_REQUESTED":
      return {
        ...machine,
        session: {
          ...session,
          state: "PLANNING",
          errorMessage: undefined,
          errorReturnState: undefined,
        },
      };
    case "PLAN_SUCCEEDED":
      return {
        ...machine,
        session: {
          ...session,
          state: "PLAN_READY",
          proposal: action.proposal,
          selectedAssetIds: action.proposal.selectedAssetIds,
          recommendedAssetIds: action.proposal.recommendedAssetIds,
          errorMessage: undefined,
          errorReturnState: undefined,
        },
      };
    case "PLAN_FAILED":
      return {
        ...machine,
        session: {
          ...session,
          state: "ERROR",
          errorMessage: action.message,
          errorReturnState: "DESCRIBE",
        },
      };
    case "SELECT_CONCEPT": {
      if (!session.proposal?.concepts?.length) return machine;
      const concepts = session.proposal.concepts.map((concept) => ({
        ...concept,
        recommended: concept.id === action.conceptId,
      }));
      const selected = concepts.find(
        (concept) => concept.id === action.conceptId,
      );
      return {
        ...machine,
        session: {
          ...session,
          dirty: true,
          proposal: {
            ...session.proposal,
            concepts,
            selectedConceptId: action.conceptId,
            creativeAngle: selected?.angle ?? session.proposal.creativeAngle,
            headlineDirection:
              selected?.hook ?? session.proposal.headlineDirection,
          },
        },
      };
    }
    case "BACK_TO_DESCRIBE":
      return {
        ...machine,
        session: {
          ...session,
          state: "DESCRIBE",
          proposal: undefined,
          errorMessage: undefined,
          errorReturnState: undefined,
        },
      };
    case "GENERATION_REQUESTED":
      return {
        ...machine,
        session: {
          ...session,
          state: "GENERATING",
          generationStage: "Confirming your plan",
          errorMessage: undefined,
          resultActionError: undefined,
        },
      };
    case "GENERATION_CONFIRMED":
      return {
        ...machine,
        session: {
          ...session,
          state: "GENERATING",
          projectId: action.projectId,
          generationJobId: action.generationJobId,
          generationStage: "Preparing your creative",
        },
      };
    case "GENERATION_STAGE":
      return {
        ...machine,
        session: { ...session, generationStage: action.stage },
      };
    case "GENERATION_READY":
      return {
        ...machine,
        session: {
          ...session,
          state: "RESULT_READY",
          result: action.result,
          generationStage: undefined,
          resultActionError: undefined,
        },
      };
    case "GENERATION_FAILED":
      return {
        ...machine,
        session: {
          ...session,
          state: "ERROR",
          errorMessage: action.message,
          errorReturnState: session.projectId ? "RESULT_READY" : "PLAN_READY",
          generationStage: undefined,
        },
      };
    case "REVISION_REQUESTED":
      return {
        ...machine,
        session: {
          ...session,
          state: "GENERATING",
          generationStage: action.stage,
          resultActionError: undefined,
        },
      };
    case "REVISION_FAILED":
      return {
        ...machine,
        session: {
          ...session,
          state: "RESULT_READY",
          generationStage: undefined,
          resultActionError: action.message,
        },
      };
    case "SCHEDULE_SUCCEEDED":
      if (!session.result) return machine;
      return {
        ...machine,
        session: {
          ...session,
          result: {
            ...session.result,
            scheduledFor: action.scheduledFor,
            postStatus: action.postStatus,
          },
          resultActionError: undefined,
        },
      };
    case "RESULT_ACTION_FAILED":
      return {
        ...machine,
        session: { ...session, resultActionError: action.message },
      };
    case "REQUEST_CLOSE":
      if (!session.dirty) return initialQuickCreateMachine;
      return {
        session: { ...session, state: "CONFIRM_CLOSE" },
        closeReturnState: session.state,
      };
    case "CANCEL_CLOSE":
      return {
        session: {
          ...session,
          state:
            machine.closeReturnState &&
            machine.closeReturnState !== "CONFIRM_CLOSE"
              ? machine.closeReturnState
              : "DESCRIBE",
        },
        closeReturnState: null,
      };
    case "DISCARD":
      return initialQuickCreateMachine;
    default:
      return machine;
  }
}
