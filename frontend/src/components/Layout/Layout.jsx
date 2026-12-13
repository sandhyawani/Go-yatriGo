import React, { useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import Footer from "../footer/Footer";
import SocialSidebar from "./SocialSidebar";
import AdminSidebar from "./AdminSidebar";
import AdminNavbar from "../navbar/AdminNavbar";
import RouteTour from "../../router/RouteTour";
import { AuthContext } from "../../context/authContext";
import AudioManager from "../../utils/AudioManager";

const Layout = () => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const [adminNavOpen, setAdminNavOpen] = useState(false);

  const isAuthPage =
    location.pathname === "/login" ||
    location.pathname === "/register" ||
    location.pathname === "/forgot-password" ||
    location.pathname.startsWith("/reset-password");

  const hasNavigation = user && !isAuthPage;
  const isChatPage = location.pathname.startsWith("/social/chat");
  const isHomePage = location.pathname === "/";
  const isBuddyDetailPage = location.pathname.startsWith("/social/buddy/") && location.pathname !== "/social/buddy/new";
  // These pages already include their own responsive content gutters.
  const isTripEditor = location.pathname === "/social/buddy/new";
  const isExplore = location.pathname === "/social/buddy" || location.pathname === "/social/explore";
  const socialSpacing = isChatPage
    ? "gy-chat-frame h-full min-h-0 overflow-hidden"
    : isHomePage
    ? "flex flex-col pt-2 lg:py-3 lg:h-full lg:min-h-0 lg:overflow-hidden"
    : isTripEditor
    ? "lg:pt-3"
    : isExplore
    ? "px-4 sm:px-3 lg:px-2 pt-3 lg:pt-4"
    : "px-4 sm:px-5 lg:px-6 py-3 lg:py-4";
  const secondaryAdminRoutes = ["/users", "/userpage", "/update", "/adduser"];
  const isAdminWorkspace =
  Boolean(user?.isAdmin) && (
  location.pathname === "/admin" ||
  location.pathname.startsWith("/admin/") ||
  secondaryAdminRoutes.includes(location.pathname));

  useEffect(() => {
    setAdminNavOpen(false);
    AudioManager.stopAll();
  }, [location.pathname]);

  if (isAdminWorkspace) {
    return (
      <div className="flex min-h-[100dvh] flex-col lg:flex-row isolate bg-brand-dark w-full">
        <AdminSidebar isOpen={adminNavOpen} onClose={() => setAdminNavOpen(false)} />
        <main className="flex-1 w-full min-w-0 relative z-navbar lg:ml-[240px] lg:w-[calc(100%-240px)] bg-white min-h-screen flex flex-col">
          <AdminNavbar onOpenMenu={() => setAdminNavOpen(true)} />
          <div className="w-full">
            <RouteTour />
          </div>
        </main>
      </div>
    );
  }

  if (hasNavigation) {
    return (
      <SocialSidebar>
        <div className={`w-full min-w-0 shrink-0 ${socialSpacing}`}>
          <RouteTour />
        </div>
        {!isBuddyDetailPage && !isChatPage && !isHomePage && <Footer />}
      </SocialSidebar>
    );
  }

  return (
    <div className="flex min-h-[100dvh] flex-col lg:flex-row isolate bg-background max-w-[1920px] mx-auto w-full lg:h-screen lg:overflow-hidden">
      <main
        id="main-scroll-container"
        className={`flex-1 w-full min-w-0 relative z-navbar ${
          isChatPage ? "" : "overflow-x-hidden"
        } ${
          isChatPage
            ? "p-0 lg:h-screen lg:overflow-hidden"
            : "px-4 sm:px-5 lg:px-6 py-4 lg:h-screen lg:overflow-y-auto"
        }`}
      >
        <div className="w-full">
          <RouteTour />
        </div>
        {hasNavigation && !isBuddyDetailPage && !isChatPage && <Footer />}
      </main>
    </div>
  );
};

export default Layout;
