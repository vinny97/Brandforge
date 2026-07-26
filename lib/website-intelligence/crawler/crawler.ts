import "server-only";

import { SafeHtmlWebsiteAnalyzer } from "@/lib/websites/safe-analyzer";
import type { CrawledWebsite } from "../types";

export class WebsiteCrawlerService {
  private readonly analyzer = new SafeHtmlWebsiteAnalyzer({
    maximumPages: 25,
    maximumDepth: 2,
    timeoutMs: 15_000,
  });

  async crawl(input: {
    workspaceId: string;
    brandId: string;
    url: string;
  }): Promise<CrawledWebsite> {
    return this.analyzer.analyze(input);
  }
}
