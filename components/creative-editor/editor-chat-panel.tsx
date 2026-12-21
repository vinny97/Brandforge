"use client";

import { useState } from "react";
import {
  ArrowCounterClockwise,
  ChatTeardropText,
  Check,
  PaperPlaneTilt,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { getUserErrorMessage } from "@/lib/errors/get-user-error-message";
import { toastError } from "@/lib/notifications/toast";
import type { CreativeEditorConversationTurn } from "@/lib/creative-editor/chat-contracts";

export type EditorChatResponse = {
  plan: {
    intent: string;
    operations: unknown[];
    requiresConfirmation: boolean;
    estimatedCredits: number;
    clarificationQuestion?: string;
    responseMessage: string;
    warnings: string[];
  };
  applied: boolean;
};

type Message = CreativeEditorConversationTurn & {
  id: string;
  warnings?: string[];
  appliedCount?: number;
  needsConfirmation?: boolean;
  instruction?: string;
  kept?: boolean;
};

const examples = [
  "Make the headline shorter",
  "Move the logo higher",
  "Make the product bigger",
  "Hide the supporting text",
  "Centre the headline",
];

export function EditorChatPanel({
  enabled,
  statusText,
  busy,
  onInstruction,
  onUndo,
}: {
  enabled: boolean;
  statusText?: string;
  busy: boolean;
  onInstruction: (
    instruction: string,
    conversation: CreativeEditorConversationTurn[],
    confirmed: boolean,
  ) => Promise<EditorChatResponse>;
  onUndo: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);

  async function submit(instruction: string, confirmed = false) {
    const clean = instruction.trim();
    if (!clean || busy) return;
    const conversation = messages.slice(-8).map(({ role, content }) => ({
      role,
      content,
    }));
    if (!confirmed)
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "USER",
          content: clean,
        },
      ]);
    setDraft("");
    try {
      const result = await onInstruction(clean, conversation, confirmed);
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "ASSISTANT",
          content:
            result.plan.clarificationQuestion ?? result.plan.responseMessage,
          warnings: result.plan.warnings,
          appliedCount: result.applied
            ? result.plan.operations.length
            : undefined,
          needsConfirmation: result.plan.requiresConfirmation && !confirmed,
          instruction: clean,
        },
      ]);
    } catch (error) {
      toastError(error, "creative-editor-chat");
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "ASSISTANT",
          content: getUserErrorMessage(error),
        },
      ]);
    }
  }

  return (
    <section
      aria-labelledby="ask-brandforge-heading"
      className="rounded-xl border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-3.5"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#EA5837]/20 bg-[#FFF3EF] text-[#EA5837]">
          <ChatTeardropText size={17} weight="duotone" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2
            id="ask-brandforge-heading"
            className="text-sm font-semibold tracking-[-0.01em] text-[#18181B]"
          >
            Ask BrandForge
          </h2>
          <p className="text-xs text-[#71717A]">
            {statusText ??
              (enabled
                ? "Describe a precise design change"
                : "AI editing is off")}
          </p>
        </div>
      </div>

      {messages.length ? (
        <div
          aria-live="polite"
          className="mt-4 max-h-72 space-y-2.5 overflow-y-auto"
        >
          {messages.map((message) => (
            <div
              key={message.id}
              className={
                message.role === "USER"
                  ? "ml-6 rounded-xl bg-[#18181B] p-3 text-xs leading-5 text-white"
                  : "mr-2 rounded-xl border border-[rgba(24,24,27,0.09)] bg-white p-3 text-xs leading-5 text-[#18181B]"
              }
            >
              <p>{message.content}</p>
              {message.appliedCount ? (
                <p className="mt-2 font-semibold text-[#15803D] tabular-nums">
                  Applied {message.appliedCount}{" "}
                  {message.appliedCount === 1 ? "change" : "changes"}
                </p>
              ) : null}
              {message.warnings?.map((warning) => (
                <p key={warning} className="mt-1 text-[#B45309]">
                  {warning}
                </p>
              ))}
              {message.needsConfirmation && message.instruction ? (
                <Button
                  type="button"
                  size="sm"
                  className="mt-2 h-8 rounded-lg bg-[#EA5837] px-3 text-xs font-semibold text-white hover:bg-[#D44828]"
                  disabled={busy}
                  onClick={() => void submit(message.instruction!, true)}
                >
                  Confirm
                </Button>
              ) : null}
              {message.appliedCount && !message.kept ? (
                <div className="mt-2 flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 rounded-md px-2 text-xs text-[#52525B] hover:bg-[#F3F1EC] hover:text-[#18181B]"
                    onClick={() => {
                      onUndo();
                      setMessages((current) =>
                        current.map((item) =>
                          item.id === message.id
                            ? { ...item, kept: true }
                            : item,
                        ),
                      );
                    }}
                  >
                    <ArrowCounterClockwise size={13} weight="regular" /> Undo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 rounded-md px-2 text-xs text-[#52525B] hover:bg-[#F3F1EC] hover:text-[#18181B]"
                    onClick={() =>
                      setMessages((current) =>
                        current.map((item) =>
                          item.id === message.id
                            ? { ...item, kept: true }
                            : item,
                        ),
                      )
                    }
                  >
                    <Check size={13} weight="bold" /> Keep changes
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {examples.map((example) => (
            <button
              type="button"
              key={example}
              disabled={!enabled || busy}
              onClick={() => setDraft(example)}
              className="rounded-lg border border-[rgba(24,24,27,0.09)] bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-[#52525B] transition-colors hover:border-[rgba(24,24,27,0.18)] hover:text-[#18181B] disabled:opacity-50"
            >
              {example}
            </button>
          ))}
        </div>
      )}

      <form
        className="mt-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(draft);
        }}
      >
        <textarea
          value={draft}
          disabled={!enabled || busy}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="Ask BrandForge"
          placeholder="Describe what you want to change…"
          className="min-h-24 w-full resize-none rounded-lg border border-[rgba(24,24,27,0.12)] bg-white p-3 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837] disabled:bg-[#F3F1EC]"
        />
        <Button
          type="submit"
          size="sm"
          disabled={!enabled || busy || !draft.trim()}
          className="mt-2 h-9 w-full rounded-lg bg-[#EA5837] text-xs font-semibold text-white hover:bg-[#D44828] disabled:bg-[#18181B]/10 disabled:text-[#71717A] disabled:opacity-100"
        >
          <PaperPlaneTilt size={14} weight="regular" />{" "}
          {busy ? "Working…" : "Apply change"}
        </Button>
      </form>
      <p className="mt-2 text-[11px] leading-4 text-[#71717A]">
        Structured edits are free. Broader creative changes always ask first.
      </p>
    </section>
  );
}
