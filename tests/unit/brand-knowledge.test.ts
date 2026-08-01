import { describe, expect, it } from "vitest";
import {
  updateBrandKnowledgeSchema,
  updateGoalsDTOSchema,
  updateOperatingHoursDTOSchema,
} from "@/lib/brand-knowledge/schemas";

const validKnowledge = {
  businessProfile: {
    businessType: "CAFE",
    industryTags: ["Coffee", "Outdoor Seating"],
  },
  goals: [{ goalType: "INCREASE_WALK_INS", priority: 5 }],
  contextPreferences: [{ category: "Autumn", enabled: true, priority: 4 }],
  primaryLocation: null,
  sportsInterests: [],
  seasonalProducts: [
    {
      productName: "Pumpkin Spice Latte",
      startMonth: 9,
      endMonth: 11,
      description: null,
      active: true,
    },
  ],
  operatingHours: [
    {
      dayOfWeek: "MONDAY",
      opensAt: "08:00",
      closesAt: "17:00",
      closed: false,
      servicePeriods: ["BREAKFAST", "LUNCH"],
    },
  ],
  localEvents: [],
};

describe("Brand Knowledge validation", () => {
  it("accepts a complete typed knowledge update", () => {
    expect(updateBrandKnowledgeSchema.parse(validKnowledge)).toEqual(
      validKnowledge,
    );
  });

  it("requires at least one unique business goal", () => {
    expect(updateGoalsDTOSchema.safeParse([]).success).toBe(false);
    expect(
      updateGoalsDTOSchema.safeParse([
        { goalType: "WEBSITE_TRAFFIC", priority: 3 },
        { goalType: "WEBSITE_TRAFFIC", priority: 4 },
      ]).success,
    ).toBe(false);
  });

  it("requires valid times on open days and unique weekdays", () => {
    expect(
      updateOperatingHoursDTOSchema.safeParse([
        {
          dayOfWeek: "MONDAY",
          opensAt: null,
          closesAt: null,
          closed: false,
          servicePeriods: [],
        },
      ]).success,
    ).toBe(false);
    expect(
      updateOperatingHoursDTOSchema.safeParse([
        {
          dayOfWeek: "MONDAY",
          opensAt: "09:00",
          closesAt: "17:00",
          closed: false,
          servicePeriods: [],
        },
        {
          dayOfWeek: "MONDAY",
          opensAt: null,
          closesAt: null,
          closed: true,
          servicePeriods: [],
        },
      ]).success,
    ).toBe(false);
  });
});
