import type {
  QuickCreateFormat,
  QuickCreateLaunchContext,
  QuickCreateMediaAsset,
  QuickCreateProposal,
  QuickCreateSession,
} from "./quick-create-types";

export type QuickCreateMachine = {
  session: QuickCreateSession | null;
  closeReturnState: QuickCreateSession["state"] | null;
};

export type QuickCreateAction =
  | { type: "OPEN"; context: QuickCreateLaunchContext; sessionId: string }
  | { type: "SET_PROMPT"; prompt: string }
  | { type: "SET_FORMAT"; format: QuickCreateFormat }
  | { type: "TOGGLE_MEDIA_TRAY"; open?: boolean }
  | { type: "MEDIA_LOADING" }
  | {
      type: "MEDIA_LOADED";
      assets: QuickCreateMediaAsset[];
      recommendedAssetIds: string[];
    }
  | { type: "MEDIA_FAILED"; message: string }
  | { type: "ASSET_UPLOADED"; asset: QuickCreateMediaAsset }
  | { type: "TOGGLE_ASSET"; assetId: string }
  | { type: "PLAN_REQUESTED" }
  | { type: "PLAN_SUCCEEDED"; proposal: QuickCreateProposal }
  | { type: "PLAN_FAILED"; message: string }
  | { type: "BACK_TO_DESCRIBE" }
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
        workspaceId: action.context.workspaceId,
        source: action.context.source,
        state: "DESCRIBE",
        prompt: action.context.initialPrompt?.slice(0, 500) ?? "",
        platform: action.context.platform ?? "INSTAGRAM",
        format: "AUTO",
        campaignId: action.context.campaignId,
        campaignItemId: action.context.campaignItemId,
        ideaId: action.context.ideaId,
        opportunityId: action.context.opportunityId,
        suggestedDate: action.context.suggestedDate,
        productOrServiceId: action.context.productOrServiceId,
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
    case "SET_FORMAT":
      return {
        ...machine,
        session: { ...session, format: action.format, dirty: true },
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
