"use client";

import { useEffect } from "react";
import { markOpportunityViewed } from "@/app/actions/opportunities";

export function OpportunityViewTracker({ id }: { id: string }) {
  useEffect(() => {
    void markOpportunityViewed(id);
  }, [id]);
  return null;
}
