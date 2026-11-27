"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackAnalyticsEvent } from "@/lib/firebase";

export function AnalyticsProvider() {
  const pathname = usePathname();

  useEffect(() => {
    trackAnalyticsEvent("page_view", {
      page_path: pathname || "/",
      page_title: document.title,
    });
  }, [pathname]);

  return null;
}
