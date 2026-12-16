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
      className={`inline-flex items-center justify-center ${boxClass} rounded bg-[#FF4F1F]/15 border border-[#FF4F1F]/40 shrink-0`}
    >
      <svg
        viewBox="0 0 12 12"
        className={`${iconClass} fill-[#FF4F1F] ml-0.5`}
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
    <header className="sticky top-0 z-50 bg-[#111214]/95 backdrop-blur-md border-b border-[#2A2E37]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[60] focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-md focus:bg-[#FF4F1F] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#111214] focus:outline-none focus:ring-2 focus:ring-[#F5F7FA]"
      >
        Skip to main content
      </a>
      <div
        className={`${containerClass} mx-auto px-4 sm:px-6 lg:px-8 min-h-[68px] py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3`}
      >
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 min-h-[44px] rounded-md px-1 shrink-0 whitespace-nowrap text-[#F5F7FA] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
        >
          <BrandMark />
          <span className="font-display font-bold text-base sm:text-lg tracking-[-0.02em]">
            VidList Pro
          </span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="order-3 md:order-2 w-full md:w-auto flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 border-t border-[#22262E] md:border-t-0 pt-2 md:pt-0"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-2.5 sm:px-3 rounded-md text-sm whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] ${
                  isActive
                    ? "bg-[#191B1F] border border-[#2A2E37] text-[#F5F7FA] font-semibold"
                    : "border border-transparent text-[#9AA3B2] font-medium hover:text-[#F5F7FA] hover:bg-[#191B1F]"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#FF4F1F] shrink-0"
                  />
                )}
                <span>{item.label}</span>
                {item.badge && (
                  <span className="hidden sm:inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] bg-[#1D2027] border border-[#2A2E37] text-[#9AA3B2]">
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
              className="order-2 md:order-3 inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-[#191B1F] hover:bg-[#232730] border border-[#2A2E37] hover:border-[#3A404D] text-sm font-semibold whitespace-nowrap text-[#F5F7FA] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              Join Waitlist
            </a>
          ) : (
            <Link
              href={waitlistHref}
              className="order-2 md:order-3 inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-[#191B1F] hover:bg-[#232730] border border-[#2A2E37] hover:border-[#3A404D] text-sm font-semibold whitespace-nowrap text-[#F5F7FA] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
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
