import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createInternalTestWorkspace } from "@/app/actions/internal-testing";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";

const categories = [
  "Ecommerce",
  "Restaurant",
  "Local service",
  "SaaS",
  "Beauty",
  "Fitness",
  "Hospitality",
  "Professional services",
  "Other",
];

export default function NewTestingWorkspacePage() {
  return (
    <div className="mx-auto max-w-3xl pb-10">
      <Link
        href="/app/testing"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#6a655c]"
      >
        <ArrowLeft size={16} /> Testing Centre
      </Link>
      <h1 className="mt-6 text-4xl font-semibold tracking-[-.05em]">
        Create a test workspace
      </h1>
      <p className="mt-3 text-[#67625a]">
        This creates a real isolated workspace and business record, gives it 100
        test credits, and opens the same onboarding flow a customer sees.
      </p>
      <Card className="mt-7 p-5 sm:p-7">
        <form action={createInternalTestWorkspace} className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Test workspace name" htmlFor="name">
              <input
                id="name"
                name="name"
                required
                placeholder="Restaurant test — July"
                className="h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3"
              />
            </FormField>
            <FormField label="Business name" htmlFor="businessName">
              <input
                id="businessName"
                name="businessName"
                required
                placeholder="The Weekend Kitchen"
                className="h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3"
              />
            </FormField>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Public website" htmlFor="websiteUrl">
              <input
                id="websiteUrl"
                name="websiteUrl"
                type="url"
                placeholder="https://example.com"
                className="h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3"
              />
            </FormField>
            <FormField label="Business category" htmlFor="businessCategory">
              <select
                id="businessCategory"
                name="businessCategory"
                required
                className="h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3"
              >
                {categories.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField
            label="Business description (optional)"
            htmlFor="description"
          >
            <textarea
              id="description"
              name="description"
              rows={3}
              className="w-full rounded-xl border border-[#d9d4cc] bg-white p-3"
            />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              label="Target audience (optional)"
              htmlFor="targetAudience"
            >
              <input
                id="targetAudience"
                name="targetAudience"
                className="h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3"
              />
            </FormField>
            <FormField label="Brand tone (optional)" htmlFor="brandTone">
              <input
                id="brandTone"
                name="brandTone"
                className="h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3"
              />
            </FormField>
          </div>
          <FormField label="Internal notes (optional)" htmlFor="notes">
            <textarea
              id="notes"
              name="notes"
              rows={3}
              className="w-full rounded-xl border border-[#d9d4cc] bg-white p-3"
            />
          </FormField>
          <div className="rounded-2xl bg-[#fff3ef] p-4 text-sm text-[#88402f]">
            Customer billing is bypassed. Test posts can be drafted, approved
            and scheduled for inspection, but publishing remains blocked
            server-side.
          </div>
          <Button type="submit" size="lg">
            Create workspace and begin onboarding
          </Button>
        </form>
      </Card>
    </div>
  );
}
