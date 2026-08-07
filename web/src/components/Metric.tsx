"use client";

import { motion } from "framer-motion";

export function Metric({
  label,
  value,
  hint,
  accent = "foam",
  large = false,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: "foam" | "gulf" | "sand" | "coral";
  large?: boolean;
}) {
  const color =
    accent === "gulf"
      ? "text-gulf-bright"
      : accent === "sand"
        ? "text-sand-bright"
        : accent === "coral"
          ? "text-coral"
          : "text-foam";

  return (
    <div className="min-w-0">
      <div className="mb-1 text-[11px] uppercase tracking-[0.18em] text-foam-dim">{label}</div>
      <motion.div
        key={value}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className={`metric-value font-display font-semibold ${color} ${large ? "text-4xl md:text-5xl" : "text-2xl md:text-3xl"}`}
      >
        {value}
      </motion.div>
      {hint ? <div className="mt-1 text-xs text-foam-dim">{hint}</div> : null}
    </div>
  );
}
