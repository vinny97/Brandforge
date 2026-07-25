import type {
  CreativeImageProvider,
  CreativeIntelligenceProvider,
} from "./providers";
import {
  MockCreativeImageProvider,
  MockCreativeIntelligenceProvider,
} from "./mock-provider";
import {
  OpenAICreativeImageProvider,
  OpenAICreativeIntelligenceProvider,
} from "./openai-provider";

let mockIntelligence: CreativeIntelligenceProvider | undefined;
let mockImages: CreativeImageProvider | undefined;

export function isAiMockMode() {
  return (
    process.env.AI_MOCK_MODE === "true" ||
    process.env.NEXT_PUBLIC_DEMO_MODE === "true"
  );
}

export function getCreativeIntelligenceProvider(): CreativeIntelligenceProvider {
  if (isAiMockMode())
    return (mockIntelligence ??= new MockCreativeIntelligenceProvider());
  return new OpenAICreativeIntelligenceProvider();
}

export function getCreativeImageProvider(): CreativeImageProvider {
  if (isAiMockMode()) return (mockImages ??= new MockCreativeImageProvider());
  return new OpenAICreativeImageProvider();
}
