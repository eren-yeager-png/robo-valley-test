"use client";

// Keeps a Student Dashboard page current without a redeploy or a manual reload: when the student comes back to the tab, and once a
// minute while it is visible, the page's server data is read again (router.refresh keeps what is on screen until the new data is
// there, so nothing flashes). A new project, club activity, published result or certificate then simply appears.
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LiveRefresh({ everyMs = 60_000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const refresh = (force: boolean) => {
      if (document.visibilityState !== "visible") return;
      if (!force && Date.now() - last < 5_000) return;
      last = Date.now();
      router.refresh();
    };
    const onShow = () => refresh(false);
    const timer = setInterval(() => refresh(true), everyMs);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
    };
  }, [router, everyMs]);
  return null;
}
