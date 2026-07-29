"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";

import {
  confirmQuickCreateGeneration,
  loadQuickCreateMedia,
  planQuickCreate,
  pollQuickCreateGeneration,
  reviseQuickCreateResult,
  saveQuickCreateDraft,
  scheduleQuickCreateResult,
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
import type { QuickCreateStructuredRevision } from "@/lib/quick-create/revision-command";

type QuickCreateRevision =
  | QuickCreateStructuredRevision
  | { kind: "FOLLOW_UP"; command: string };

type QuickCreateController = {
  enabled: boolean;
  openQuickCreate: (context: QuickCreateLaunchContext) => void;
};

const QuickCreateContext = createContext<QuickCreateController | null>(null);

export function QuickCreateProvider({
  enabled,
  inlineMediaEnabled,
  proposalEnabled,
  resultsEnabled,
  followUpEnabled,
  workspaceId,
  children,
}: {
  enabled: boolean;
  inlineMediaEnabled: boolean;
  proposalEnabled: boolean;
  resultsEnabled: boolean;
  followUpEnabled: boolean;
  workspaceId?: string;
  children: ReactNode;
}) {
  const [machine, dispatch] = useReducer(
    quickCreateReducer,
    initialQuickCreateMachine,
  );
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const pollingFailuresRef = useRef(0);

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

  const confirmGeneration = useCallback(async () => {
    const proposalId = machine.session?.proposal?.id;
    if (!proposalId || !resultsEnabled) return;
    dispatch({ type: "GENERATION_REQUESTED" });
    try {
      const confirmed = await confirmQuickCreateGeneration(proposalId);
      pollingFailuresRef.current = 0;
      dispatch({
        type: "GENERATION_CONFIRMED",
        projectId: confirmed.projectId,
        generationJobId: confirmed.generationJobId,
      });
    } catch (error) {
      dispatch({
        type: "GENERATION_FAILED",
        message:
          error instanceof Error
            ? error.message
            : "BrandForge could not start this creative.",
      });
    }
  }, [machine.session?.proposal?.id, resultsEnabled]);

  useEffect(() => {
    const session = machine.session;
    if (
      session?.state !== "GENERATING" ||
      !session.proposal?.id ||
      !session.projectId ||
      !session.generationJobId
    )
      return;
    let stopped = false;
    let running = false;
    const poll = async () => {
      if (running || stopped) return;
      running = true;
      try {
        const status = await pollQuickCreateGeneration({
          proposalId: session.proposal!.id,
          projectId: session.projectId!,
          generationJobId: session.generationJobId!,
        });
        if (stopped) return;
        pollingFailuresRef.current = 0;
        if (status.status === "READY")
          dispatch({ type: "GENERATION_READY", result: status.result });
        else if (status.status === "FAILED")
          dispatch({
            type: "GENERATION_FAILED",
            message: status.message,
          });
        else dispatch({ type: "GENERATION_STAGE", stage: status.stage });
      } catch (error) {
        pollingFailuresRef.current += 1;
        if (!stopped && pollingFailuresRef.current >= 3)
          dispatch({
            type: "GENERATION_FAILED",
            message:
              error instanceof Error
                ? error.message
                : "BrandForge lost contact with this generation. It may still be running in the background.",
          });
      } finally {
        running = false;
      }
    };
    void poll();
    const interval = window.setInterval(() => void poll(), 2_500);
    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, [
    machine.session?.generationJobId,
    machine.session?.projectId,
    machine.session?.proposal?.id,
    machine.session?.state,
  ]);

  const continueInBackground = useCallback(() => {
    dispatch({ type: "DISCARD" });
    restoreFocus();
  }, [restoreFocus]);

  const saveDraft = useCallback(async () => {
    const projectId = machine.session?.result?.projectId;
    if (!projectId) return;
    try {
      await saveQuickCreateDraft(projectId);
      dispatch({ type: "DISCARD" });
      restoreFocus();
    } catch (error) {
      dispatch({
        type: "RESULT_ACTION_FAILED",
        message:
          error instanceof Error
            ? error.message
            : "BrandForge could not save this draft.",
      });
    }
  }, [machine.session?.result?.projectId, restoreFocus]);

  const scheduleResult = useCallback(
    async (scheduledFor: string) => {
      const projectId = machine.session?.result?.projectId;
      if (!projectId) return;
      try {
        const scheduled = await scheduleQuickCreateResult({
          projectId,
          scheduledFor,
        });
        dispatch({
          type: "SCHEDULE_SUCCEEDED",
          scheduledFor: scheduled.scheduledFor,
          postStatus: scheduled.status,
        });
      } catch (error) {
        dispatch({
          type: "RESULT_ACTION_FAILED",
          message:
            error instanceof Error
              ? error.message
              : "BrandForge could not schedule this post.",
        });
      }
    },
    [machine.session?.result?.projectId],
  );

  const requestRevision = useCallback(
    async (revision: QuickCreateRevision) => {
      const session = machine.session;
      if (
        !followUpEnabled ||
        !session?.proposal?.id ||
        !session.result?.projectId
      )
        return;
      const stage =
        revision.kind === "REWRITE_COPY" || revision.kind === "CHANGE_CTA"
          ? "Updating your copy"
          : revision.kind === "CHANGE_IMAGE"
            ? "Changing your image"
            : revision.kind === "ANOTHER_DESIGN"
              ? "Trying another design"
              : "Applying your change";
      dispatch({ type: "REVISION_REQUESTED", stage });
      try {
        const queued = await reviseQuickCreateResult({
          proposalId: session.proposal.id,
          projectId: session.result.projectId,
          revision:
            revision.kind === "FOLLOW_UP"
              ? {
                  ...revision,
                  candidateAssetIds: session.assets.map((asset) => asset.id),
                }
              : revision,
        });
        pollingFailuresRef.current = 0;
        dispatch({
          type: "GENERATION_CONFIRMED",
          projectId: queued.projectId,
          generationJobId: queued.generationJobId,
        });
      } catch (error) {
        dispatch({
          type: "REVISION_FAILED",
          message:
            error instanceof Error
              ? error.message
              : "BrandForge could not apply that change.",
        });
      }
    },
    [followUpEnabled, machine.session],
  );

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
          resultsEnabled={resultsEnabled}
          followUpEnabled={followUpEnabled}
          onConfirmGeneration={confirmGeneration}
          onContinueInBackground={continueInBackground}
          onSaveDraft={saveDraft}
          onSchedule={scheduleResult}
          onRequestRevision={requestRevision}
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
