import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { isLicensedStockImagesEnabled } from "@/lib/config/features";
import { PexelsStockProvider, type StockProvider } from "./providers";

export function getStockProvider(): StockProvider {
  if (!isLicensedStockImagesEnabled())
    throw new Error("Licensed supporting images are disabled.");
  const name = process.env.STOCK_PROVIDER ?? "pexels";
  if (name !== "pexels") throw new Error(`Unsupported stock provider: ${name}`);
  const apiKey = getServerEnvironment().PEXELS_API_KEY;
  if (!apiKey) throw new Error("The Pexels stock provider is not configured.");
  return new PexelsStockProvider(apiKey);
}
