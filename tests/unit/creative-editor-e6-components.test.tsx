// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EditorChatPanel } from "@/components/creative-editor/editor-chat-panel";
import { MobileEditorTabs } from "@/components/creative-editor/mobile-editor-tabs";

afterEach(cleanup);

describe("E6 editor chat panel", () => {
  it("applies a concise instruction and offers grouped undo or keep", async () => {
    const onInstruction = vi.fn(async () => ({
      plan: {
        intent: "STRUCTURED_EDIT",
        operations: [{ type: "MOVE_LAYER" }],
        requiresConfirmation: false,
        estimatedCredits: 0,
        responseMessage: "Moved the product higher.",
        warnings: [],
      },
      applied: true,
    }));
    const onUndo = vi.fn();
    render(
      <EditorChatPanel
        enabled
        busy={false}
        onInstruction={onInstruction}
        onUndo={onUndo}
      />,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Ask BrandForge" }), {
      target: { value: "Move the product higher" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply change" }));
    expect(await screen.findByText("Moved the product higher.")).toBeVisible();
    expect(screen.getByText("Applied 1 change")).toBeVisible();
    expect(screen.getByRole("button", { name: /Keep changes/ })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Undo/ }));
    expect(onUndo).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /Keep changes/ }),
      ).not.toBeInTheDocument(),
    );
  });

  it("shows clarification and confirmation without claiming an applied edit", async () => {
    const onInstruction = vi.fn(
      async (_instruction, _conversation, confirmed) => ({
        plan: {
          intent: "REGENERATE_CREATIVE",
          operations: [],
          requiresConfirmation: !confirmed,
          estimatedCredits: 1,
          clarificationQuestion: confirmed ? undefined : undefined,
          responseMessage: confirmed
            ? "No design changes were applied."
            : "Confirm before continuing.",
          warnings: ["The current design remains unchanged."],
        },
        applied: false,
      }),
    );
    render(
      <EditorChatPanel
        enabled
        busy={false}
        onInstruction={onInstruction}
        onUndo={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Ask BrandForge" }), {
      target: { value: "Regenerate the design" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply change" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    expect(
      await screen.findByText("No design changes were applied."),
    ).toBeVisible();
    expect(screen.queryByText(/Applied \d/)).not.toBeInTheDocument();
  });

  it("supports the existing mobile Ask tab", () => {
    const onChange = vi.fn();
    render(<MobileEditorTabs active={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(onChange).toHaveBeenCalledWith("ASK");
  });
});
