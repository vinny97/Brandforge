import "server-only";
import { AwsClient } from "aws4fetch";

// Optional secondary copy only. Supabase remains authoritative for reads.
export async function mirrorAsset(
  path: string,
  content?: { bytes: Buffer; mimeType: string },
) {
  const {
    R2_ACCOUNT_ID: account,
    R2_MIRROR_BUCKET: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env;
  if (
    !bucket ||
    !/^workspaces\/[a-f0-9-]+\/(brands|projects)\/[a-f0-9-]+\/(generated|final)\/[a-zA-Z0-9_.-]+$/.test(
      path,
    )
  )
    return;
  if (
    !account ||
    !/^[a-f0-9]{32}$/.test(account) ||
    !accessKeyId ||
    !secretAccessKey ||
    !/^[a-z0-9-]+$/.test(bucket)
  )
    throw Error("Invalid mirror configuration");
  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: "s3",
    region: "auto",
    retries: 0,
  });
  const r = await client.fetch(
    "https://" + account + ".r2.cloudflarestorage.com/" + bucket + "/" + path,
    {
      method: content ? "PUT" : "DELETE",
      ...(content
        ? {
            body: new Uint8Array(content.bytes),
            headers: { "Content-Type": content.mimeType },
          }
        : {}),
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!r.ok) throw Error("R2 mirror unavailable");
}
