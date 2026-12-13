import { showToast } from "../utils/showToast";
import React, {
useState,
useEffect,
useContext,
useRef,
useCallback,
useMemo } from
"react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { AuthContext } from "../context/authContext";

import AudioManager from "../utils/AudioManager";
import { MessageSquare, X, MapPin, Compass, UserPlus, Sparkles, Bell, Loader2, ShieldAlert, Camera } from "lucide-react";
import moment from "moment";
import { motion, AnimatePresence } from "framer-motion";
import axios from "../api/axios";
import { SocketContext } from "../context/SocketContext";
import { SOCKET_EVENTS } from "../constants/socketEvents";
import Swal from "sweetalert2";
import CreateDispatchModal from "../components/modals/CreateDispatchModal";
import DispatchViewer from "../components/story/DispatchViewer";
import RightSidebar from "../components/home/RightSidebar";
import Card from "../components/common/Card";
import ReportModal from "../components/modals/ReportModal";
import DispatchBar from "../components/home/DispatchBar";
import FeedCard from "../components/home/FeedCard";
import JourneyStatusWidget from "../components/home/JourneyStatusWidget";
import ExplorerDashboardWidget from "../components/home/ExplorerDashboardWidget";
import LocationDiscoveryWidget from "../components/home/LocationDiscoveryWidget";
import TravelWeatherWidget from "../components/home/TravelWeatherWidget";
import UpcomingTripsWidget from "../components/home/UpcomingTripsWidget";
import { resolveRelationship } from "../utils/relationshipResolver";
import { useTripMates } from "../hooks/useTripMates";
import { normalizeJourneyStatus } from "../utils/journeyLifecycle";
import { useQueryClient } from "@tanstack/react-query";
import { useRecentMemoriesQuery, useHomeSideDataQuery } from "../hooks/queries/useHomeData";
import { useScrollRestoration } from "../hooks/useScrollRestoration";
import followService from "../services/followService";

const formatLocation = (location) => {
  if (!location) return "";
  const parts = location.split(",").map((p) => p.trim());
  const shortLoc = parts.slice(0, 2).join(", ");
  return shortLoc.length > 30 ? shortLoc.slice(0, 27) + "..." : shortLoc;
};

const PostSkeleton = () =>
<div className="card overflow-hidden animate-pulse">
    <div className="p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-full bg-secondary-200" />
      <div className="space-y-2 flex-1">
        <div className="h-3 bg-secondary-200 rounded w-32" />
        <div className="h-2 bg-background rounded w-20" />
      </div>
    </div>
    <div className="w-full h-[380px] object-cover bg-background" />
    <div className="p-5 space-y-4">
      <div className="flex gap-4">
        <div className="w-6 h-6 rounded bg-secondary-200" />
        <div className="w-6 h-6 rounded bg-secondary-200" />
        <div className="w-6 h-6 rounded bg-secondary-200" />
      </div>
      <div className="space-y-2">
        <div className="h-3 bg-secondary-200 rounded w-3/4" />
        <div className="h-3 bg-secondary-200 rounded w-1/2" />
      </div>
    </div>
  </div>;

const StorySkeleton = () =>
<div className="w-20 h-28 sm:w-24 sm:h-32 rounded-2xl bg-background relative overflow-hidden shrink-0 animate-pulse border border-border">
    <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/50 to-transparent" />
  </div>;

const notifIcon = (type) => {
  if (type === "post_like")
  return <span className="text-sm leading-none">✨</span>;
  if (type === "post_comment")
  return <MessageSquare className="w-3.5 h-3.5 text-brand" />;
  if (type === "follow" || type === "new_follower")
  return <UserPlus className="w-3.5 h-3.5 text-success" />;
  if (type === "story_reply")
  return <Sparkles className="w-3.5 h-3.5 text-warning" />;
  return <Bell className="w-3.5 h-3.5 text-text-muted" />;
};

const getAllComments = (post) => {
  return Array.isArray(post?.comments) ? post.comments : [];
};

const getVisibleComments = (post) => {
  return getAllComments(post).filter(
  (comment) => !comment.hidden && !comment.deleted
  );
};
