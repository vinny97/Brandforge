"use client";

import { useState } from "react";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { BrandKnowledge } from "@/lib/brand-knowledge/types";
import {
  businessTypes,
  daysOfWeek,
  goalTypes,
} from "@/lib/brand-knowledge/types";
import { ContextHubSettings } from "@/components/context-hub/context-settings";

const label = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");

export function PrioritySelector({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <select
      aria-label="Priority"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value))}
      className="h-10 rounded-xl border border-[#d9d7d0] bg-white px-3 text-sm"
    >
      {[5, 4, 3, 2, 1].map((priority) => (
        <option key={priority} value={priority}>
          Priority {priority}
        </option>
      ))}
    </select>
  );
}

export function BusinessTypeSelector({
  value,
  onChange,
  disabled,
}: {
  value: string | null;
  onChange: (value: (typeof businessTypes)[number]) => void;
  disabled?: boolean;
}) {
  return (
    <select
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) =>
        onChange(event.target.value as (typeof businessTypes)[number])
      }
      className="h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4"
    >
      <option value="" disabled>
        Select a business type
      </option>
      {businessTypes.map((type) => (
        <option key={type} value={type}>
          {label(type)}
        </option>
      ))}
    </select>
  );
}

export function TagPicker({
  values,
  onChange,
  disabled,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <Input
      value={values.join(", ")}
      disabled={disabled}
      placeholder="Football, Cocktails, Family friendly"
      onChange={(event) =>
        onChange(
          event.target.value
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
        )
      }
    />
  );
}

export function GoalCards({
  goals,
  onChange,
  disabled,
}: {
  goals: BrandKnowledge["goals"];
  onChange: (goals: BrandKnowledge["goals"]) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {goalTypes.map((goalType) => {
        const goal = goals.find((item) => item.goalType === goalType);
        return (
          <label
            key={goalType}
            className="flex items-center gap-3 rounded-2xl border border-[#e2dfd7] bg-white p-4"
          >
            <input
              type="checkbox"
              disabled={disabled}
              checked={Boolean(goal)}
              className="size-4 accent-[#171716]"
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...goals, { goalType, priority: 3 }]
                    : goals.filter((item) => item.goalType !== goalType),
                )
              }
            />
            <span className="min-w-0 flex-1 text-sm font-semibold">
              {label(goalType)}
            </span>
            {goal && (
              <PrioritySelector
                value={goal.priority}
                disabled={disabled}
                onChange={(priority) =>
                  onChange(
                    goals.map((item) =>
                      item.goalType === goalType ? { ...item, priority } : item,
                    ),
                  )
                }
              />
            )}
          </label>
        );
      })}
    </div>
  );
}

export function SeasonPicker({
  startMonth,
  endMonth,
  onChange,
  disabled,
}: {
  startMonth: number;
  endMonth: number;
  onChange: (range: { startMonth: number; endMonth: number }) => void;
  disabled?: boolean;
}) {
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  return (
    <div className="flex gap-2">
      {(["startMonth", "endMonth"] as const).map((field) => (
        <select
          key={field}
          value={field === "startMonth" ? startMonth : endMonth}
          disabled={disabled}
          aria-label={field === "startMonth" ? "Start month" : "End month"}
          onChange={(event) =>
            onChange({
              startMonth,
              endMonth,
              [field]: Number(event.target.value),
            })
          }
          className="h-10 min-w-0 flex-1 rounded-xl border border-[#d9d7d0] bg-white px-2 text-sm"
        >
          {months.map((month, index) => (
            <option key={month} value={index + 1}>
              {month}
            </option>
          ))}
        </select>
      ))}
    </div>
  );
}

export function OperatingHoursEditor({
  hours,
  onChange,
  disabled,
}: {
  hours: BrandKnowledge["operatingHours"];
  onChange: (hours: BrandKnowledge["operatingHours"]) => void;
  disabled?: boolean;
}) {
  const rows = daysOfWeek.map(
    (dayOfWeek) =>
      hours.find((item) => item.dayOfWeek === dayOfWeek) ?? {
        dayOfWeek,
        opensAt: "09:00",
        closesAt: "17:00",
        closed: true,
        servicePeriods: [],
      },
  );
  const update = (
    day: (typeof daysOfWeek)[number],
    values: Partial<(typeof rows)[number]>,
  ) =>
    onChange(
      rows.map((row) => (row.dayOfWeek === day ? { ...row, ...values } : row)),
    );
  return (
    <div className="grid gap-3">
      {rows.map((row) => (
        <div
          key={row.dayOfWeek}
          className="grid items-center gap-3 rounded-2xl border border-[#e2dfd7] bg-white p-4 sm:grid-cols-[120px_90px_1fr]"
        >
          <strong className="text-sm">{label(row.dayOfWeek)}</strong>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={row.closed}
              disabled={disabled}
              onChange={(event) =>
                update(row.dayOfWeek, { closed: event.target.checked })
              }
            />
            Closed
          </label>
          <div className="flex items-center gap-2">
            <Input
              type="time"
              value={row.opensAt ?? ""}
              disabled={disabled || row.closed}
              onChange={(event) =>
                update(row.dayOfWeek, { opensAt: event.target.value })
              }
            />
            <span className="text-[#77736b]">to</span>
            <Input
              type="time"
              value={row.closesAt ?? ""}
              disabled={disabled || row.closed}
              onChange={(event) =>
                update(row.dayOfWeek, { closesAt: event.target.value })
              }
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function KnowledgeEditor({
  initialKnowledge,
  canEdit,
  contextHubEnabled = false,
}: {
  initialKnowledge: BrandKnowledge;
  canEdit: boolean;
  contextHubEnabled?: boolean;
}) {
  const [knowledge, setKnowledge] = useState(initialKnowledge);
  const [contextDraft, setContextDraft] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const update = <K extends keyof BrandKnowledge>(
    key: K,
    value: BrandKnowledge[K],
  ) => setKnowledge((current) => ({ ...current, [key]: value }));
  const save = async () => {
    setStatus("saving");
    const response = await fetch("/api/brand", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessProfile: knowledge.businessProfile,
        goals: knowledge.goals,
        contextPreferences: knowledge.contextPreferences,
        primaryLocation: knowledge.primaryLocation,
        sportsInterests: knowledge.sportsInterests,
        seasonalProducts: knowledge.seasonalProducts,
        operatingHours: knowledge.operatingHours,
      }),
    });
    if (!response.ok) {
      setStatus("error");
      return;
    }
    const result = (await response.json()) as { knowledge: BrandKnowledge };
    setKnowledge(result.knowledge);
    setStatus("saved");
  };
  return (
    <div className="grid gap-6">
      {!canEdit && (
        <p className="rounded-2xl bg-[#fff6df] px-5 py-4 text-sm text-[#72520a]">
          Your workspace role has read-only access to Brand Knowledge.
        </p>
      )}
      <KnowledgeSection
        title="Business"
        description="Typed business identity and useful industry signals."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-semibold">
            Business type
            <BusinessTypeSelector
              value={knowledge.businessProfile.businessType}
              disabled={!canEdit}
              onChange={(businessType) =>
                update("businessProfile", {
                  ...knowledge.businessProfile,
                  businessType,
                })
              }
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Industry tags
            <TagPicker
              values={knowledge.businessProfile.industryTags}
              disabled={!canEdit}
              onChange={(industryTags) =>
                update("businessProfile", {
                  ...knowledge.businessProfile,
                  industryTags,
                })
              }
            />
          </label>
        </div>
      </KnowledgeSection>

      {contextHubEnabled && (
        <KnowledgeSection
          title="Local events"
          description="Add only events your business is actually involved in, and link each one to a product or service."
        >
          <div className="grid gap-3">
            {knowledge.localEvents.map((event, index) => (
              <div
                key={`${event.name}-${index}`}
                className="grid gap-3 rounded-2xl border border-[#e2dfd7] bg-white p-4 lg:grid-cols-[1fr_1.2fr_1fr_auto]"
              >
                <Input
                  value={event.name}
                  disabled={!canEdit}
                  aria-label="Local event name"
                  onChange={(input) =>
                    update(
                      "localEvents",
                      knowledge.localEvents.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, name: input.target.value }
                          : item,
                      ),
                    )
                  }
                />
                <Input
                  type="datetime-local"
                  value={event.startsAt.slice(0, 16)}
                  disabled={!canEdit}
                  aria-label="Local event time"
                  onChange={(input) => {
                    const next = new Date(input.target.value);
                    if (Number.isNaN(next.getTime())) return;
                    update(
                      "localEvents",
                      knowledge.localEvents.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, startsAt: next.toISOString() }
                          : item,
                      ),
                    );
                  }}
                />
                <select
                  value={event.productOrServiceId ?? ""}
                  disabled={!canEdit}
                  aria-label="Product or service supported by this event"
                  onChange={(input) =>
                    update(
                      "localEvents",
                      knowledge.localEvents.map((item, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...item,
                              productOrServiceId: input.target.value || null,
                            }
                          : item,
                      ),
                    )
                  }
                  className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-3 text-sm"
                >
                  <option value="">Choose product or service</option>
                  {[...knowledge.products, ...knowledge.services].map((item) => (
                    <option key={String(item.id)} value={String(item.id)}>
                      {String(item.name)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!canEdit}
                  aria-label={`Remove ${event.name}`}
                  onClick={() =>
                    update(
                      "localEvents",
                      knowledge.localEvents.filter((_, itemIndex) => itemIndex !== index),
                    )
                  }
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              disabled={!canEdit || ![...knowledge.products, ...knowledge.services].length}
              onClick={() => {
                const offering = [...knowledge.products, ...knowledge.services][0];
                update("localEvents", [
                  ...knowledge.localEvents,
                  {
                    name: "New local event",
                    description: null,
                    startsAt: new Date().toISOString(),
                    endsAt: null,
                    productOrServiceId: String(offering.id),
                    campaignId: null,
                    active: true,
                  },
                ]);
              }}
            >
              <Plus size={16} /> Add local event
            </Button>
          </div>
        </KnowledgeSection>
      )}

      <KnowledgeSection
        title="Goals"
        description="Select at least one outcome and rank its importance."
      >
        <GoalCards
          goals={knowledge.goals}
          disabled={!canEdit}
          onChange={(goals) => update("goals", goals)}
        />
      </KnowledgeSection>

      <KnowledgeSection
        title={contextHubEnabled ? "Context Hub" : "Context"}
        description={
          contextHubEnabled
            ? "Choose the factual signals BrandForge should collect and prioritise."
            : "Static categories future context systems may use as filters."
        }
      >
        {contextHubEnabled ? (
          <ContextHubSettings
            location={knowledge.primaryLocation}
            preferences={knowledge.contextPreferences}
            sportsInterests={knowledge.sportsInterests}
            canEdit={canEdit}
            onLocationChange={(primaryLocation) =>
              update("primaryLocation", primaryLocation)
            }
            onPreferencesChange={(contextPreferences) =>
              update("contextPreferences", contextPreferences)
            }
            onSportsInterestsChange={(sportsInterests) =>
              update("sportsInterests", sportsInterests)
            }
          />
        ) : (
          <>
            <div className="flex gap-2">
              <Input
                value={contextDraft}
                disabled={!canEdit}
                placeholder="e.g. Premier League"
                onChange={(event) => setContextDraft(event.target.value)}
              />
              <Button
                type="button"
                disabled={!canEdit || !contextDraft.trim()}
                onClick={() => {
                  update("contextPreferences", [
                    ...knowledge.contextPreferences,
                    {
                      category: contextDraft.trim(),
                      enabled: true,
                      priority: 3,
                    },
                  ]);
                  setContextDraft("");
                }}
              >
                <Plus size={16} /> Add
              </Button>
            </div>
            <div className="mt-4 grid gap-3">
              {knowledge.contextPreferences.map((preference, index) => (
                <div
                  key={`${preference.category}-${index}`}
                  className="flex items-center gap-3 rounded-2xl border border-[#e2dfd7] bg-white p-4"
                >
                  <input
                    type="checkbox"
                    checked={preference.enabled}
                    disabled={!canEdit}
                    onChange={(event) =>
                      update(
                        "contextPreferences",
                        knowledge.contextPreferences.map((item, itemIndex) =>
                          index === itemIndex
                            ? { ...item, enabled: event.target.checked }
                            : item,
                        ),
                      )
                    }
                  />
                  <span className="min-w-0 flex-1 text-sm font-semibold">
                    {preference.category}
                  </span>
                  <PrioritySelector
                    value={preference.priority}
                    disabled={!canEdit}
                    onChange={(priority) =>
                      update(
                        "contextPreferences",
                        knowledge.contextPreferences.map((item, itemIndex) =>
                          index === itemIndex ? { ...item, priority } : item,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    disabled={!canEdit}
                    aria-label={`Remove ${preference.category}`}
                    onClick={() =>
                      update(
                        "contextPreferences",
                        knowledge.contextPreferences.filter(
                          (_, itemIndex) => itemIndex !== index,
                        ),
                      )
                    }
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </KnowledgeSection>

      <KnowledgeSection
        title="Seasonal products"
        description="Products tied to a predictable annual season."
      >
        <div className="grid gap-3">
          {knowledge.seasonalProducts.map((product, index) => (
            <div
              key={`${product.productName}-${index}`}
              className="grid gap-3 rounded-2xl border border-[#e2dfd7] bg-white p-4 sm:grid-cols-[1fr_1fr_auto]"
            >
              <Input
                value={product.productName}
                disabled={!canEdit}
                aria-label="Seasonal product name"
                onChange={(event) =>
                  update(
                    "seasonalProducts",
                    knowledge.seasonalProducts.map((item, itemIndex) =>
                      index === itemIndex
                        ? { ...item, productName: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <SeasonPicker
                startMonth={product.startMonth}
                endMonth={product.endMonth}
                disabled={!canEdit}
                onChange={(range) =>
                  update(
                    "seasonalProducts",
                    knowledge.seasonalProducts.map((item, itemIndex) =>
                      index === itemIndex ? { ...item, ...range } : item,
                    ),
                  )
                }
              />
              <button
                type="button"
                disabled={!canEdit}
                aria-label={`Remove ${product.productName}`}
                onClick={() =>
                  update(
                    "seasonalProducts",
                    knowledge.seasonalProducts.filter(
                      (_, itemIndex) => itemIndex !== index,
                    ),
                  )
                }
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            disabled={!canEdit}
            onClick={() =>
              update("seasonalProducts", [
                ...knowledge.seasonalProducts,
                {
                  productName: "New seasonal product",
                  startMonth: 1,
                  endMonth: 3,
                  description: null,
                  active: true,
                },
              ])
            }
          >
            <Plus size={16} /> Add product
          </Button>
        </div>
      </KnowledgeSection>

      <KnowledgeSection
        title="Operating hours"
        description="Opening times BrandForge can safely use in future content."
      >
        <OperatingHoursEditor
          hours={knowledge.operatingHours}
          disabled={!canEdit}
          onChange={(operatingHours) =>
            update("operatingHours", operatingHours)
          }
        />
      </KnowledgeSection>

      {canEdit && (
        <div className="sticky bottom-5 flex items-center justify-end gap-3 rounded-2xl border border-[#e1ded6] bg-white/95 p-4 shadow-xl backdrop-blur">
          {status === "saved" && (
            <span className="flex items-center gap-2 text-sm text-[#2e7d32]">
              <CheckCircle2 size={17} /> Saved
            </span>
          )}
          {status === "error" && (
            <span className="text-sm text-[#a1321d]">
              Check the required fields and try again.
            </span>
          )}
          <Button
            type="button"
            disabled={
              status === "saving" ||
              !knowledge.businessProfile.businessType ||
              !knowledge.goals.length
            }
            onClick={save}
          >
            {status === "saving" ? "Saving…" : "Save Brand Knowledge"}
          </Button>
        </div>
      )}
    </div>
  );
}

function KnowledgeSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[24px] border border-[#e4e1da] bg-[#f8f7f3] p-5 sm:p-7">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-[#6c6962]">{description}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}
