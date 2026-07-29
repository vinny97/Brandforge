"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  useRef,
} from "react";

import {
  loadQuickCreateMedia,
  planQuickCreate,
} from "@/app/actions/quick-create";
import { QuickCreateDialog } from "./quick-create-dialog";
import {
  initialQuickCreateMachine,
  quickCreateReducer,
} from "./quick-create-reducer";
import type {
  QuickCreateLaunchContext,
  QuickCreateMediaAsset,
} from "./quick-create-types";

type QuickCreateController = {
  enabled: boolean;
  openQuickCreate: (context: QuickCreateLaunchContext) => void;
};

const QuickCreateContext = createContext<QuickCreateController | null>(null);

export function QuickCreateProvider({
  enabled,
  inlineMediaEnabled,
  proposalEnabled,
  workspaceId,
  children,
}: {
  enabled: boolean;
  inlineMediaEnabled: boolean;
  proposalEnabled: boolean;
  workspaceId?: string;
  children: ReactNode;
}) {
  const [machine, dispatch] = useReducer(
    quickCreateReducer,
    initialQuickCreateMachine,
  );
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const loadMedia = useCallback(
    async (context: {
      workspaceId: string;
      prompt: string;
      format: "AUTO" | "IMAGE" | "CAROUSEL" | "REEL" | "UPLOAD_VIDEO";
    }) => {
      if (!inlineMediaEnabled) return;
      dispatch({ type: "MEDIA_LOADING" });
      try {
        const media = await loadQuickCreateMedia(context);
        dispatch({
          type: "MEDIA_LOADED",
          assets: media.assets,
          recommendedAssetIds: media.recommendedAssetIds,
        });
      } catch (error) {
        dispatch({
          type: "MEDIA_FAILED",
          message:
            error instanceof Error
              ? error.message
              : "Your media could not be loaded.",
        });
      }
    },
    [inlineMediaEnabled],
  );

  const openQuickCreate = useCallback(
    (context: QuickCreateLaunchContext) => {
      if (!enabled || !workspaceId) return;
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const safeContext = { ...context, workspaceId };
      dispatch({
        type: "OPEN",
        context: safeContext,
        sessionId: crypto.randomUUID(),
      });
      void loadMedia({
        workspaceId,
        prompt: safeContext.initialPrompt ?? "",
        format: "AUTO",
      });
    },
    [enabled, loadMedia, workspaceId],
  );

  const restoreFocus = useCallback(() => {
    window.setTimeout(() => returnFocusRef.current?.focus(), 0);
  }, []);

  const requestClose = useCallback(() => {
    const dirty = machine.session?.dirty;
    dispatch({ type: "REQUEST_CLOSE" });
    if (!dirty) restoreFocus();
  }, [machine.session?.dirty, restoreFocus]);

  const discard = useCallback(() => {
    dispatch({ type: "DISCARD" });
    restoreFocus();
  }, [restoreFocus]);

  const retryMedia = useCallback(() => {
    if (!machine.session) return;
    void loadMedia({
      workspaceId: machine.session.workspaceId,
      prompt: machine.session.prompt,
      format: machine.session.format,
    });
  }, [loadMedia, machine.session]);

  const assetUploaded = useCallback((asset: QuickCreateMediaAsset) => {
    dispatch({ type: "ASSET_UPLOADED", asset });
  }, []);

  const requestPlan = useCallback(async () => {
    const session = machine.session;
    if (!session || !proposalEnabled || session.prompt.trim().length < 3)
      return;
    dispatch({ type: "PLAN_REQUESTED" });
    try {
      const proposal = await planQuickCreate({
        workspaceId: session.workspaceId,
        source: session.source,
        prompt: session.prompt,
        platform: session.platform,
        format: session.format,
        selectedAssetIds: session.selectedAssetIds,
        context: {
          campaignId: session.campaignId,
          campaignItemId: session.campaignItemId,
          ideaId: session.ideaId,
          opportunityId: session.opportunityId,
          suggestedDate: session.suggestedDate,
          productOrServiceId: session.productOrServiceId,
        },
      });
      dispatch({ type: "PLAN_SUCCEEDED", proposal });
    } catch (error) {
      dispatch({
        type: "PLAN_FAILED",
        message:
          error instanceof Error
            ? error.message
            : "BrandForge could not plan this post. Try again.",
      });
    }
  }, [machine.session, proposalEnabled]);

  const controller = useMemo(
    () => ({ enabled: enabled && Boolean(workspaceId), openQuickCreate }),
    [enabled, openQuickCreate, workspaceId],
  );

  return (
    <QuickCreateContext.Provider value={controller}>
      {children}
      {machine.session && (
        <QuickCreateDialog
          session={machine.session}
          dispatch={dispatch}
          onRequestClose={requestClose}
          onDiscard={discard}
          onCancelClose={() => dispatch({ type: "CANCEL_CLOSE" })}
          onRetryMedia={retryMedia}
          onAssetUploaded={assetUploaded}
          proposalEnabled={proposalEnabled}
          onRequestPlan={requestPlan}
        />
      )}
    </QuickCreateContext.Provider>
  );
}

export function useQuickCreate() {
  const context = useContext(QuickCreateContext);
  if (!context)
    throw new Error("useQuickCreate must be used within QuickCreateProvider.");
  return context;
}
