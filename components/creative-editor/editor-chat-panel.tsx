"use client";

import { useState } from "react";
import { Bot, Check, Send, Undo2 } from "lucide-react";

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
      className="rounded-2xl border border-[#e7e4dd] p-4"
    >
      <div className="flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-full bg-[#fff0eb] text-[#d84827]">
          <Bot size={17} aria-hidden="true" />
        </span>
        <div>
          <h2 id="ask-brandforge-heading" className="text-sm font-semibold">
            Ask BrandForge
          </h2>
          <p className="text-xs text-[#8a867d]">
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
          className="mt-4 max-h-72 space-y-3 overflow-y-auto"
        >
          {messages.map((message) => (
            <div
              key={message.id}
              className={
                message.role === "USER"
                  ? "ml-8 rounded-xl bg-[#1f1e1b] p-3 text-xs leading-5 text-white"
                  : "mr-3 rounded-xl bg-[#f5f3ee] p-3 text-xs leading-5 text-[#494641]"
              }
            >
              <p>{message.content}</p>
              {message.appliedCount ? (
                <p className="mt-2 font-semibold text-[#347341]">
                  Applied {message.appliedCount}{" "}
                  {message.appliedCount === 1 ? "change" : "changes"}
                </p>
              ) : null}
              {message.warnings?.map((warning) => (
                <p key={warning} className="mt-1 text-[#8d5d19]">
                  {warning}
                </p>
              ))}
              {message.needsConfirmation && message.instruction ? (
                <Button
                  type="button"
                  size="sm"
                  className="mt-2"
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
                    <Undo2 size={13} /> Undo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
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
                    <Check size={13} /> Keep changes
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {examples.map((example) => (
            <button
              type="button"
              key={example}
              disabled={!enabled || busy}
              onClick={() => setDraft(example)}
              className="rounded-full border border-[#e2ded5] px-2.5 py-1.5 text-left text-[10px] font-semibold text-[#6d6961] disabled:opacity-50"
            >
              {example}
            </button>
          ))}
        </div>
      )}

      <form
        className="mt-4"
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
          className="min-h-24 w-full resize-none rounded-xl border border-[#e4e1d9] bg-white p-3 text-sm placeholder:text-[#9b978f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] disabled:bg-[#f5f3ee]"
        />
        <Button
          type="submit"
          size="sm"
          disabled={!enabled || busy || !draft.trim()}
          className="mt-2 w-full"
        >
          <Send size={14} /> {busy ? "Working…" : "Apply change"}
        </Button>
      </form>
      <p className="mt-2 text-[10px] leading-4 text-[#8a867d]">
        Structured edits are free. Broader creative changes always ask first.
      </p>
    </section>
  );
}
