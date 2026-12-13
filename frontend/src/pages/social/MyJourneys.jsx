import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { Compass, Plus, Sparkles, Mail, Calendar, Navigation, BookOpen, Layers, ChevronRight, ChevronDown, MapPin, XCircle, Clock, Check, ShieldCheck } from "lucide-react";
import { hubDates, hubSource, hubStatus, invitationState } from "../../utils/journeyHub";
import axiosInstance from "../../api/axios";
import JourneyCard from "../../components/journey/JourneyCard";
import JourneyInvitationCard from "../../components/journey/JourneyInvitationCard";
import SafeCheckInModal from "../../components/journey/SafeCheckInModal";
import { useAuth } from "../../context/authContext";

import { useSidebar } from "../../components/social/sidebar/SidebarProvider";

const MyJourneys = () => {
  const { user } = useAuth();
  const myUserId = user?._id || user?.id;

  const [journeys, setJourneys] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [activeTab, setActiveTab] = useState("all");
  const [loading, setLoading] = useState(true);
  const [viewAllCompleted, setViewAllCompleted] = useState(false);
  const [viewAllJourneys, setViewAllJourneys] = useState(false);
  const [showPastInvites, setShowPastInvites] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("all");

  const { openCreateJourney } = useSidebar() || {};
  const [checkInJourney, setCheckInJourney] = useState(null);

  const handleOpenCreateJourney = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (openCreateJourney) {
      openCreateJourney();
    }
  };

  const [failure, setFailure] = useState({ trips: false, invitations: false });
  const [invitesLoading, setInvitesLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const inflight = useRef(null);
  const fetchJourneys = useCallback(() => {
    inflight.current?.abort();
    const controller = new AbortController();
    inflight.current = controller;
    const { signal } = controller;
    const load = async (url, field, apply, busy, key) => {
      busy(true);
      try {
        const { data } = await axiosInstance.get(url, { signal });
        if (signal.aborted) return;
        if (!data?.success || !Array.isArray(data[field])) throw new Error("Invalid response");
        const unique = new Map();
        for (const row of data[field]) if (row?._id) unique.set(String(row._id), row);
        apply(Array.from(unique.values()));
        setFailure(prev => ({ ...prev, [key]: false }));
      } catch {
        if (!signal.aborted) setFailure(prev => ({ ...prev, [key]: true }));
      } finally {
        if (!signal.aborted) busy(false);
      }
    };
    load("/journeys/my", "journeys", setJourneys, setLoading, "trips");
    load("/journeys/invitations/my?status=all", "invitations", setInvitations, setInvitesLoading, "invitations");
  }, []);

  useEffect(() => {
    setJourneys([]);
    setInvitations([]);
    fetchJourneys();
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => { clearInterval(timer); inflight.current?.abort(); };
  }, [myUserId, fetchJourneys]);

  useEffect(() => {
    setViewAllCompleted(false);
    setViewAllJourneys(false);
    setSourceFilter("all");
  }, [activeTab]);

  const visibleInvites = invitations.filter(inv => inv.journeyId?._id);
  const activeInvitations = visibleInvites.filter(inv => invitationState(inv, now) === "pending");
  const pastInvitations = visibleInvites.filter(inv => invitationState(inv, now) !== "pending");
  const getJourneyStatusKey = journey => hubStatus(journey, now);
  const order = ["active", "upcoming", "completed", "cancelled"];
  const wanted = activeTab === "Ongoing" ? "active" : activeTab.toLowerCase();
  const tabRows = journeys.filter(j => wanted === "all" || getJourneyStatusKey(j) === wanted);
  const filteredJourneys = tabRows.filter(j => sourceFilter === "all" || hubSource(j) === sourceFilter)
    .sort((a,b) => {
      const phase = getJourneyStatusKey(a);
      const priority = order.indexOf(phase) - order.indexOf(getJourneyStatusKey(b));
      if (priority) return priority;
      return phase === "completed" || phase === "cancelled"
        ? new Date(b.endDate || b.startDate) - new Date(a.endDate || a.startDate)
        : new Date(a.startDate) - new Date(b.startDate);
    });
  const activeJourney = filteredJourneys.find(j => getJourneyStatusKey(j) === "active");
  const invitesTab = activeTab === "Invites";
  const failed = invitesTab ? failure.invitations : failure.trips;
  const waiting = invitesTab ? invitesLoading : loading;

  const upcomingCount = journeys.filter(j => getJourneyStatusKey(j) === "upcoming").length;
  const activeCount = journeys.filter(j => getJourneyStatusKey(j) === "active").length;
  const completedCount = journeys.filter(j => getJourneyStatusKey(j) === "completed").length;
  const cancelledCount = journeys.filter(j => getJourneyStatusKey(j) === "cancelled").length;

  const tabs = [
  {
    id: "all",
    label: "All Journeys",
    count: journeys.length,
    icon: <Layers className="w-3.5 h-3.5" />
  },
  {
    id: "Invites",
    label: "Invites",
    count: activeInvitations.length,
    icon: <Mail className="w-3.5 h-3.5" />,
    highlightCount: activeInvitations.length > 0
  },
  {
    id: "Upcoming",
    label: "Upcoming",
    count: upcomingCount,
    icon: <Calendar className="w-3.5 h-3.5" />
  },
  {
    id: "Ongoing",
    label: "Active",
    count: activeCount,
    icon: <Navigation className="w-3.5 h-3.5" />
  },
  {
    id: "Completed",
    label: "Completed",
    count: completedCount,
    icon: <BookOpen className="w-3.5 h-3.5" />
  },
  {
    id: "Cancelled",
    label: "Cancelled",
    count: cancelledCount,
    icon: <XCircle className="w-3.5 h-3.5" />
  }];

  return (
    <div className="min-h-full bg-background pb-6">
      <div className="lg:hidden pt-1 pb-1">
        <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand to-brand-400 text-white flex items-center justify-center shadow-xs shrink-0">
                <BookOpen className="w-5 h-5 stroke-[2]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-base font-black text-text-primary tracking-tight leading-tight truncate">
                    Journey Hub
                  </h1>
                  <span className="bg-primary-50 text-brand text-[9.5px] font-black uppercase px-2 py-0.5 rounded-full border border-primary-200/60 shrink-0">
                    {journeys.length} {journeys.length === 1 ? "Trip" : "Trips"}
                  </span>
                </div>
                <p className="text-[10.5px] text-text-muted font-semibold mt-0.5 truncate">
                  {upcomingCount} Upcoming • {activeCount} Active • {completedCount} Done
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenCreateJourney}
              className="btn-primary !min-h-[38px] !py-1.5 !px-3.5 !text-xs !tracking-wider flex items-center gap-1.5 shrink-0 shadow-xs active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Plan</span>
            </button>
          </div>
        </div>
      </div>

      <div className="hidden lg:block max-w-7xl mx-auto pt-1">
        <div className="relative overflow-hidden bg-white rounded-3xl p-6 border border-slate-200/80 shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
          <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-primary-200/20 via-primary-100/10 to-transparent rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand to-brand-400 text-white flex items-center justify-center shadow-md shadow-brand/20 shrink-0">
                <BookOpen className="w-7 h-7 stroke-[2]" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-black text-text-primary tracking-tight font-heading">
                    Journey Hub
                  </h1>
                  <span className="bg-primary-50 text-brand text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-primary-200/60 font-sans shadow-xs">
                    {journeys.length} {journeys.length === 1 ? "Journey" : "Journeys"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-2 font-sans">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-900 bg-sky-50/90 px-2.5 py-0.5 rounded-full border border-sky-200/80 shadow-2xs">
                    <Clock className="w-3 h-3 text-sky-600" />
                    {upcomingCount} Upcoming
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-cyan-950 bg-cyan-50/90 px-2.5 py-0.5 rounded-full border border-cyan-200/80 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
                    {activeCount} Active
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 bg-slate-50 px-2.5 py-0.5 rounded-full border border-slate-200/80 shadow-2xs">
                    <Check className="w-3 h-3 text-slate-500 stroke-[2.5]" />
                    {completedCount} Completed
                  </span>
                  {cancelledCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-700 bg-rose-50/80 px-2.5 py-0.5 rounded-full border border-rose-200/60 shadow-2xs">
                      <XCircle className="w-3 h-3 text-rose-500" />
                      {cancelledCount} Cancelled
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 font-sans">
              <Link
                to="/profile"
                className="btn-secondary !min-h-[44px] !py-2.5 !px-4 !text-xs !font-bold inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-brand" /> My Profile
              </Link>
              <button
                type="button"
                onClick={handleOpenCreateJourney}
                className="btn-primary !min-h-[44px] !py-2.5 !px-5 !text-xs !tracking-wider inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4 stroke-[3]" /> Launch Journey
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto pt-4 lg:pt-6 space-y-6">

        <div className="sticky top-0 lg:top-auto z-20 pt-2 lg:pt-0 bg-background/90 lg:bg-transparent backdrop-blur-md -mx-4 sm:mx-0">
          <div className="w-full overflow-x-auto scrollbar-none pb-1">
            <div className="flex w-max min-w-full px-4 sm:px-0 sm:justify-start">
              <div className="tabs-container shrink-0">
                {tabs.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`tab-btn select-none shrink-0 ${
                        isActive ? "tab-btn-active" : "tab-btn-inactive"
                      }`}
                    >
                      <span className={isActive ? "text-white" : "text-text-muted"}>
                        {tab.icon}
                      </span>
                      <span>{tab.label}</span>
                      {tab.count !== undefined && (
                        <span
                          className={`px-1.5 py-0.5 text-[9.5px] rounded-md font-extrabold ${
                            tab.highlightCount
                              ? "bg-rose-500 text-white animate-pulse"
                              : isActive
                              ? "bg-white/20 text-white"
                              : "bg-primary-50 text-brand"
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {failed && !waiting && (
          <div role="alert" className="flex items-center justify-between gap-3 p-4 rounded-xl bg-white text-sm">
            Could not refresh {invitesTab ? "invitations" : "journeys"}.
            <button type="button" className="btn-primary" onClick={fetchJourneys}>Retry</button>
          </div>
        )}
        {waiting ?
        <div className="py-16 text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-brand-50 flex items-center justify-center text-brand">
              <Compass className="w-6 h-6 text-brand animate-spin" />
            </div>
            <p className="text-xs font-semibold text-text-muted">
              {invitesTab ? "Loading invitations…" : "Loading journeys…"}
            </p>
          </div> :
        failed && !(invitesTab ? visibleInvites.length : journeys.length) ? null :
        activeTab === "Invites" ?
        <>
            {activeInvitations.length === 0 ?
          <div className="py-14 text-center bg-surface rounded-[var(--radius-card)] border border-border-default/60 p-6 max-w-sm mx-auto space-y-3 shadow-soft">
                <div className="w-12 h-12 bg-brand-50 text-brand rounded-xl flex items-center justify-center mx-auto text-xl">
                  📨
                </div>
                <h3 className="text-base font-semibold text-text-primary">
                  No active invitations
                </h3>
                <p className="text-[11px] text-text-muted max-w-xs mx-auto leading-relaxed">
                  Active pending invitations to plan or join journeys will appear here.
                </p>
              </div> :

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 sm:gap-6">
                {activeInvitations.map((inv) =>
            <JourneyInvitationCard
            key={inv._id}
            invitation={inv}
            onAction={(id, action) => {
              setInvitations((prev) =>
              prev.map((i) =>
              i._id === id ?
              { ...i, status: action === "accepted" ? "accepted" : "rejected" } :
              i
              )
              );
              if (action === "accepted") {
                fetchJourneys();
              }
            }} />

            )}
              </div>}

            {pastInvitations.length > 0 && (
              <div className="mt-6 border-t border-border-default pt-6">
                <button
            type="button"
            onClick={() => setShowPastInvites(!showPastInvites)}
            className="flex items-center gap-2 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors">

                  <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${showPastInvites ? "rotate-180" : ""}`} />

                  <span>Past Invitations ({pastInvitations.length})</span>
                </button>
                {showPastInvites && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 sm:gap-6 mt-3">
                    {pastInvitations.map((inv) => (
                      <JourneyInvitationCard
                        key={inv._id}
                        invitation={inv}
                        onAction={(id, action) => {
                          setInvitations((prev) =>
                            prev.map((i) =>
                              i._id === id
                                ? { ...i, status: action === "accepted" ? "accepted" : "rejected" }
                                : i
                            )
                          );
                          if (action === "accepted") {
                            fetchJourneys();
                          }
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

          </> :
        journeys.length === 0 ?
        <div className="py-14 text-center bg-surface rounded-[var(--radius-card)] border border-border-default/60 p-6 max-w-sm mx-auto space-y-3 shadow-soft">
            <div className="w-12 h-12 bg-brand-50 text-brand rounded-xl flex items-center justify-center mx-auto text-xl">
              🗺️
            </div>
            <h3 className="text-base font-semibold text-text-primary">
              {activeTab === "Ongoing" ?
            "No active journeys right now" :
            activeTab === "Upcoming" ?
            "No upcoming journeys" :
            activeTab === "Completed" ?
            "No completed journeys" :
            "No journeys here yet"}
            </h3>
            <p className="text-[11px] text-text-muted max-w-xs mx-auto leading-relaxed">
              {activeTab === "Ongoing" ?
            "You don't have any active journeys right now. Launch a new journey to get started." :
            "Create your collaborative journey workspace and invite your travel group to plan together."}
            </p>
            <button
              type="button"
              onClick={handleOpenCreateJourney}
              className="btn-primary !min-h-[42px] !py-2.5 !px-5 !text-xs !tracking-wider inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" /> Launch Journey
            </button>
          </div> :

        activeTab === "Completed" && viewAllCompleted ?
        <div className="space-y-8 animate-fade-in bg-white border border-slate-200/80 p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <button
            onClick={() => setViewAllCompleted(false)}
            className="inline-flex items-center gap-1.5 text-xs font-black text-brand hover:text-brand transition-colors">

                ← Back to overview
              </button>
              <h2 className="text-sm font-black text-text-muted uppercase tracking-widest">
                Full Completed Archive
              </h2>
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="text-base font-black text-text-primary flex items-center gap-2">
                  👥 Explore Trips
                </h3>
                <p className="text-xs text-text-muted font-medium">
                  Trips you joined or hosted via Explore Travel Groups
                </p>
              </div>

              {filteredJourneys.filter((j) => j.sourceType === "explore").length === 0 ?
            <div className="py-10 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 p-6">
                  <p className="text-xs text-text-muted font-semibold">No completed explore trips yet.</p>
                </div> :

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 sm:gap-6 font-sans">
                  {filteredJourneys.filter((j) => j.sourceType === "explore").map((j) =>
              <JourneyCard
              key={j._id}
              journey={j}
              onCheckInClick={(item) => setCheckInJourney(item)} />

              )}
                </div>}

            </div>

            <div className="space-y-4 pt-6 border-t border-slate-200/60">
              <div>
                <h3 className="text-base font-black text-text-primary flex items-center gap-2">
                  🎒 Journeys with Trip Mates
                </h3>
                <p className="text-xs text-text-muted font-medium">
                  Collaborative private journeys planned and shared with your trip mates
                </p>
              </div>

              {filteredJourneys.filter((j) => j.sourceType !== "explore").length === 0 ?
            <div className="py-10 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 p-6">
                  <p className="text-xs text-text-muted font-semibold">No completed journeys with trip mates yet.</p>
                </div> :

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 sm:gap-6 font-sans">
                  {filteredJourneys.filter((j) => j.sourceType !== "explore").map((j) =>
              <JourneyCard
              key={j._id}
              journey={j}
              onCheckInClick={(item) => setCheckInJourney(item)} />

              )}
                </div>}

            </div>
          </div> :

        <div className="space-y-6">
            {activeTab === "Ongoing" && activeJourney &&
          <>
                <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-7 shadow-xl border border-slate-800/80 mb-4 relative overflow-hidden animate-fade-in">
                  <div className="absolute right-6 top-1/2 -translate-y-1/2 opacity-5 pointer-events-none hidden md:block">
                    <Compass className="w-40 h-40 text-white animate-spin-slow" />
                  </div>
                  <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping"></span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 bg-cyan-500/15 px-2.5 py-0.5 rounded-full border border-cyan-400/30 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" /> Journey Underway
                        </span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white m-0">
                        {(() => {
                          const { currentDay, durationDays } = hubDates(activeJourney, now);
                          return durationDays ? activeJourney.title + " · Day " + currentDay + " of " + durationDays : activeJourney.title;
                        })()}
                      </h2>
                      <p className="text-xs text-slate-300 font-semibold flex items-center gap-2 m-0">
                        <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span>{activeJourney.from ? `${activeJourney.from} ` : ""}{activeJourney.from && "→"} {activeJourney.destination}</span>
                        <span className="opacity-40">•</span>
                        <span className="text-slate-300">
                          {activeJourney.safetyState?.nextExpectedMilestone
                            ? `Next: ${activeJourney.safetyState.nextExpectedMilestone}`
                            : activeJourney.safetyState?.isSafetyComplete
                            ? "All milestones completed"
                            : "Safety check-in ready"}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <Link
                        to={`/social/journeys/${activeJourney._id}`}
                        className="px-5 py-2.5 bg-white hover:bg-slate-100 text-slate-900 font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-sm transition-all active:scale-95 flex items-center gap-1.5"
                      >
                        Open Journey
                      </Link>
                      <button
                        onClick={() => setCheckInJourney(activeJourney)}
                        className="px-5 py-2.5 bg-brand hover:bg-brand-dark text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-md shadow-brand/20 transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
                      >
                        Check In
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-6">
                  <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center text-lg shrink-0">
                      <Clock className="w-5 h-5 text-sky-600" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black text-text-muted uppercase tracking-wide">Next Milestone</span>
                      <p className="text-xs font-black text-text-primary m-0 truncate max-w-[180px]">
                        {activeJourney.safetyState?.nextExpectedMilestone || (activeJourney.safetyState?.isSafetyComplete ? "Complete" : "Ready")}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-600 flex items-center justify-center text-lg shrink-0">
                      <ShieldCheck className="w-5 h-5 text-cyan-600" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black text-text-muted uppercase tracking-wide">Safety Checkpoints</span>
                      <p className="text-xs font-black text-text-primary m-0">
                        {activeJourney.safetyState?.completedMilestones?.length ?? 0} completed
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center text-lg shrink-0">
                      <Compass className="w-5 h-5 text-brand" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black text-text-muted uppercase tracking-wide">Journey Activity</span>
                      <p className="text-xs font-black text-text-primary m-0">
                        {activeJourney.timeline?.length ?? 0} {activeJourney.timeline?.length === 1 ? "Update" : "Updates"}
                      </p>
                    </div>
                  </div>
                </div>
              </>}

            {(() => {
            const showFilter = new Set(tabRows.map(hubSource)).size > 1 || sourceFilter !== "all";
            const displayList = activeTab === "Completed" || !viewAllJourneys ?
            filteredJourneys.slice(0, 3) :
            filteredJourneys;

            if (!filteredJourneys.length && sourceFilter !== "all") {
              return <div className="p-5 text-center">No journeys match this filter. <button className="text-brand font-bold" onClick={() => setSourceFilter("all")}>Clear filter</button></div>;
            }
            if (filteredJourneys.length === 0) {
              return (
                <div className="py-14 text-center bg-surface rounded-[var(--radius-card)] border border-border-default/60 p-6 max-w-sm mx-auto space-y-3 shadow-soft">
                  <div className="w-12 h-12 bg-brand-50 text-brand rounded-xl flex items-center justify-center mx-auto text-xl">
                    🗺️
                  </div>
                  <h3 className="text-base font-semibold text-text-primary">
                    {activeTab === "Ongoing" ? "No active journeys right now" :
                     activeTab === "Upcoming" ? "No upcoming journeys" :
                     activeTab === "Completed" ? "No completed journeys" :
                     activeTab === "Cancelled" ? "No cancelled journeys" :
                     "No journeys found"}
                  </h3>
                  <p className="text-[11px] text-text-muted max-w-xs mx-auto leading-relaxed">
                    {activeTab === "Ongoing" ? "You don't have any active journeys right now." :
                     activeTab === "Completed" ? "You haven't completed any journeys yet." :
                     "Try adjusting your filters or create a new journey."}
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenCreateJourney}
                    className="btn-primary !min-h-[42px] !py-2.5 !px-5 !text-xs !tracking-wider inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" /> Launch Journey
                  </button>
                </div>
              );
            }

            return (
              <>
                  {showFilter &&
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <p className="text-xs font-bold text-text-muted">
                        {filteredJourneys.length} {filteredJourneys.length === 1 ? "journey" : "journeys"}
                      </p>
                      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                        {[
                          { key: "all", label: "All" },
                          { key: "friends", label: "👥 Friends" },
                          { key: "explore", label: "🌍 Explore" },
                          { key: "solo", label: "👤 Solo" },
                        ].map(opt => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => { setViewAllJourneys(false); setSourceFilter(opt.key); }}
                            className={`tab-pill shrink-0 ${
                              sourceFilter === opt.key
                                ? "tab-pill-active"
                                : "tab-pill-inactive"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>}

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 sm:gap-6">
                    {displayList.map((j) =>
                  <JourneyCard
                  key={j._id}
                  journey={j}
                  onCheckInClick={(item) => setCheckInJourney(item)} />
                  )}
                  </div>
                </>);

          })()}
            {activeTab === "Completed" && filteredJourneys.length > 3 && (
              <div className="flex justify-center pt-2">
                <button
                  onClick={() => setViewAllCompleted(true)}
                  className="px-6 py-3 bg-white border border-slate-200 text-text-primary hover/80 font-bold text-xs uppercase tracking-wider rounded-2xl shadow-xs transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
                >
                  <span>View All Completed Trips</span>
                  <ChevronRight className="w-4 h-4 text-text-muted" />
                </button>
              </div>
            )}

            {activeTab !== "Completed" && filteredJourneys.length > 3 && !viewAllJourneys && (
              <div className="flex justify-center pt-2">
                <button
                  onClick={() => setViewAllJourneys(true)}
                  className="px-6 py-3 bg-white border border-slate-200 text-text-primary hover/80 font-bold text-xs uppercase tracking-wider rounded-2xl shadow-xs transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
                >
                  <span>View More Journeys ({filteredJourneys.length - 3} more)</span>
                  <ChevronRight className="w-4 h-4 text-text-muted" />
                </button>
              </div>
            )}

          </div>}

      </div>

      <SafeCheckInModal
        journey={checkInJourney}
        isOpen={Boolean(checkInJourney)}
        onClose={() => setCheckInJourney(null)}

        onSuccess={() => {
          fetchJourneys();
        }}
      />

    </div>);

};

export default MyJourneys;
