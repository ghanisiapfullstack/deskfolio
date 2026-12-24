import type { MouseEvent } from "react";
import { Download } from "lucide-react";
import { WIN_EXE_DOWNLOAD_URL } from "../data/themes";

export type AppRoute = "/" | "/app" | "/portal" | "/privacy" | "/terms";

export interface NavbarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

interface NavItem {
  label: string;
  route: AppRoute;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", route: "/" },
  { label: "Tablet App", route: "/app" },
  { label: "Connected Apps", route: "/portal" },
  { label: "Privacy", route: "/privacy" },
];

export function DeskfolioMark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="8" fill="#1E1D1A" />
      <rect x="6" y="7" width="8" height="18" rx="2" fill="#FFFDF9" />
      <rect x="16" y="7" width="10" height="8" rx="2" fill="#B45E38" />
      <rect x="16" y="17" width="10" height="8" rx="2" fill="#E3DCD0" />
    </svg>
  );
}

export function Navbar({ route, onNavigate }: NavbarProps) {
  const handleLinkClick = (
    event: MouseEvent<HTMLAnchorElement>,
    target: AppRoute,
  ) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    onNavigate(target);
  };

  const handleDownloadClick = () => {
    const notifyDownload = () => {
      window.dispatchEvent(
        new CustomEvent("deskfolio:download-started", {
          detail: { file: "Deskfolio-0.1.0-x64-setup.exe" },
        })
      );
    };

    if (route !== "/") {
      onNavigate("/");
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          notifyDownload();
          document
            .getElementById("download")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
      });
      return;
    }

    notifyDownload();
    document
      .getElementById("download")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <header className="sticky top-3 z-40 px-3 sm:px-6">
      <nav
        aria-label="Primary navigation"
        className="max-w-5xl mx-auto rounded-2xl sm:rounded-full border border-[var(--border)] bg-[var(--paper-surface)]/92 backdrop-blur-md shadow-[0_10px_30px_-20px_rgba(30,29,26,0.28),0_1px_2px_rgba(30,29,26,0.05)] px-3 sm:px-3.5 py-2"
      >
        <div className="flex items-center justify-between gap-2">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, "/")}
            className="tactile-btn inline-flex items-center gap-2.5 rounded-full py-1 pl-0.5 pr-2 text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <DeskfolioMark className="w-7 h-7 shrink-0" />
            <span className="text-[15px] font-semibold tracking-tight">
              Deskfolio
            </span>
          </a>

          <div className="hidden sm:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.route === route ||
                (item.route === "/privacy" && route === "/terms");
              return (
                <a
                  key={item.route}
                  href={item.route}
                  aria-current={isActive ? "page" : undefined}
                  onClick={(e) => handleLinkClick(e, item.route)}
                  className={`tactile-btn inline-flex items-center min-h-[36px] px-3.5 rounded-full text-[13.5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    isActive
                      ? "bg-[var(--paper-subtle)] text-[var(--ink)] font-semibold"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--paper-subtle)] font-medium"
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </div>

          <a
            href={WIN_EXE_DOWNLOAD_URL}
            download="Deskfolio-0.1.0-x64-setup.exe"
            onClick={handleDownloadClick}
            className="tactile-btn inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 sm:px-4 rounded-full bg-[var(--ink)] text-[var(--accent-ink)] hover:bg-[var(--accent)] text-[13px] font-medium cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Download .exe</span>
          </a>
        </div>

        <div className="flex sm:hidden items-center justify-between gap-1 mt-2 pt-2 border-t border-[var(--rule)]">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.route === route ||
              (item.route === "/privacy" && route === "/terms");
            return (
              <a
                key={item.route}
                href={item.route}
                aria-current={isActive ? "page" : undefined}
                onClick={(e) => handleLinkClick(e, item.route)}
                className={`tactile-btn flex-1 text-center inline-flex items-center justify-center min-h-[36px] px-2 rounded-xl text-xs whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                  isActive
                    ? "bg-[var(--paper-subtle)] text-[var(--ink)] font-semibold"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--paper-subtle)] font-medium"
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
