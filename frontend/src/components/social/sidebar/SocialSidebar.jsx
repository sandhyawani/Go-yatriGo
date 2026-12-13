import React, { Suspense, lazy } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { SidebarProvider } from "./SidebarProvider";
import DesktopSidebar from "./desktop/DesktopSidebar";
import MobileTopHeader from "./mobile/MobileTopHeader";
import MobileBottomNav from "./mobile/MobileBottomNav";
import MobileCreateDrawer from "./mobile/MobileCreateDrawer";
import CreateTravelMemoryModal from "../../modals/CreateTravelMemoryModal";
import CreateJourneyModal from "../../journey/CreateJourneyModal";
import NavigationTour from "../../tour/NavigationTour";
import { useSidebar } from "./SidebarProvider";

const NotificationPanel = lazy(() => import("./notifications/NotificationPanel"));
const SearchPanel = lazy(() => import("./search/SearchPanel"));

const SidebarLayout = ({ children }) => {
  const {
    isCreatePostOpen,
    setIsCreatePostOpen,
    isCreateJourneyOpen,
    setIsCreateJourneyOpen,
  } = useSidebar();
  const navigate = useNavigate();
  const location = useLocation();
  const isHomePage = location.pathname === "/";
  const isChat = location.pathname.startsWith("/social/chat");
  const fullHeight = isHomePage || isChat;

  const handleJourneyCreated = (newJourney) => {
    setIsCreateJourneyOpen(false);
    if (newJourney?._id) {
      navigate(`/social/journeys/${newJourney._id}`);
    }
  };

  // Only reset on route changes. Feed pagination and filters keep their position.
  const scrollArea = React.useRef(null);
  React.useLayoutEffect(() => {
    if (scrollArea.current && !location.hash) scrollArea.current.scrollTop = 0;
  }, [location.pathname, location.hash]);

  return (
    <div className="flex w-full min-w-0 flex-col lg:flex-row h-[100dvh] overflow-hidden bg-slate-100 selection:bg-brand/30">
      <style>{`
        /* ChatRoom normally requests the full viewport, including both mobile bars. */
        .gy-chat-frame > div > div[class~="h-[100dvh]"] { height: 100%; }
      `}</style>
      <DesktopSidebar />
      <MobileTopHeader />

      <main
        ref={scrollArea}
        id="main-scroll-container"
        className={`relative flex min-w-0 min-h-0 flex-1 flex-col bg-slate-100/70 overflow-x-hidden
          ${isChat ? "overflow-hidden" : isHomePage ? "overflow-y-auto lg:overflow-hidden" : "overflow-y-auto"}`}
      >
        <div className={`mx-auto flex w-full min-w-0 max-w-[1920px] shrink-0 flex-col
          ${fullHeight ? "h-full min-h-0" : "min-h-full"}`}>
          {children}
        </div>
      </main>

      <MobileBottomNav />
      <MobileCreateDrawer />

      <Suspense fallback={null}>
        <NotificationPanel />
        <SearchPanel />
      </Suspense>

      <CreateTravelMemoryModal
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
        onSuccess={() => navigate("/")}
      />

      <CreateJourneyModal
        isOpen={isCreateJourneyOpen}
        onClose={() => setIsCreateJourneyOpen(false)}
        onCreated={handleJourneyCreated}
      />

      <NavigationTour />
    </div>
  );
};

const SocialSidebarWrapper = ({ children }) => {
  return (
    <SidebarProvider>
      <SidebarLayout>{children}</SidebarLayout>
    </SidebarProvider>
  );
};

export default SocialSidebarWrapper;
