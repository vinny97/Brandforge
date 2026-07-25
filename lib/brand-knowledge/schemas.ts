import { z } from "zod";
import { businessTypes, daysOfWeek, goalTypes } from "./types";

const prioritySchema = z.coerce.number().int().min(1).max(5);

export const updateBusinessProfileDTOSchema = z.object({
  businessType: z.enum(businessTypes),
  industryTags: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
});
export type UpdateBusinessProfileDTO = z.infer<
  typeof updateBusinessProfileDTOSchema
>;

export const updateGoalsDTOSchema = z
  .array(
    z.object({
      goalType: z.enum(goalTypes),
      priority: prioritySchema,
    }),
  )
  .min(1)
  .max(goalTypes.length)
  .refine(
    (goals) =>
      new Set(goals.map((goal) => goal.goalType)).size === goals.length,
    "Each goal can only be added once.",
  );
export type UpdateGoalsDTO = z.infer<typeof updateGoalsDTOSchema>;

export const updateContextPreferencesDTOSchema = z
  .array(
    z.object({
      category: z.string().trim().min(1).max(100),
      enabled: z.boolean(),
      priority: prioritySchema,
    }),
  )
  .max(50);
export type UpdateContextPreferencesDTO = z.infer<
  typeof updateContextPreferencesDTOSchema
>;

export const updateSeasonalProductsDTOSchema = z
  .array(
    z
      .object({
        productName: z.string().trim().min(1).max(160),
        startMonth: z.coerce.number().int().min(1).max(12),
        endMonth: z.coerce.number().int().min(1).max(12),
        description: z.string().trim().max(1000).nullable().default(null),
        active: z.boolean().default(true),
      })
      .strict(),
  )
  .max(50);
export type UpdateSeasonalProductsDTO = z.infer<
  typeof updateSeasonalProductsDTOSchema
>;

export const servicePeriodSchema = z.enum([
  "BREAKFAST",
  "LUNCH",
  "DINNER",
  "LATE_NIGHT",
  "HAPPY_HOUR",
]);
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a 24-hour time.")
  .nullable();

export const updateOperatingHoursDTOSchema = z
  .array(
    z
      .object({
        dayOfWeek: z.enum(daysOfWeek),
        opensAt: timeSchema,
        closesAt: timeSchema,
        closed: z.boolean(),
        servicePeriods: z.array(servicePeriodSchema).max(5),
      })
      .superRefine((entry, context) => {
        if (!entry.closed && (!entry.opensAt || !entry.closesAt)) {
          context.addIssue({
            code: "custom",
            message: "Open days require opening and closing times.",
          });
        }
      }),
  )
  .max(7)
  .refine(
    (entries) =>
      new Set(entries.map((entry) => entry.dayOfWeek)).size === entries.length,
    "Each day can only appear once.",
  );
export type UpdateOperatingHoursDTO = z.infer<
  typeof updateOperatingHoursDTOSchema
>;

export const updateBrandKnowledgeSchema = z.object({
  businessProfile: updateBusinessProfileDTOSchema,
  goals: updateGoalsDTOSchema,
  contextPreferences: updateContextPreferencesDTOSchema.default([]),
  seasonalProducts: updateSeasonalProductsDTOSchema.default([]),
  operatingHours: updateOperatingHoursDTOSchema.default([]),
});
export type UpdateBrandKnowledgeDTO = z.infer<
  typeof updateBrandKnowledgeSchema
>;
