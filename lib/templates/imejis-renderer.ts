import "server-only";

/**
 * Imejis is a deterministic execution provider. BrandForge owns the content
 * decision, selected design and exact dynamic slot values.
 *
 * Official contract: POST /v1/:designId with `dma-api-key`, a flat map of the
 * design's configured dynamic fields, and `delivery=hosted` returns a URL.
 */
const IMEJIS_RENDER_BASE_URL = "https://render.imejis.io/v1";

export type ImejisRenderRequest = {
  templateId: string;
  slots: Record<string, string | number | boolean | null>;
  outputFormat?: "png" | "jpeg" | "webp" | "pdf";
  jpegQuality?: number;
};

export type ImejisRenderResult = {
  success: true;
  outputUrl: string;
  provider: "IMEJIS";
  providerTemplateId: string;
  latencyMs: number;
  usage?: Record<string, unknown>;
};

export type ImejisRenderFailure = {
  success: false;
  provider: "IMEJIS";
  providerTemplateId: string;
  latencyMs: number;
  errorCode:
    | "IMEJIS_NOT_CONFIGURED"
    | "IMEJIS_BAD_REQUEST"
    | "IMEJIS_UNAUTHORIZED"
    | "IMEJIS_RATE_LIMITED"
    | "IMEJIS_TEMPLATE_NOT_FOUND"
    | "IMEJIS_TIMEOUT"
    | "IMEJIS_UNAVAILABLE"
    | "IMEJIS_INVALID_RESPONSE";
};

export type ImejisRenderer = {
  render(
    request: ImejisRenderRequest,
  ): Promise<ImejisRenderResult | ImejisRenderFailure>;
};

export class ImejisApiRenderer implements ImejisRenderer {
  constructor(
    private readonly config: {
      apiKey?: string;
      fetcher?: typeof fetch;
      timeoutMs?: number;
    },
  ) {}

  async render(request: ImejisRenderRequest) {
    const startedAt = Date.now();
    const failure = (
      errorCode: ImejisRenderFailure["errorCode"],
    ): ImejisRenderFailure => ({
      success: false,
      provider: "IMEJIS",
      providerTemplateId: request.templateId,
      latencyMs: Date.now() - startedAt,
      errorCode,
    });
    if (!this.config.apiKey) return failure("IMEJIS_NOT_CONFIGURED");
    const params = new URLSearchParams({ delivery: "hosted" });
    if (request.outputFormat) params.set("format", request.outputFormat);
    if (request.jpegQuality !== undefined)
      params.set("quality", String(Math.max(1, Math.min(100, request.jpegQuality))));
    try {
      const response = await (this.config.fetcher ?? fetch)(
        `${IMEJIS_RENDER_BASE_URL}/${encodeURIComponent(request.templateId)}?${params}`,
        {
          method: "POST",
          headers: {
            "dma-api-key": this.config.apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(request.slots),
          signal: AbortSignal.timeout(this.config.timeoutMs ?? 15_000),
        },
      );
      if (!response.ok) {
        if (response.status === 400) return failure("IMEJIS_BAD_REQUEST");
        if (response.status === 401) return failure("IMEJIS_UNAUTHORIZED");
        if (response.status === 404) return failure("IMEJIS_TEMPLATE_NOT_FOUND");
        if (response.status === 429) return failure("IMEJIS_RATE_LIMITED");
        return failure("IMEJIS_UNAVAILABLE");
      }
      const payload = (await response.json()) as unknown;
      const outputUrl =
        payload && typeof payload === "object" && "url" in payload
          ? (payload as { url?: unknown }).url
          : undefined;
      if (typeof outputUrl !== "string" || !/^https:\/\//.test(outputUrl))
        return failure("IMEJIS_INVALID_RESPONSE");
      const usage =
        payload && typeof payload === "object" && "usage" in payload
          ? (payload as { usage?: unknown }).usage
          : undefined;
      return {
        success: true as const,
        provider: "IMEJIS" as const,
        providerTemplateId: request.templateId,
        outputUrl,
        latencyMs: Date.now() - startedAt,
        ...(usage && typeof usage === "object"
          ? { usage: usage as Record<string, unknown> }
          : {}),
      };
    } catch (error) {
      return failure(
        error instanceof DOMException && error.name === "TimeoutError"
          ? "IMEJIS_TIMEOUT"
          : "IMEJIS_UNAVAILABLE",
      );
    }
  }
}
