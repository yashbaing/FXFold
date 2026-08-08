import { Suspense } from "react";
import { LiveApp } from "@/components/LiveApp";
import { SiteHeader } from "@/components/SiteHeader";

export default function AppPage() {
  return (
    <>
      <SiteHeader compact />
      <main className="relative z-10 flex-1">
        <Suspense
          fallback={
            <div className="px-5 py-16 text-center text-muted md:px-10">Loading live clearing…</div>
          }
        >
          <LiveApp />
        </Suspense>
      </main>
    </>
  );
}
