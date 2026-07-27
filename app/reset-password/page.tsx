import type { Metadata } from "next";
import { AuthForm } from "@/components/brandforge/auth-form";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f6f5f0] p-6">
      <section className="w-full max-w-md">
        <BrandMark />
        <h1 className="mt-14 text-4xl font-semibold tracking-[-.05em]">
          Choose a new password.
        </h1>
        <p className="mt-3 text-[#6c6962]">
          Use a password you&apos;ll remember. It must be at least eight
          characters.
        </p>
        <Card className="mt-8 p-6 sm:p-8">
          <AuthForm mode="reset-password" />
        </Card>
      </section>
    </main>
  );
}
