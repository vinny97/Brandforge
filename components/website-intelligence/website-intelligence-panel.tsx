"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Globe2,
  LoaderCircle,
  Pencil,
  ScanSearch,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Connection = {
  id: string;
  url: string;
  status: "PENDING" | "SCANNING" | "COMPLETED" | "FAILED";
  pages_crawled: number;
  error_message: string | null;
  last_scanned_at: string | null;
};
type KnowledgeDiscovery = {
  id: string;
  knowledge_type: string;
  data: Record<string, unknown>;
  source_url: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
};
type ProductDiscovery = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  source_url: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
};
type AssetDiscovery = {
  id: string;
  asset_url: string;
  asset_type: string;
  source_url: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
};
type Discoveries = {
  connections: Connection[];
  knowledge: KnowledgeDiscovery[];
  products: ProductDiscovery[];
  assets: AssetDiscovery[];
};

export function WebsiteIntelligencePanel({
  initialDiscoveries,
  initialUrl,
  canManage,
}: {
  initialDiscoveries: Discoveries;
  initialUrl: string;
  canManage: boolean;
}) {
  const [discoveries, setDiscoveries] = useState(initialDiscoveries);
  const [url, setUrl] = useState(initialUrl);
  const [scanId, setScanId] = useState(
    initialDiscoveries.connections.find((item) =>
      ["PENDING", "SCANNING"].includes(item.status),
    )?.id ?? null,
  );
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState("");
  const activeConnection = useMemo(
    () =>
      discoveries.connections.find((item) => item.id === scanId) ??
      discoveries.connections[0],
    [discoveries.connections, scanId],
  );

  const refreshDiscoveries = async () => {
    const response = await fetch("/api/website-intelligence/discoveries");
    if (response.ok) setDiscoveries((await response.json()) as Discoveries);
  };

  useEffect(() => {
    if (!scanId) return;
    let cancelled = false;
    const poll = async () => {
      const response = await fetch(
        `/api/website-intelligence/status/${scanId}`,
      );
      if (!response.ok || cancelled) return;
      const connection = (await response.json()) as Connection;
      setDiscoveries((current) => ({
        ...current,
        connections: [
          connection,
          ...current.connections.filter((item) => item.id !== connection.id),
        ],
      }));
      if (connection.status === "COMPLETED") {
        await refreshDiscoveries();
        setMessage("Website analysis is ready to review.");
        setScanId(null);
      } else if (connection.status === "FAILED") {
        setMessage(connection.error_message || "Website analysis failed.");
        setScanId(null);
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 2_500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [scanId]);

  const startScan = async () => {
    setStarting(true);
    setMessage("");
    const response = await fetch("/api/website-intelligence/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const result = (await response.json()) as {
      scanId?: string;
      error?: string;
    };
    setStarting(false);
    if (!response.ok || !result.scanId) {
      setMessage(result.error ?? "The scan could not be started.");
      return;
    }
    setScanId(result.scanId);
    setDiscoveries((current) => ({
      ...current,
      connections: [
        {
          id: result.scanId!,
          url,
          status: "SCANNING",
          pages_crawled: 0,
          error_message: null,
          last_scanned_at: null,
        },
        ...current.connections.filter((item) => item.id !== result.scanId),
      ],
    }));
  };

  const review = async (
    id: string,
    kind: "knowledge" | "product" | "asset",
    status: "APPROVED" | "REJECTED",
    edits?: Record<string, unknown>,
  ) => {
    const response = await fetch(
      `/api/website-intelligence/discoveries/${id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, status, edits }),
      },
    );
    if (!response.ok) {
      setMessage("That review action could not be saved.");
      return false;
    }
    await refreshDiscoveries();
    setMessage(
      status === "APPROVED" ? "Discovery approved." : "Discovery rejected.",
    );
    return true;
  };

  const business = discoveries.knowledge.filter((item) =>
    ["BUSINESS_PROFILE", "DESCRIPTION", "AUDIENCE", "CTA"].includes(
      item.knowledge_type,
    ),
  );
  const services = discoveries.knowledge.filter(
    (item) => item.knowledge_type === "SERVICE",
  );
  const styles = discoveries.knowledge.filter(
    (item) => item.knowledge_type === "BRAND_STYLE",
  );
  const isScanning =
    activeConnection?.status === "SCANNING" ||
    activeConnection?.status === "PENDING";

  return (
    <div className="grid gap-7">
      <section className="rounded-[26px] border border-[#e4e1da] bg-white p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#eee3ff] text-[#67358e]">
            <Globe2 />
          </span>
          <div>
            <h2 className="text-2xl font-semibold">Connect website</h2>
            <p className="mt-1 text-sm text-[#6c6962]">
              BrandForge scans public pages and saves suggestions for your
              approval. Nothing changes your Brand Knowledge automatically.
            </p>
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Input
            type="url"
            value={url}
            disabled={!canManage || isScanning}
            placeholder="https://example.com"
            onChange={(event) => setUrl(event.target.value)}
          />
          <Button
            type="button"
            disabled={!canManage || !url || starting || isScanning}
            onClick={startScan}
            className="shrink-0"
          >
            {starting || isScanning ? (
              <LoaderCircle className="animate-spin" size={17} />
            ) : (
              <ScanSearch size={17} />
            )}
            {isScanning ? "Analysing…" : "Analyse website"}
          </Button>
        </div>
        {!canManage && (
          <p className="mt-3 text-sm text-[#775b13]">
            Editors can review discoveries but only owners and admins can scan
            or approve them.
          </p>
        )}
        {message && (
          <p role="status" className="mt-4 text-sm text-[#5c5664]">
            {message}
          </p>
        )}
      </section>

      {isScanning && (
        <ScanProgress connection={activeConnection} discoveries={discoveries} />
      )}

      {!isScanning &&
        (business.length ||
          discoveries.products.length ||
          services.length ||
          discoveries.assets.length ||
          styles.length) > 0 && (
          <div className="grid gap-7">
            <DiscoverySection title="Business information" items={business}>
              {(item) => (
                <KnowledgeCard
                  key={item.id}
                  item={item}
                  canManage={canManage}
                  onReview={review}
                />
              )}
            </DiscoverySection>
            <DiscoverySection title="Products" items={discoveries.products}>
              {(item) => (
                <ProductCard
                  key={item.id}
                  item={item}
                  canManage={canManage}
                  onReview={review}
                />
              )}
            </DiscoverySection>
            <DiscoverySection title="Services" items={services}>
              {(item) => (
                <KnowledgeCard
                  key={item.id}
                  item={item}
                  canManage={canManage}
                  onReview={review}
                />
              )}
            </DiscoverySection>
            <DiscoverySection title="Images" items={discoveries.assets}>
              {(item) => (
                <AssetCard
                  key={item.id}
                  item={item}
                  canManage={canManage}
                  onReview={review}
                />
              )}
            </DiscoverySection>
            <DiscoverySection title="Brand style" items={styles}>
              {(item) => (
                <KnowledgeCard
                  key={item.id}
                  item={item}
                  canManage={canManage}
                  onReview={review}
                />
              )}
            </DiscoverySection>
          </div>
        )}
    </div>
  );
}

function ScanProgress({
  connection,
  discoveries,
}: {
  connection?: Connection;
  discoveries: Discoveries;
}) {
  const steps = [
    ["Website connected", true],
    ["Pages analysed", Boolean(connection?.pages_crawled)],
    ["Products found", Boolean(discoveries.products.length)],
    ["Images discovered", Boolean(discoveries.assets.length)],
    ["Brand style detected", Boolean(discoveries.knowledge.length)],
  ] as const;
  return (
    <section className="rounded-[26px] bg-[#201f29] p-7 text-white">
      <div className="flex items-center gap-3">
        <LoaderCircle className="animate-spin text-[#d6a8ff]" />
        <h2 className="text-2xl font-semibold">Learning your brand…</h2>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {steps.map(([step, complete]) => (
          <div key={step} className="flex items-center gap-3 text-sm">
            {complete ? (
              <CheckCircle2 className="text-[#b8ff9f]" size={18} />
            ) : (
              <span className="size-[18px] rounded-full border border-white/30" />
            )}
            {step}
          </div>
        ))}
      </div>
    </section>
  );
}

function DiscoverySection<T>({
  title,
  items,
  children,
}: {
  title: string;
  items: T[];
  children: (item: T) => React.ReactNode;
}) {
  if (!items.length) return null;
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <span className="rounded-full bg-[#eeeaf2] px-3 py-1 text-xs font-semibold">
          {items.length}
        </span>
      </div>
      <div className="grid gap-3">{items.map(children)}</div>
    </section>
  );
}

type Review = (
  id: string,
  kind: "knowledge" | "product" | "asset",
  status: "APPROVED" | "REJECTED",
  edits?: Record<string, unknown>,
) => Promise<boolean>;

function KnowledgeCard({
  item,
  canManage,
  onReview,
}: {
  item: KnowledgeDiscovery;
  canManage: boolean;
  onReview: Review;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(JSON.stringify(item.data, null, 2));
  return (
    <DiscoveryCard
      title={item.knowledge_type.replaceAll("_", " ")}
      source={item.source_url}
      status={item.status}
      canManage={canManage}
      onApprove={() => {
        let data = item.data;
        if (editing) {
          try {
            data = JSON.parse(value) as Record<string, unknown>;
          } catch {
            return Promise.resolve(false);
          }
        }
        return onReview(item.id, "knowledge", "APPROVED", { data });
      }}
      onReject={() => onReview(item.id, "knowledge", "REJECTED")}
      onEdit={() => setEditing((current) => !current)}
    >
      {editing ? (
        <textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="mt-3 min-h-32 w-full rounded-xl border border-[#d9d7d0] p-3 font-mono text-xs"
        />
      ) : (
        <dl className="mt-3 grid gap-2 text-sm">
          {Object.entries(item.data).map(([key, entry]) => (
            <div key={key}>
              <dt className="font-semibold text-[#6c6962]">{key}</dt>
              <dd>{Array.isArray(entry) ? entry.join(", ") : String(entry)}</dd>
            </div>
          ))}
        </dl>
      )}
    </DiscoveryCard>
  );
}

function ProductCard({
  item,
  canManage,
  onReview,
}: {
  item: ProductDiscovery;
  canManage: boolean;
  onReview: Review;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [description, setDescription] = useState(item.description ?? "");
  const [category, setCategory] = useState(item.category ?? "");
  return (
    <DiscoveryCard
      title={item.name}
      source={item.source_url}
      status={item.status}
      canManage={canManage}
      onApprove={() =>
        onReview(item.id, "product", "APPROVED", {
          name,
          description,
          category,
        })
      }
      onReject={() => onReview(item.id, "product", "REJECTED")}
      onEdit={() => setEditing((current) => !current)}
    >
      {editing ? (
        <div className="mt-3 grid gap-2">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            value={category}
            placeholder="Category"
            onChange={(event) => setCategory(event.target.value)}
          />
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="min-h-24 rounded-xl border border-[#d9d7d0] p-3 text-sm"
          />
        </div>
      ) : (
        <p className="mt-2 text-sm text-[#5f5c55]">
          {item.description || "No description found."}
        </p>
      )}
    </DiscoveryCard>
  );
}

function AssetCard({
  item,
  canManage,
  onReview,
}: {
  item: AssetDiscovery;
  canManage: boolean;
  onReview: Review;
}) {
  return (
    <DiscoveryCard
      title={item.asset_type.replaceAll("_", " ")}
      source={item.source_url}
      status={item.status}
      canManage={canManage}
      onApprove={() => onReview(item.id, "asset", "APPROVED")}
      onReject={() => onReview(item.id, "asset", "REJECTED")}
    >
      {/* The browser loads the public discovery URL; the server revalidates it
          against SSRF and file-size rules before an approved import. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={item.asset_url}
        alt=""
        className="mt-3 h-32 w-full rounded-xl bg-[#f1efe9] object-cover sm:w-52"
      />
    </DiscoveryCard>
  );
}

function DiscoveryCard({
  title,
  source,
  status,
  canManage,
  onApprove,
  onReject,
  onEdit,
  children,
}: {
  title: string;
  source: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  canManage: boolean;
  onApprove: () => Promise<boolean>;
  onReject: () => Promise<boolean>;
  onEdit?: () => void;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const act = async (action: () => Promise<boolean>) => {
    setBusy(true);
    await action();
    setBusy(false);
  };
  return (
    <article className="rounded-2xl border border-[#e4e1da] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold capitalize">{title.toLowerCase()}</h3>
          <a
            href={source}
            target="_blank"
            rel="noreferrer"
            className="mt-1 block max-w-xl truncate text-xs text-[#756a80] underline"
          >
            {source}
          </a>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-[10px] font-bold ${status === "APPROVED" ? "bg-[#e5f5e7] text-[#27613a]" : status === "REJECTED" ? "bg-[#f6e8e5] text-[#893b2c]" : "bg-[#fff3d8] text-[#76530b]"}`}
        >
          {status}
        </span>
      </div>
      {children}
      {status === "PENDING" && canManage && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => void act(onApprove)}>
            <Check size={15} /> Approve
          </Button>
          {onEdit && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onEdit}
            >
              <Pencil size={14} /> Edit
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void act(onReject)}
          >
            <X size={15} /> Reject
          </Button>
        </div>
      )}
    </article>
  );
}
