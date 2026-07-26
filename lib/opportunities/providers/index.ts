import type { OpportunityCandidateProvider } from "../types";
import {
  HolidayOpportunityProvider,
  SeasonOpportunityProvider,
  SportsOpportunityProvider,
  WeatherOpportunityProvider,
} from "./context-providers";
import {
  BrandKnowledgeOpportunityProvider,
  WebsiteOpportunityProvider,
} from "./knowledge-providers";

export function createOpportunityProviders(): OpportunityCandidateProvider[] {
  return [
    new WeatherOpportunityProvider(),
    new SportsOpportunityProvider(),
    new HolidayOpportunityProvider(),
    new SeasonOpportunityProvider(),
    new WebsiteOpportunityProvider(),
    new BrandKnowledgeOpportunityProvider(),
  ];
}
