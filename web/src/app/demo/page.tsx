import { DemoApp } from "@/components/DemoApp";
import { SiteHeader } from "@/components/SiteHeader";

export default function DemoPage() {
  return (
    <>
      <SiteHeader compact />
      <main className="relative z-10 flex-1">
        <DemoApp />
      </main>
    </>
  );
}
