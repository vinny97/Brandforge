import Link from "next/link";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { parseShopifyProducts } from "@/lib/integrations/shopify-product-parser";
import { shopifyProducts } from "@/lib/integrations/shopify";
import { connectShopify, confirmShopify, disconnectShopify } from "./actions";

export default async function IntegrationsPage() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership)
    return <main>Choose a workspace to manage integrations.</main>;
  const db = createSupabaseAdminClient();
  const [
    { data: brands, error: brandsError },
    { data: connection, error: connectionError },
  ] = await Promise.all([
    db
      .from("brands")
      .select("id,name")
      .eq("workspace_id", membership.workspace_id)
      .order("name"),
    db
      .from("shopify_connections")
      .select("brand_id,composio_account_id,status")
      .eq("workspace_id", membership.workspace_id)
      .maybeSingle(),
  ]);
  if (brandsError || connectionError)
    throw new Error("Could not load integrations.");
  const canManage = ["OWNER", "ADMIN"].includes(membership.role);
  const configured = !!(
    process.env.COMPOSIO_API_KEY &&
    process.env.COMPOSIO_SHOPIFY_AUTH_CONFIG_ID &&
    process.env.COMPOSIO_PROJECT_ID === "pr_GW3P1rEZe5xV"
  );
  let productResult: { id: string; title: string }[] | null = null;
  let productError = false;
  if (connection?.status === "ACTIVE") {
    try {
      productResult = parseShopifyProducts(
        await shopifyProducts(
          membership.workspace_id,
          connection.composio_account_id,
        ),
      );
    } catch {
      productError = true;
    }
  }
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <Link className="underline" href="/app/settings">
        ← Settings
      </Link>
      <div>
        <h1 className="text-3xl font-semibold">Integrations</h1>
        <p className="mt-2 text-zinc-600">Connect tools to your workspace.</p>
      </div>
      <section className="space-y-4 rounded-2xl border bg-white p-6">
        <h2 className="text-xl font-semibold">Shopify</h2>
        <p>
          Connect a store to view its products for a brand. Brandforge requests
          product read access.
        </p>
        {!configured && (
          <p>
            Shopify connection is not configured yet. Ask your administrator to
            set up the Shopify app in Composio.
          </p>
        )}
        {connection ? (
          <>
            <p>
              Status:{" "}
              {connection.status === "ACTIVE"
                ? "Connected"
                : "Waiting for Shopify approval"}
            </p>
            <p>
              Brand:{" "}
              {brands?.find((b) => b.id === connection.brand_id)?.name ??
                "Unavailable"}
            </p>
            {canManage && (
              <div className="flex gap-3">
                {connection.status === "PENDING" && (
                  <form action={confirmShopify}>
                    <button className="rounded bg-zinc-900 px-4 py-2 text-white">
                      Check connection
                    </button>
                  </form>
                )}
                <form action={disconnectShopify}>
                  <button className="rounded border px-4 py-2">
                    Disconnect
                  </button>
                </form>
              </div>
            )}
            {productError && (
              <p>
                Products could not be loaded. Check the connection and
                read_products permission.
              </p>
            )}
            {productResult !== null && (
              <div>
                <h3 className="font-semibold">Products</h3>
                {productResult.length ? (
                  <ul className="list-disc pl-5">
                    {productResult.map((p) => (
                      <li key={p.id}>{p.title}</li>
                    ))}
                  </ul>
                ) : (
                  <p>No products found.</p>
                )}
                <p className="text-sm">Showing the first page of products.</p>
              </div>
            )}
          </>
        ) : canManage && configured ? (
          <form action={connectShopify} className="space-y-3">
            <label className="block">
              Brand
              <select
                className="ml-3 rounded border p-2"
                name="brandId"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  Select brand
                </option>
                {brands?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="rounded bg-zinc-900 px-4 py-2 text-white">
              Connect Shopify
            </button>
            <p className="text-sm text-zinc-600">
              You’ll enter your permanent myshopify.com store name and approve
              access with Shopify.
            </p>
          </form>
        ) : !canManage ? (
          <p>An owner or admin can connect a store.</p>
        ) : null}
        <p className="text-sm text-zinc-600">
          One store per workspace. Product sync to the brand and automatic
          updates are not yet enabled.
        </p>
      </section>
    </main>
  );
}
