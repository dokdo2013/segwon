import { ToastProvider, TooltipProvider } from "@dokdo2013/hana-ui-react";
import { RouterProvider, useRouter } from "./router";
import { MapPage } from "./pages/MapPage";
import { RankingPage } from "./pages/RankingPage";
import { AboutPage } from "./pages/AboutPage";
import { TermsPage } from "./pages/TermsPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { LocationPage } from "./pages/LocationPage";

function RouteView() {
  const { route } = useRouter();
  if (route === "ranking") return <RankingPage />;
  if (route === "about") return <AboutPage />;
  if (route === "terms") return <TermsPage />;
  if (route === "privacy") return <PrivacyPage />;
  if (route === "location") return <LocationPage />;
  return <MapPage />;
}

export function App() {
  return (
    <TooltipProvider delay={400}>
      <ToastProvider>
        <RouterProvider>
          <RouteView />
        </RouterProvider>
      </ToastProvider>
    </TooltipProvider>
  );
}
