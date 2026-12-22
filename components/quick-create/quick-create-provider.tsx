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
  recordQuickCreateEvent,
  reviseQuickCreateResult,
  saveQuickCreateDraft,
  scheduleQuickCreateResult,
  selectQuickCreateConcept,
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
import { getUserErrorMessage } from "@/lib/errors/get-user-error-message";
import { toast, toastError } from "@/lib/notifications/toast";

type QuickCreateRevision =
  | QuickCreateStructuredRevision
  | { kind: "FOLLOW_UP"; command: string };

type QuickCreateTelemetryEvent =
  | "QUICK_CREATE_OPENED"
  | "QUICK_CREATE_REOPENED"
  | "QUICK_CREATE_CLOSED"
  | "QUICK_CREATE_ABANDONED"
  | "QUICK_CREATE_CONTINUED_IN_BACKGROUND"
  | "QUICK_CREATE_UPLOAD_FAILED"
  | "QUICK_CREATE_PLAN_FAILED"
  | "QUICK_CREATE_GENERATION_FAILED"
  | "QUICK_CREATE_RESULT_READY"
  | "QUICK_CREATE_RECOMMENDATION_OVERRIDDEN"
  | "QUICK_CREATE_COMPARE_THREE_REQUESTED"
  | "QUICK_CREATE_CONCEPT_SELECTED";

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
  isAdmin = false,
  children,
}: {
  enabled: boolean;
  inlineMediaEnabled: boolean;
  proposalEnabled: boolean;
  resultsEnabled: boolean;
  followUpEnabled: boolean;
  workspaceId?: string;
  isAdmin?: boolean;
  children: ReactNode;
}) {
  const [machine, dispatch] = useReducer(
    quickCreateReducer,
    initialQuickCreateMachine,
  );
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const pollingFailuresRef = useRef(0);
  const createPostRunningRef = useRef(false);
  const lastClosedAtRef = useRef<number | null>(null);
  const trackedResultsRef = useRef(new Set<string>());

  const track = useCallback(
    (
      eventType: QuickCreateTelemetryEvent,
      metadata: Record<string, string | number | boolean | null> = {},
      eventWorkspaceId = workspaceId,
    ) => {
      if (!eventWorkspaceId) return;
      void recordQuickCreateEvent({
        workspaceId: eventWorkspaceId,
        eventType,
        metadata,
      }).catch(() => {
        // Product analytics must never interrupt the customer journey.
      });
    },
    [workspaceId],
  );

  const loadMedia = useCallback(
    async (context: {
      workspaceId: string;
      prompt: string;
      format:
        | "AUTO"
        | "IMAGE"
        | "CAROUSEL"
        | "SLIDESHOW"
        | "REEL"
        | "UPLOAD_VIDEO";
    }) => {
      if (!inlineMediaEnabled) return;
      dispatch({ type: "MEDIA_LOADING" });
      try {
        const media = await loadQuickCreateMedia(context);
        dispatch({
          type: "MEDIA_LOADED",
          assets: media.assets,
          recommendedAssetIds: media.recommendedAssetIds,
          brandIdentity: media.brandIdentity,
        });
      } catch (error) {
        toastError(error, "quick-create-media");
        dispatch({
          type: "MEDIA_FAILED",
          message: getUserErrorMessage(error),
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
      track("QUICK_CREATE_OPENED", { source: safeContext.source }, workspaceId);
      if (
        lastClosedAtRef.current &&
        Date.now() - lastClosedAtRef.current < 30 * 60 * 1000
      )
        track(
          "QUICK_CREATE_REOPENED",
          { source: safeContext.source },
          workspaceId,
        );
      void loadMedia({
        workspaceId,
        prompt: safeContext.initialPrompt ?? "",
        format: "AUTO",
      });
    },
    [enabled, loadMedia, track, workspaceId],
  );

  const restoreFocus = useCallback(() => {
    window.setTimeout(() => returnFocusRef.current?.focus(), 0);
  }, []);

  const requestClose = useCallback(() => {
    const dirty = machine.session?.dirty;
    if (!dirty && machine.session) {
      track("QUICK_CREATE_CLOSED", {
        state: machine.session.state,
        outcome: "EMPTY",
      });
      lastClosedAtRef.current = Date.now();
    }
    dispatch({ type: "REQUEST_CLOSE" });
    if (!dirty) restoreFocus();
  }, [machine.session, restoreFocus, track]);

  const discard = useCallback(() => {
    if (machine.session)
      track(
        machine.session.state === "RESULT_READY"
          ? "QUICK_CREATE_CLOSED"
          : "QUICK_CREATE_ABANDONED",
        {
          state: machine.session.state,
          had_plan: Boolean(machine.session.proposal),
          had_result: Boolean(machine.session.result),
        },
      );
    lastClosedAtRef.current = Date.now();
    dispatch({ type: "DISCARD" });
    restoreFocus();
  }, [machine.session, restoreFocus, track]);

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

  const uploadFailed = useCallback(
    (message: string) => {
      track("QUICK_CREATE_UPLOAD_FAILED", {
        reason: message.slice(0, 120),
      });
    },
    [track],
  );

  const confirmGeneration = useCallback(async () => {
    const proposal = machine.session?.proposal;
    const proposalId = proposal?.id;
    if (!proposalId || !resultsEnabled) return;
    dispatch({ type: "GENERATION_REQUESTED" });
    try {
      if (proposal.selectedConceptId && proposal.compareThreeConcepts) {
        await selectQuickCreateConcept({
          proposalId,
          conceptId: proposal.selectedConceptId,
        });
        track("QUICK_CREATE_CONCEPT_SELECTED", {
          concept_id: proposal.selectedConceptId,
        });
      }
      const confirmed = await toast
        .promise(confirmQuickCreateGeneration(proposalId), {
          id: "quick-create-generation",
          loading: "Starting your creative…",
          success: "Your creative is being generated.",
          error: (error) => {
            console.error("BrandForge quick-create generation failed", error);
            return getUserErrorMessage(error);
          },
        })
        .unwrap();
      pollingFailuresRef.current = 0;
      dispatch({
        type: "GENERATION_CONFIRMED",
        projectId: confirmed.projectId,
        generationJobId: confirmed.generationJobId,
      });
    } catch (error) {
      track("QUICK_CREATE_GENERATION_FAILED", {
        phase: "QUEUE",
      });
      dispatch({
        type: "GENERATION_FAILED",
        message: getUserErrorMessage(error),
      });
    }
  }, [machine.session?.proposal, resultsEnabled, track]);

  const createPost = useCallback(
    async (options?: { compareThreeConcepts?: boolean }) => {
      const session = machine.session;
      if (
        !session ||
        !proposalEnabled ||
        !resultsEnabled ||
        createPostRunningRef.current ||
        session.prompt.trim().length < 3
      )
        return;
      createPostRunningRef.current = true;
      const compareThree = Boolean(options?.compareThreeConcepts);
      dispatch({ type: "PLAN_REQUESTED" });
      const selectedRecommendation =
        session.selectedAssetIds.length === 0 ||
        session.selectedAssetIds.every((id) =>
          session.recommendedAssetIds.includes(id),
        );
      if (
        session.format !== "AUTO" ||
        !selectedRecommendation ||
        session.visualPreferenceOverride !== "workspace_default"
      )
        track("QUICK_CREATE_RECOMMENDATION_OVERRIDDEN", {
          format_overridden: session.format !== "AUTO",
          media_overridden: !selectedRecommendation,
          visual_preference_overridden:
            session.visualPreferenceOverride !== "workspace_default",
        });
      let proposalCreated = false;
      try {
        const proposal = await planQuickCreate({
          workspaceId: session.workspaceId,
          source: session.source,
          prompt: session.prompt,
          platform: session.platform,
          format: session.format,
          visualPreferenceOverride: session.visualPreferenceOverride,
          selectedAssetIds: session.selectedAssetIds,
          compareThreeConcepts: compareThree,
          ...(isAdmin
            ? {
                adminImageModel: session.adminImageModel ?? "auto",
                adminVideoModel: session.adminVideoModel ?? "auto",
              }
            : {}),
          context: {
            campaignId: session.campaignId,
            campaignItemId: session.campaignItemId,
            ideaId: session.ideaId,
            opportunityId: session.opportunityId,
            suggestedDate: session.suggestedDate,
            productOrServiceId: session.productOrServiceId,
            creativePatternId: session.creativePatternId,
            ...(session.slideshowTemplateId
              ? { slideshowTemplateId: session.slideshowTemplateId }
              : {}),
            ...(session.slideshowVisualMode
              ? { slideshowVisualMode: session.slideshowVisualMode }
              : {}),
          },
        });
        proposalCreated = true;
        dispatch({ type: "PLAN_SUCCEEDED", proposal });
        const needsConceptChoice =
          compareThree &&
          Array.isArray(proposal.concepts) &&
          proposal.concepts.length > 1;
        if (needsConceptChoice) {
          track("QUICK_CREATE_COMPARE_THREE_REQUESTED", {
            concept_count: proposal.concepts?.length ?? 0,
          });
          createPostRunningRef.current = false;
          return;
        }
        dispatch({ type: "GENERATION_REQUESTED" });
        const confirmed = await confirmQuickCreateGeneration(proposal.id);
        pollingFailuresRef.current = 0;
        dispatch({
          type: "GENERATION_CONFIRMED",
          projectId: confirmed.projectId,
          generationJobId: confirmed.generationJobId,
        });
        createPostRunningRef.current = false;
      } catch (error) {
        createPostRunningRef.current = false;
        track(
          !proposalCreated
            ? "QUICK_CREATE_PLAN_FAILED"
            : "QUICK_CREATE_GENERATION_FAILED",
          { phase: proposalCreated ? "QUEUE" : "PLAN" },
        );
        dispatch({
          type: proposalCreated ? "GENERATION_FAILED" : "PLAN_FAILED",
          message: getUserErrorMessage(error),
        });
        toastError(error, "quick-create-generation");
      }
    },
    [machine.session, proposalEnabled, resultsEnabled, track],
  );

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
        if (status.status === "READY") {
          if (!trackedResultsRef.current.has(status.result.creativeVersionId)) {
            trackedResultsRef.current.add(status.result.creativeVersionId);
            track("QUICK_CREATE_RESULT_READY", {
              elapsed_ms: Math.max(
                0,
                Date.now() - new Date(session.openedAt).getTime(),
              ),
              version_number: status.result.versionNumber,
              source: session.source,
            });
          }
          dispatch({ type: "GENERATION_READY", result: status.result });
          toast.success("Your post is ready.", { id: "quick-create-ready" });
        } else if (status.status === "FAILED") {
          track("QUICK_CREATE_GENERATION_FAILED", {
            phase: "WORKER",
          });
          dispatch({
            type: "GENERATION_FAILED",
            message: getUserErrorMessage(status.message),
          });
          toastError(status.message, "quick-create-generation");
        } else dispatch({ type: "GENERATION_STAGE", stage: status.stage });
      } catch (error) {
        pollingFailuresRef.current += 1;
        if (!stopped && pollingFailuresRef.current >= 3) {
          track("QUICK_CREATE_GENERATION_FAILED", {
            phase: "POLLING",
          });
          dispatch({
            type: "GENERATION_FAILED",
            message: getUserErrorMessage(error),
          });
          toastError(error, "quick-create-generation");
        }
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
    machine.session?.openedAt,
    machine.session?.projectId,
    machine.session?.proposal?.id,
    machine.session?.source,
    machine.session?.state,
    track,
  ]);

  const continueInBackground = useCallback(() => {
    if (machine.session)
      track("QUICK_CREATE_CONTINUED_IN_BACKGROUND", {
        state: machine.session.state,
      });
    lastClosedAtRef.current = Date.now();
    dispatch({ type: "DISCARD" });
    restoreFocus();
  }, [machine.session, restoreFocus, track]);

  const saveDraft = useCallback(async () => {
    const projectId = machine.session?.result?.projectId;
    if (!projectId) return;
    try {
      await toast
        .promise(saveQuickCreateDraft(projectId), {
          id: "quick-create-save-draft",
          loading: "Saving your draft…",
          success: "Draft saved.",
          error: (error) => {
            console.error("BrandForge quick-create draft save failed", error);
            return getUserErrorMessage(error);
          },
        })
        .unwrap();
      track("QUICK_CREATE_CLOSED", {
        state: "RESULT_READY",
        outcome: "SAVED",
      });
      lastClosedAtRef.current = Date.now();
      dispatch({ type: "DISCARD" });
      restoreFocus();
    } catch (error) {
      dispatch({
        type: "RESULT_ACTION_FAILED",
        message: getUserErrorMessage(error),
      });
    }
  }, [machine.session?.result?.projectId, restoreFocus, track]);

  const scheduleResult = useCallback(
    async (scheduledFor: string) => {
      const projectId = machine.session?.result?.projectId;
      if (!projectId) return;
      try {
        const scheduled = await toast
          .promise(scheduleQuickCreateResult({ projectId, scheduledFor }), {
            id: "quick-create-schedule",
            loading: "Scheduling your post…",
            success: "Post scheduled.",
            error: (error) => {
              console.error("BrandForge quick-create scheduling failed", error);
              return getUserErrorMessage(error);
            },
          })
          .unwrap();
        dispatch({
          type: "SCHEDULE_SUCCEEDED",
          scheduledFor: scheduled.scheduledFor,
          postStatus: scheduled.status,
        });
      } catch (error) {
        dispatch({
          type: "RESULT_ACTION_FAILED",
          message: getUserErrorMessage(error),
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
        const queued = await toast
          .promise(
            reviseQuickCreateResult({
              proposalId: session.proposal.id,
              projectId: session.result.projectId,
              revision:
                revision.kind === "FOLLOW_UP"
                  ? {
                      ...revision,
                      candidateAssetIds: session.assets.map(
                        (asset) => asset.id,
                      ),
                    }
                  : revision,
            }),
            {
              id: "quick-create-revision",
              loading: "Updating your post…",
              success: "Your update is being generated.",
              error: (error) => {
                console.error("BrandForge quick-create revision failed", error);
                return getUserErrorMessage(error);
              },
            },
          )
          .unwrap();
        pollingFailuresRef.current = 0;
        dispatch({
          type: "GENERATION_CONFIRMED",
          projectId: queued.projectId,
          generationJobId: queued.generationJobId,
        });
      } catch (error) {
        dispatch({
          type: "REVISION_FAILED",
          message: getUserErrorMessage(error),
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
          isAdmin={isAdmin}
          dispatch={dispatch}
          onRequestClose={requestClose}
          onDiscard={discard}
          onCancelClose={() => dispatch({ type: "CANCEL_CLOSE" })}
          onRetryMedia={retryMedia}
          onAssetUploaded={assetUploaded}
          onUploadFailed={uploadFailed}
          proposalEnabled={proposalEnabled}
          onCreatePost={createPost}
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
