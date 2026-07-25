import { createCampaign } from "@/app/actions/brandforge-production";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

export default function NewCampaignPage() {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="mx-auto max-w-4xl">
      <p className="eyebrow mb-3">Brief your campaign planner</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">
        Plan the campaign before producing it.
      </h1>
      <Card className="mt-8 p-6 sm:p-9">
        <form action={createCampaign} className="grid gap-6">
          <FormField label="Campaign name" htmlFor="name">
            <Input id="name" name="name" required placeholder="Autumn launch" />
          </FormField>
          <FormField label="Objective" htmlFor="objective">
            <Input
              id="objective"
              name="objective"
              required
              placeholder="Generate qualified product trials"
            />
          </FormField>
          <FormField label="Offer or key message" htmlFor="offer">
            <Textarea id="offer" name="offer" />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Start date" htmlFor="startDate">
              <Input
                id="startDate"
                name="startDate"
                type="date"
                defaultValue={today}
                required
              />
            </FormField>
            <FormField label="End date" htmlFor="endDate">
              <Input
                id="endDate"
                name="endDate"
                type="date"
                min={today}
                required
              />
            </FormField>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold">Platforms</legend>
            <div className="mt-3 flex flex-wrap gap-3">
              {["instagram", "facebook", "linkedin", "tiktok"].map(
                (platform) => (
                  <label
                    key={platform}
                    className="rounded-full border border-[#d9d7d0] bg-white px-4 py-2 text-sm capitalize"
                  >
                    <input
                      className="mr-2"
                      type="checkbox"
                      name="platform"
                      value={platform}
                      defaultChecked={platform === "instagram"}
                    />
                    {platform}
                  </label>
                ),
              )}
            </div>
          </fieldset>
          <FormField label="Campaign size" htmlFor="size">
            <select
              id="size"
              name="size"
              defaultValue="7"
              className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
            >
              <option value="3">Quick · 3 pieces</option>
              <option value="7">Standard · 7 pieces</option>
              <option value="14">Full · 14 pieces</option>
            </select>
          </FormField>
          <FormField label="Additional instructions" htmlFor="instructions">
            <Textarea id="instructions" name="instructions" />
          </FormField>
          <Button type="submit" size="lg" className="w-fit">
            Create campaign plan
          </Button>
        </form>
      </Card>
    </div>
  );
}
