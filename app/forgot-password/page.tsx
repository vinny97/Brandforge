import type { Metadata } from "next";
import { AuthForm } from "@/components/brandforge/auth-form";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col bg-[#f6f5f0] p-6 sm:p-10">
        <BrandMark />
        <div className="mx-auto my-auto w-full max-w-md py-14">
          <p className="eyebrow mb-4">RESET YOUR PASSWORD</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            Get back to your creative desk.
          </h1>
          <p className="mt-3 text-[#6c6962]">
            Enter your email and we&apos;ll send a secure password-reset link.
          </p>
          <Card className="mt-8 p-6 sm:p-8">
            <AuthForm mode="forgot-password" />
          </Card>
        </div>
      </section>
    </main>
  );
}
