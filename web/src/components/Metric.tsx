"use client";

import { motion } from "framer-motion";

export function Metric({
  label,
  value,
  hint,
  accent = "charcoal",
  large = false,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: "charcoal" | "forest" | "gold" | "coral";
  large?: boolean;
}) {
  const color =
    accent === "forest"
      ? "text-forest"
      : accent === "gold"
        ? "text-gold-deep"
        : accent === "coral"
          ? "text-coral"
          : "text-charcoal";

  return (
    <div className="min-w-0">
      <div className="mb-1 text-[11px] uppercase tracking-[0.18em] text-muted">{label}</div>
      <motion.div
        key={value}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className={`metric-value font-display font-semibold ${color} ${large ? "text-4xl md:text-5xl" : "text-2xl md:text-3xl"}`}
      >
        {value}
      </motion.div>
      {hint ? <div className="mt-1 text-xs text-muted">{hint}</div> : null}
    </div>
  );
}
