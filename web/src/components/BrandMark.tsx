type Props = {
  className?: string;
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg" | "hero";
};

const sizes = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-16 w-16",
  hero: "h-28 w-28 md:h-40 md:w-40",
};

export function BrandMark({ className = "", showWordmark = false, size = "md" }: Props) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <svg
        className={`${sizes[size]} shrink-0`}
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden={!showWordmark}
        role={showWordmark ? "img" : "presentation"}
      >
        {showWordmark ? <title>FXFold</title> : null}
        <defs>
          <linearGradient id="goldFold" x1="40" y1="20" x2="180" y2="180" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E8C872" />
            <stop offset="45%" stopColor="#C9A227" />
            <stop offset="100%" stopColor="#8F6F12" />
          </linearGradient>
          <linearGradient id="forestF" x1="40" y1="20" x2="120" y2="180" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1F5A42" />
            <stop offset="100%" stopColor="#0E3428" />
          </linearGradient>
        </defs>
        <path fill="url(#forestF)" d="M48 28h78v22H74v36h44v20H74v58H48V28z" />
        <path
          fill="url(#goldFold)"
          d="M118 34l34-14 30 28-40 42 40 42-30 28-34-14 28-36-28-36 28-36z"
        />
        <path fill="#A8841A" opacity="0.35" d="M118 98l28-36 18 16-28 36-18-16z" />
        <path fill="#F0D789" opacity="0.45" d="M146 62l22-8 8 10-18 22-12-24z" />
      </svg>
      {showWordmark ? (
        <span
          className={`font-display tracking-tight ${
            size === "sm" ? "text-xl" : size === "md" ? "text-2xl" : "text-3xl"
          }`}
        >
          <span className="font-bold text-forest">FX</span>
          <span className="font-medium text-charcoal">Fold</span>
        </span>
      ) : null}
    </span>
  );
}

export function BrandDivider({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`} aria-hidden>
      <span className="h-px flex-1 bg-charcoal/15" />
      <svg width="14" height="14" viewBox="0 0 24 24" className="text-gold">
        <path
          fill="currentColor"
          d="M12 1.5l2.2 6.8H21l-5.4 3.9 2.1 6.8L12 15.9l-5.7 3.1 2.1-6.8L3 8.3h6.8L12 1.5z"
        />
      </svg>
      <span className="h-px flex-1 bg-charcoal/15" />
    </div>
  );
}
