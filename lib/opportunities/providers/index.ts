import type { OpportunityCandidateProvider } from "../types";
import {
  HolidayOpportunityProvider,
  LocalEventOpportunityProvider,
  SeasonOpportunityProvider,
  SportsOpportunityProvider,
  WeatherOpportunityProvider,
} from "./context-providers";
import {
  BrandKnowledgeOpportunityProvider,
  WebsiteOpportunityProvider,
} from "./knowledge-providers";
import { CampaignOpportunityProvider } from "./campaign-provider";

export function createOpportunityProviders(): OpportunityCandidateProvider[] {
  return [
    new WeatherOpportunityProvider(),
    new SportsOpportunityProvider(),
    new HolidayOpportunityProvider(),
    new SeasonOpportunityProvider(),
    new LocalEventOpportunityProvider(),
    new WebsiteOpportunityProvider(),
    new BrandKnowledgeOpportunityProvider(),
    new CampaignOpportunityProvider(),
  ];
}
