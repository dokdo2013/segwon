import * as React from "react";

export type AppRoute = "map" | "ranking" | "about" | "terms" | "privacy" | "location";

export function matchRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/ranking" || clean === "/ranking.html") return "ranking";
  if (clean === "/about" || clean === "/about.html") return "about";
  if (clean === "/terms" || clean === "/terms.html") return "terms";
  if (clean === "/privacy" || clean === "/privacy.html") return "privacy";
  if (clean === "/location" || clean === "/location.html") return "location";
  return "map";
}

interface RouterCtx {
  route: AppRoute;
  pathname: string;
  navigate: (to: string) => void;
}

const Context = React.createContext<RouterCtx>({
  route: "map",
  pathname: "/",
  navigate: () => {},
});

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [pathname, setPathname] = React.useState(() => window.location.pathname);

  React.useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = React.useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    if (url.pathname === window.location.pathname && url.search === window.location.search) return;
    window.history.pushState(null, "", url.pathname + url.search);
    setPathname(url.pathname);
    window.scrollTo(0, 0);
  }, []);

  const value = React.useMemo<RouterCtx>(
    () => ({ route: matchRoute(pathname), pathname, navigate }),
    [pathname, navigate],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useRouter() {
  return React.useContext(Context);
}
