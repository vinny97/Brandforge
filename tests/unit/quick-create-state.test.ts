import { describe, expect, it } from "vitest";

import {
  initialQuickCreateMachine,
  quickCreateReducer,
} from "@/components/quick-create/quick-create-reducer";
import type { QuickCreateLaunchContext } from "@/components/quick-create/quick-create-types";

const launchContext: QuickCreateLaunchContext = {
  workspaceId: "11111111-1111-4111-8111-111111111111",
  source: "CALENDAR",
  initialPrompt: "Promote the summer menu",
  platform: "INSTAGRAM",
  suggestedDate: "2026-08-12T10:00:00.000Z",
  selectedAssetIds: ["asset-one"],
};

describe("Quick Create state machine", () => {
  it("preserves launch context when opening", () => {
    const machine = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: launchContext,
      sessionId: "session-one",
    });

    expect(machine.session).toMatchObject({
      id: "session-one",
      source: "CALENDAR",
      state: "DESCRIBE",
      prompt: "Promote the summer menu",
      platform: "INSTAGRAM",
      suggestedDate: "2026-08-12T10:00:00.000Z",
      selectedAssetIds: ["asset-one"],
    });
  });

  it("keeps prompt, format and selected media through close cancellation", () => {
    let machine = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: { ...launchContext, initialPrompt: "" },
      sessionId: "session-two",
    });
    machine = quickCreateReducer(machine, {
      type: "SET_PROMPT",
      prompt: "Launch our new booking service",
    });
    machine = quickCreateReducer(machine, {
      type: "SET_FORMAT",
      format: "CAROUSEL",
    });
    machine = quickCreateReducer(machine, {
      type: "TOGGLE_ASSET",
      assetId: "asset-two",
    });
    machine = quickCreateReducer(machine, { type: "REQUEST_CLOSE" });

    expect(machine.session?.state).toBe("CONFIRM_CLOSE");

    machine = quickCreateReducer(machine, { type: "CANCEL_CLOSE" });
    expect(machine.session).toMatchObject({
      state: "DESCRIBE",
      prompt: "Launch our new booking service",
      format: "CAROUSEL",
      selectedAssetIds: ["asset-one", "asset-two"],
    });
  });

  it("closes clean sessions immediately and dirty sessions only after discard", () => {
    let clean = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: {
        workspaceId: launchContext.workspaceId,
        source: "HEADER",
      },
      sessionId: "session-three",
    });
    clean = quickCreateReducer(clean, { type: "REQUEST_CLOSE" });
    expect(clean.session).toBeNull();

    let dirty = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: launchContext,
      sessionId: "session-four",
    });
    dirty = quickCreateReducer(dirty, { type: "REQUEST_CLOSE" });
    expect(dirty.session?.state).toBe("CONFIRM_CLOSE");
    dirty = quickCreateReducer(dirty, { type: "DISCARD" });
    expect(dirty).toEqual(initialQuickCreateMachine);
  });

  it("adds an uploaded asset to the library and current selection", () => {
    let machine = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: {
        workspaceId: launchContext.workspaceId,
        source: "HEADER",
      },
      sessionId: "session-five",
    });
    machine = quickCreateReducer(machine, {
      type: "ASSET_UPLOADED",
      asset: {
        id: "asset-uploaded",
        label: "Summer dish",
        url: "https://example.com/signed",
        source: "CUSTOMER_UPLOAD",
        width: 1200,
        height: 1500,
        isPreferred: false,
      },
    });

    expect(machine.session?.assets[0].id).toBe("asset-uploaded");
    expect(machine.session?.selectedAssetIds).toEqual(["asset-uploaded"]);
    expect(machine.session?.dirty).toBe(true);
  });

  it("moves through planning and preserves the confirmed proposal", () => {
    let machine = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: {
        workspaceId: launchContext.workspaceId,
        source: "HEADER",
        initialPrompt: "Launch our new service",
      },
      sessionId: "session-six",
    });
    machine = quickCreateReducer(machine, { type: "PLAN_REQUESTED" });
    expect(machine.session?.state).toBe("PLANNING");

    machine = quickCreateReducer(machine, {
      type: "PLAN_SUCCEEDED",
      proposal: {
        id: "proposal-one",
        expiresAt: "2026-07-30T12:00:00.000Z",
        interpretedGoal: "Announce something",
        platform: "INSTAGRAM",
        format: "IMAGE",
        outputFormat: "INSTAGRAM_PORTRAIT",
        dimensions: { width: 1080, height: 1350 },
        selectedAssetIds: ["asset-one"],
        recommendedAssetIds: ["asset-one", "asset-two"],
        productionStyle: "BRANDFORGE_DESIGN",
        creativeAngle: "A confident product launch",
        headlineDirection: "Meet the easier way to book",
        callToAction: "Book now",
        approvalRequired: true,
        estimatedCredits: 2,
        currentBalance: 20,
        warnings: [],
      },
    });

    expect(machine.session).toMatchObject({
      state: "PLAN_READY",
      selectedAssetIds: ["asset-one"],
      proposal: {
        id: "proposal-one",
        estimatedCredits: 2,
      },
    });
  });

  it("returns recoverably to Describe after a planning error", () => {
    let machine = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: launchContext,
      sessionId: "session-seven",
    });
    machine = quickCreateReducer(machine, { type: "PLAN_REQUESTED" });
    machine = quickCreateReducer(machine, {
      type: "PLAN_FAILED",
      message: "Planning failed safely.",
    });
    expect(machine.session).toMatchObject({
      state: "ERROR",
      prompt: launchContext.initialPrompt,
      errorMessage: "Planning failed safely.",
    });
    machine = quickCreateReducer(machine, { type: "BACK_TO_DESCRIBE" });
    expect(machine.session).toMatchObject({
      state: "DESCRIBE",
      prompt: launchContext.initialPrompt,
    });
  });

  it("moves from confirmed generation to a ready result without losing context", () => {
    let machine = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: launchContext,
      sessionId: "session-eight",
    });
    machine = quickCreateReducer(machine, { type: "GENERATION_REQUESTED" });
    machine = quickCreateReducer(machine, {
      type: "GENERATION_CONFIRMED",
      projectId: "project-one",
      generationJobId: "job-one",
    });
    machine = quickCreateReducer(machine, {
      type: "GENERATION_STAGE",
      stage: "Building your design",
    });
    expect(machine.session).toMatchObject({
      state: "GENERATING",
      projectId: "project-one",
      generationJobId: "job-one",
      generationStage: "Building your design",
      suggestedDate: launchContext.suggestedDate,
    });

    machine = quickCreateReducer(machine, {
      type: "GENERATION_READY",
      result: {
        projectId: "project-one",
        creativeVersionId: "version-one",
        versionNumber: 1,
        imageUrl: "https://example.com/creative",
        headline: "Summer starts here",
        supportingCopy: null,
        callToAction: "Book now",
        caption: "Our summer menu is ready.",
        hashtags: ["#SummerMenu"],
        postId: "post-one",
        postStatus: "DRAFT",
      },
    });
    expect(machine.session).toMatchObject({
      state: "RESULT_READY",
      result: {
        projectId: "project-one",
        postStatus: "DRAFT",
      },
    });
  });

  it("updates the result in place after scheduling", () => {
    let machine = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: launchContext,
      sessionId: "session-nine",
    });
    machine = quickCreateReducer(machine, {
      type: "GENERATION_READY",
      result: {
        projectId: "project-two",
        creativeVersionId: "version-two",
        versionNumber: 1,
        imageUrl: "https://example.com/creative",
        headline: "A new post",
        supportingCopy: null,
        callToAction: "Learn more",
        caption: "Caption",
        hashtags: [],
        postStatus: "DRAFT",
      },
    });
    machine = quickCreateReducer(machine, {
      type: "SCHEDULE_SUCCEEDED",
      scheduledFor: "2026-08-12T09:00:00.000Z",
      postStatus: "NEEDS_APPROVAL",
    });
    expect(machine.session?.result).toMatchObject({
      scheduledFor: "2026-08-12T09:00:00.000Z",
      postStatus: "NEEDS_APPROVAL",
    });
  });

  it("returns to the existing result when a surgical revision cannot start", () => {
    let machine = quickCreateReducer(initialQuickCreateMachine, {
      type: "OPEN",
      context: launchContext,
      sessionId: "session-revision",
    });
    machine = quickCreateReducer(machine, {
      type: "GENERATION_READY",
      result: {
        projectId: "project-revision",
        creativeVersionId: "version-revision",
        versionNumber: 1,
        imageUrl: "https://example.com/creative",
        headline: "Original headline",
        supportingCopy: null,
        callToAction: "Learn more",
        caption: "Original caption",
        hashtags: [],
      },
    });
    machine = quickCreateReducer(machine, {
      type: "REVISION_REQUESTED",
      stage: "Trying another design",
    });
    expect(machine.session).toMatchObject({
      state: "GENERATING",
      generationStage: "Trying another design",
      result: { headline: "Original headline" },
    });
    machine = quickCreateReducer(machine, {
      type: "REVISION_FAILED",
      message: "No alternative design is available.",
    });
    expect(machine.session).toMatchObject({
      state: "RESULT_READY",
      result: { headline: "Original headline" },
      resultActionError: "No alternative design is available.",
    });
  });
});
