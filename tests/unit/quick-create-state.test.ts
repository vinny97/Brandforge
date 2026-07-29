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
});
