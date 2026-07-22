import type { Metadata } from "next";
import { AuthForm } from "@/components/brandforge/auth-form";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col bg-[#f6f5f0] p-6 sm:p-10">
        <BrandMark />
        <div className="mx-auto my-auto w-full max-w-md py-14">
          <p className="eyebrow mb-4">Your AI Creative Employee</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            Start with your business.
          </h1>
          <p className="mt-3 text-[#6c6962]">
            Create an account, teach BrandForge your brand, then brief your
            first creative.
          </p>
          <Card className="mt-8 p-6 sm:p-8">
            <AuthForm mode="signup" />
          </Card>
        </div>
      </section>
      <aside className="surface-grid hidden bg-[#efece3] p-12 lg:grid lg:place-items-center">
        <div className="aspect-square w-full max-w-lg rotate-[-2deg] rounded-[30px] bg-[#ff5c35] p-12 text-white shadow-2xl">
          <p className="text-sm font-bold tracking-[.16em]">A CLEAR BRIEF IN</p>
          <p className="mt-10 text-6xl font-semibold leading-[.92] tracking-[-.07em]">
            A polished creative out.
          </p>
          <div className="mt-14 h-px bg-white/35" />
          <p className="mt-6 max-w-sm text-lg text-white/80">
            Brand strategy, copy, imagery and exact composition—working as one.
          </p>
        </div>
      </aside>
    </main>
  );
}
