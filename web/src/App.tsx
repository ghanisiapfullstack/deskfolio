import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { DownloadSection } from "./components/DownloadSection";
import { FeatureAtelier } from "./components/FeatureAtelier";
import { HeroPlayground } from "./components/HeroPlayground";
import { LegalView } from "./components/LegalView";
import { DeskfolioMark, Navbar, type AppRoute } from "./components/Navbar";
import { PortalView } from "./components/PortalView";
import { TabletAppView } from "./components/TabletAppView";
import { REPO_URL } from "./data/themes";

const ROUTE_TITLES: Record<AppRoute, string> = {
  "/": "Deskfolio · Calm Editorial Desktop Wallpaper & Companion Portal",
  "/app": "Deskfolio Tablet · Live Dashboard",
  "/portal": "Connected Apps · Deskfolio",
  "/privacy": "Privacy Policy · Deskfolio",
  "/terms": "Terms of Service · Deskfolio",
};

function parseRoute(pathname: string): AppRoute {
  const normalized =
    pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (
    normalized === "/app" ||
    normalized === "/portal" ||
    normalized === "/privacy" ||
    normalized === "/terms"
  ) {
    return normalized;
  }
  return "/";
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseRoute(window.location.pathname),
  );

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    document.title = ROUTE_TITLES[route];
  }, [route]);

  const navigate = useCallback((nextRoute: AppRoute) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, "", nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  const handleFooterNav = (
    event: MouseEvent<HTMLAnchorElement>,
    target: AppRoute,
  ) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    navigate(target);
  };

  if (route === "/app") {
    return <TabletAppView onNavigate={navigate} />;
  }

  return (
    <div className="min-h-screen flex flex-col paper-grain text-[var(--ink)]">
      <Navbar route={route} onNavigate={navigate} />

      <main className="flex-1">
        {route === "/" && (
          <>
            <HeroPlayground onNavigate={navigate} />
            <FeatureAtelier />
            <DownloadSection onNavigate={navigate} />
          </>
        )}
        {route === "/portal" && <PortalView onNavigate={navigate} />}
        {route === "/privacy" && (
          <LegalView mode="privacy" onNavigate={navigate} />
        )}
        {route === "/terms" && <LegalView mode="terms" onNavigate={navigate} />}
      </main>

      <footer className="mt-auto px-4 sm:px-6 pb-10 pt-6">
        <div className="max-w-5xl mx-auto pt-6 border-t border-[var(--rule)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--ink-muted)]">
          <div className="inline-flex items-center gap-2.5">
            <DeskfolioMark className="w-5 h-5 shrink-0" />
            <span className="font-medium text-[var(--ink-secondary)]">
              Deskfolio · Local-First Desktop Utility
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <a
              href="/portal"
              onClick={(e) => handleFooterNav(e, "/portal")}
              className="hover:text-[var(--ink)] transition-colors duration-150"
            >
              Connected Apps
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleFooterNav(e, "/privacy")}
              className="hover:text-[var(--ink)] transition-colors duration-150"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleFooterNav(e, "/terms")}
              className="hover:text-[var(--ink)] transition-colors duration-150"
            >
              Terms
            </a>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--ink)] transition-colors duration-150"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
