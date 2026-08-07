import { describe, expect, it } from "vitest";
import {
  isGoogleVertexConfigured,
  vertexGeminiUrl,
} from "@/lib/ai/gemini-client";

describe("Google Vertex text routing", () => {
  it("builds the global Vertex generateContent URL", () => {
    expect(
      vertexGeminiUrl({
        project: "my-project",
        location: "global",
        model: "gemini-2.5-flash",
      }),
    ).toBe(
      "https://aiplatform.googleapis.com/v1/projects/my-project/locations/global/publishers/google/models/gemini-2.5-flash:generateContent",
    );
  });

  it("builds regional Vertex host URLs", () => {
    expect(
      vertexGeminiUrl({
        project: "my-project",
        location: "us-central1",
        model: "gemini-2.5-flash",
      }),
    ).toContain("us-central1-aiplatform.googleapis.com");
  });

  it("detects Vertex config from GOOGLE_API_KEY + project", () => {
    expect(
      isGoogleVertexConfigured({
        GOOGLE_API_KEY: "AIzaSyDummyGoogleCloudApiKey123456",
        GOOGLE_CLOUD_PROJECT: "brandforge-prod",
        GOOGLE_CLOUD_LOCATION: "global",
      }),
    ).toBe(true);
    expect(
      isGoogleVertexConfigured({
        GOOGLE_API_KEY: "AIzaSyDummyGoogleCloudApiKey123456",
      }),
    ).toBe(false);
  });
});
