import { LiveApp } from "@/components/LiveApp";
import { SiteHeader } from "@/components/SiteHeader";

export default function AppPage() {
  return (
    <>
      <SiteHeader compact />
      <main className="relative z-10 flex-1">
        <LiveApp />
      </main>
    </>
  );
}
