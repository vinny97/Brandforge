"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export default function LegacyTestingCentreRoute({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  useEffect(() => {
    const query = searchParams.toString();
    router.replace(`${pathname.replace("/admin/testing", "/app/testing")}${query ? `?${query}` : ""}`);
  }, [pathname, router, searchParams]);
  return children;
}
