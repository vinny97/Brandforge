"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

export default function LegacyTestingCentreRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    router.replace(pathname.replace("/admin/testing", "/app/testing"));
  }, [pathname, router]);
  return children;
}
