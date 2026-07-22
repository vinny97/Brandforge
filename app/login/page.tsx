import type { Metadata } from "next";
import { AuthForm } from "@/components/brandforge/auth-form";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col bg-[#f6f5f0] p-6 sm:p-10">
        <BrandMark />
        <div className="mx-auto my-auto w-full max-w-md py-14">
          <p className="eyebrow mb-4">Welcome back</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            Your creative desk is ready.
          </h1>
          <p className="mt-3 text-[#6c6962]">
            Sign in to brief BrandForge and continue your latest work.
          </p>
          <Card className="mt-8 p-6 sm:p-8">
            <AuthForm mode="login" />
          </Card>
        </div>
      </section>
      <aside className="hidden bg-[#171716] p-12 text-white lg:flex lg:flex-col lg:justify-end">
        <p className="max-w-xl text-5xl font-semibold leading-[1.02] tracking-[-.055em]">
          “It feels like briefing a designer who already knows the business.”
        </p>
        <p className="mt-6 text-sm text-white/55">
          The BrandForge product promise
        </p>
      </aside>
    </main>
  );
}
