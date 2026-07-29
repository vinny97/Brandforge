"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ChevronDown,
  ImagePlus,
  Images,
  LoaderCircle,
  MessageSquareText,
  Plus,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

type Asset = { id: string; label: string; url: string | null };
type Product = { id: string; name: string; description: string | null; type: string };
type Brand = { id: string; name: string };

type CreatePostComposerProps = {
  action: (formData: FormData) => void | Promise<void>;
  idempotencyKey: string;
  brands: Brand[];
  primaryBrandId: string;
  objectives: string[];
  defaultObjective: string;
  initialPrompt: string;
  defaultAudience: string;
  defaultDirection: string;
  opportunityId?: string;
  internalTestSessionId?: string;
  assets: Asset[];
  products: Product[];
};

const formats = [
  { id: "auto", label: "Auto", outputFormat: "INSTAGRAM_PORTRAIT", detail: "BrandForge chooses" },
  { id: "image", label: "Image", outputFormat: "INSTAGRAM_SQUARE", detail: "Square post" },
  { id: "portrait", label: "Portrait", outputFormat: "INSTAGRAM_PORTRAIT", detail: "Feed post" },
  { id: "story", label: "Story", outputFormat: "INSTAGRAM_STORY", detail: "Vertical" },
  { id: "landscape", label: "Landscape", outputFormat: "FACEBOOK_LANDSCAPE", detail: "Wide post" },
] as const;

function CreatePostButton() {
  const { pending } = useFormStatus();
  return (
    <Button size="lg" type="submit" disabled={pending} className="min-w-40">
      {pending ? <LoaderCircle size={18} className="animate-spin" /> : <Sparkles size={18} />}
      {pending ? "Creating post…" : "Create post"}
    </Button>
  );
}

export function CreatePostComposer({
  action,
  idempotencyKey,
  brands,
  primaryBrandId,
  objectives,
  defaultObjective,
  initialPrompt,
  defaultAudience,
  defaultDirection,
  opportunityId,
  internalTestSessionId,
  assets,
  products,
}: CreatePostComposerProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [format, setFormat] = useState<(typeof formats)[number]["id"]>("auto");
  const [objective, setObjective] = useState(defaultObjective);
  const [showProducts, setShowProducts] = useState(false);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const activeFormat = formats.find((item) => item.id === format) ?? formats[0];
  const hasPrompt = prompt.trim().length >= 3;
  const recommendation = useMemo(() => {
    if (format !== "auto") return activeFormat.label;
    if (assets.length >= 3) return "Portrait post";
    return assets.length ? "Image post" : "Typography-led post";
  }, [activeFormat.label, assets.length, format]);

  function addProduct(product: Product) {
    setPrompt((current) => current.trim() ? `${current.trim()}\n\nFeature ${product.name}${product.description ? ` — ${product.description}` : ""}` : `Promote ${product.name}${product.description ? ` — ${product.description}` : ""}`);
    setShowProducts(false);
    promptRef.current?.focus();
  }

  return (
    <div className="mx-auto max-w-4xl pb-14">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">Create</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-.055em] sm:text-5xl">What would you like to promote?</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6c6962]">Describe the outcome you want. BrandForge will use your approved library and brand context to shape the post.</p>
      </div>

      <form action={action} className="grid gap-5">
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
        <input type="hidden" name="outputFormat" value={activeFormat.outputFormat} />
        {opportunityId && <input type="hidden" name="opportunityId" value={opportunityId} />}
        {internalTestSessionId && <input type="hidden" name="internalTestSessionId" value={internalTestSessionId} />}

        <section className="overflow-hidden rounded-3xl border border-[#ddd7e0] bg-white shadow-[0_14px_45px_rgba(43,29,54,.07)]">
          <textarea
            ref={promptRef}
            id="offer"
            name="offer"
            required
            maxLength={500}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Promote our new summer menu and encourage more weekend bookings."
            className="min-h-42 w-full resize-y border-0 bg-transparent px-5 py-5 text-lg leading-7 text-[#27232d] outline-none placeholder:text-[#aaa3ae] focus:ring-0 sm:px-7 sm:py-6"
            aria-label="What would you like to promote?"
          />
          <div className="flex flex-col gap-3 border-t border-[#eee9ef] bg-[#fcfafc] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap gap-2">
              <Link href="/app/brand/assets" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#ded8e1] bg-white px-3 text-xs font-semibold text-[#4c4652] hover:bg-[#f7f2f8]"><ImagePlus size={15} /> Add images</Link>
              <button type="button" onClick={() => setShowProducts((showing) => !showing)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#ded8e1] bg-white px-3 text-xs font-semibold text-[#4c4652] hover:bg-[#f7f2f8]"><Plus size={15} /> Product/service</button>
              <button type="button" onClick={() => promptRef.current?.focus()} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#ded8e1] bg-white px-3 text-xs font-semibold text-[#4c4652] hover:bg-[#f7f2f8]"><MessageSquareText size={15} /> Add detail</button>
            </div>
            <span className="text-xs text-[#847d89]">{prompt.length}/500</span>
          </div>
          {showProducts && <div className="border-t border-[#eee9ef] px-5 py-4 sm:px-7"><p className="text-sm font-semibold">Add a product or service</p>{products.length ? <div className="mt-3 flex flex-wrap gap-2">{products.map((product) => <button key={product.id} type="button" onClick={() => addProduct(product)} className="rounded-full border border-[#ded8e1] px-3 py-2 text-sm text-[#4c4652] hover:border-[#75479a] hover:bg-[#f7f2f8]">{product.name}</button>)}</div> : <p className="mt-2 text-sm text-[#777382]">Add products and services to your brand profile to use them here.</p>}</div>}
        </section>

        {assets.length > 0 ? <section className="rounded-2xl border border-[#e5e0e7] bg-white p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold tracking-[-.025em]">Images BrandForge recommends</h2><p className="mt-1 text-sm text-[#777382]">Approved images from your website and brand library are prioritised first.</p></div><Link href="/app/brand/assets" className="text-sm font-semibold text-[#75479a] hover:text-[#5e3d78]">Manage assets</Link></div><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{assets.map((asset) => <div key={asset.id} className="group relative aspect-square overflow-hidden rounded-xl border border-[#e5e0e7] bg-[#f4edf6]">{asset.url ? <Image src={asset.url} alt={asset.label} fill sizes="(min-width: 640px) 180px, 42vw" unoptimized className="object-cover" /> : <div className="absolute inset-0 bg-gradient-to-br from-[#f2e8f6] to-[#e8d8d1]" />}<span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-2 pb-2 pt-7 text-xs font-semibold text-white">Recommended · {asset.label}</span></div>)}</div></section> : <section className="rounded-2xl border border-dashed border-[#d8d0da] bg-[#fcfafc] p-5 sm:p-6"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f1e7f8] text-[#75479a]"><Images size={19} /></span><div><h2 className="font-semibold">No suitable business photos yet</h2><p className="mt-1 text-sm leading-6 text-[#777382]">You can create a text-led design now, or add approved images so BrandForge can build around your real business.</p><Link href="/app/brand/assets" className="mt-3 inline-flex text-sm font-semibold text-[#75479a]">Add images</Link></div></div></section>}

        <section className="rounded-2xl border border-[#e5e0e7] bg-white p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold tracking-[-.025em]">Format</h2><p className="mt-1 text-sm text-[#777382]">Start with a post format; more formats can be created from the approved post.</p></div><span className="rounded-full bg-[#f5f2f7] px-3 py-1.5 text-xs font-semibold text-[#675e6c]">Instagram</span></div><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">{formats.map((item) => <button key={item.id} type="button" onClick={() => setFormat(item.id)} className={`rounded-xl border px-3 py-3 text-left transition-colors ${format === item.id ? "border-[#75479a] bg-[#f8f2fb] ring-2 ring-[#75479a]/10" : "border-[#e3dfe6] hover:bg-[#faf8fa]"}`}><span className="block text-sm font-semibold">{item.label}</span><span className="mt-1 block text-xs text-[#777382]">{item.detail}</span></button>)}</div></section>

        {hasPrompt && <section className="rounded-2xl border border-[#e7d9ed] bg-[#fcf7fd] p-5 sm:p-6" aria-live="polite"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eadbf1] text-[#75479a]"><WandSparkles size={19} /></span><div><p className="text-sm font-semibold text-[#75479a]">Here&apos;s what I&apos;ll create</p><h2 className="mt-1 text-xl font-semibold tracking-[-.025em] text-[#302839]">{recommendation}</h2></div></div><dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2"><div><dt className="text-[#817888]">Goal</dt><dd className="mt-1 font-semibold text-[#38313d]"><span className="sr-only">Selected goal: </span>{objective}</dd></div><div><dt className="text-[#817888]">Images</dt><dd className="mt-1 font-semibold text-[#38313d]">{assets.length ? `${assets.length} approved image${assets.length === 1 ? "" : "s"} available` : "Text-led design"}</dd></div><div><dt className="text-[#817888]">Channel</dt><dd className="mt-1 font-semibold text-[#38313d]">Instagram · Approval mode</dd></div><div><dt className="text-[#817888]">Estimated cost</dt><dd className="mt-1 font-semibold text-[#38313d]">2 credits</dd></div></dl></section>}

        <details className="rounded-2xl border border-[#e5e0e7] bg-white"><summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold sm:px-6">More options <ChevronDown size={17} className="transition-transform [[open]_&]:rotate-180" /></summary><div className="grid gap-5 border-t border-[#eee9ef] px-5 py-5 sm:grid-cols-2 sm:px-6"><label className="grid gap-2 text-sm font-semibold">Brand<select name="brandId" defaultValue={primaryBrandId} className="h-11 rounded-xl border border-[#d9d4df] bg-white px-3 font-normal">{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label><label className="grid gap-2 text-sm font-semibold">Goal<select name="objective" value={objective} onChange={(event) => setObjective(event.target.value)} className="h-11 rounded-xl border border-[#d9d4df] bg-white px-3 font-normal">{objectives.map((item) => <option key={item}>{item}</option>)}</select></label><label className="grid gap-2 text-sm font-semibold">Audience <input name="audienceOverride" defaultValue={defaultAudience} placeholder="Optional audience guidance" className="h-11 rounded-xl border border-[#d9d4df] bg-white px-3 font-normal" /></label><label className="grid gap-2 text-sm font-semibold">Copy direction <input name="additionalInstructions" defaultValue={defaultDirection} placeholder="Tone, CTA or anything to avoid" className="h-11 rounded-xl border border-[#d9d4df] bg-white px-3 font-normal" /></label></div></details>

        <div className="flex flex-col gap-3 border-t border-[#e9e5ea] pt-5 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-[#777382]">BrandForge will create a draft for your review before anything is published.</p><CreatePostButton /></div>
      </form>
    </div>
  );
}
