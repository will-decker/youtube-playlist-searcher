import Link from "next/link";

export type NavRoute = "/" | "/search" | "/tools" | "/guides" | "/library";

const NAV_ITEMS: Array<{
  href: Exclude<NavRoute, "/">;
  label: string;
  badge?: string;
}> = [
  { href: "/search", label: "Free Search" },
  { href: "/tools", label: "Tools" },
  { href: "/guides", label: "Guides" },
  { href: "/library", label: "Library", badge: "Beta" },
];

export function BrandMark({ size = "md" }: { size?: "sm" | "md" }) {
  const boxClass = size === "sm" ? "w-5 h-5" : "w-6 h-6";
  const iconClass = size === "sm" ? "w-2.5 h-2.5" : "w-3 h-3";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center ${boxClass} rounded bg-signal/15 border border-signal/40 shrink-0`}
    >
      <svg
        viewBox="0 0 12 12"
        className={`${iconClass} fill-signal ml-0.5`}
        focusable="false"
      >
        <polygon points="2,1.5 10.5,6 2,10.5" />
      </svg>
    </span>
  );
}

export interface SiteHeaderProps {
  activePath?: NavRoute;
  maxWidth?: "default" | "wide";
  showWaitlistCta?: boolean;
}

export default function SiteHeader({
  activePath,
  maxWidth = "default",
  showWaitlistCta = true,
}: SiteHeaderProps) {
  const containerClass =
    maxWidth === "wide" ? "max-w-[1440px]" : "max-w-6xl";
  const waitlistHref = activePath === "/" ? "#waitlist" : "/#waitlist";

  return (
    <header className="sticky top-0 z-50 bg-suite-canvas/95 backdrop-blur-md border-b border-suite-hairline">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[60] focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-md focus:bg-signal focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-suite-canvas focus:outline-none focus:ring-2 focus:ring-ink-primary"
      >
        Skip to main content
      </a>
      <div
        className={`${containerClass} mx-auto px-4 sm:px-6 lg:px-8 min-h-[68px] py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3`}
      >
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 min-h-[44px] rounded-md px-1 shrink-0 whitespace-nowrap text-ink-primary hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
        >
          <BrandMark />
          <span className="font-display font-bold text-base sm:text-lg tracking-[-0.02em]">
            VidList Pro
          </span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="order-3 md:order-2 w-full md:w-auto flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 border-t border-suite-subtle md:border-t-0 pt-2 md:pt-0"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-2.5 sm:px-3 rounded-md text-sm whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal ${
                  isActive
                    ? "bg-suite-surface border border-suite-hairline text-ink-primary font-semibold"
                    : "border border-transparent text-ink-secondary font-medium hover:text-ink-primary hover:bg-suite-surface"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-signal shrink-0"
                  />
                )}
                <span>{item.label}</span>
                {item.badge && (
                  <span className="hidden sm:inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] bg-suite-elevated border border-suite-hairline text-ink-secondary">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {showWaitlistCta ? (
          activePath === "/" ? (
            <a
              href={waitlistHref}
              className="order-2 md:order-3 inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-suite-surface hover:bg-suite-raised border border-suite-hairline hover:border-suite-strong text-sm font-semibold whitespace-nowrap text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
            >
              Join Waitlist
            </a>
          ) : (
            <Link
              href={waitlistHref}
              className="order-2 md:order-3 inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-suite-surface hover:bg-suite-raised border border-suite-hairline hover:border-suite-strong text-sm font-semibold whitespace-nowrap text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
            >
              Join Waitlist
            </Link>
          )
        ) : (
          <div className="hidden md:block order-3 w-[112px]" aria-hidden="true" />
        )}
      </div>
    </header>
  );
}
