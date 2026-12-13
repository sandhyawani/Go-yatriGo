import React, {
  useState,
  useEffect,
  useContext,
  useRef,
  useCallback
} from "react";
import axios from "../../api/axios";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Users, 
  Plus, 
  Compass, 
  BadgeCheck, 
  ChevronDown, 
  CalendarClock, 
  Flame, 
  Star, 
  Clock, 
  Check, 
  ChevronLeft,
  Search,
  X,
  Sparkles,
  MapPin,
  SlidersHorizontal,
  RotateCcw
} from "lucide-react";
import { showToast } from "../../utils/showToast";
import CustomSelect from "../../components/ui/CustomSelect";
import { AuthContext } from "../../context/authContext";
import TripCard from "../../components/social/TripCard";
import { GROUP_CATEGORIES } from "../../constants/groupCategories";
import { INDIAN_STATES_AND_CITIES } from "../../constants/locationData";
import {
  STATUS_DISPLAY_LABELS,
  STATUS_DROPDOWN_OPTIONS,
  normalizeFilterStatus,
  normalizeJourneyStatus
} from "../../utils/journeyLifecycle";

const CATEGORY_EMOJI_MAP = {
  "All": "🌐",
  "Trekking": "⛰️",
  "Roadtrip": "🚗",
  "Heritage & Culture": "🏛️",
  "Spiritual": "🛕",
  "Beach": "🏖️",
  "Wildlife & Safari": "🦁",
  "Backpacking": "🎒",
  "Wellness & Retreat": "🧘",
  "City Exploration": "🏙️",
  "Journey": "✈️"
};

function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
}

function mergeTripPages(previous, incoming) {
  const byId = new Map();
  for (const trip of [...previous, ...incoming]) {
    byId.set(trip._id || trip.id || trip, trip);
  }
  return Array.from(byId.values());
}

const TravelBuddyHub = () => {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchQuery, setSearchQuery] = useState(
  searchParams.get("search") || ""
  );
  const debouncedSearchQuery = useDebounce(searchQuery, 400);

  const selectedCategory = searchParams.get("category") || "All";
  const selectedStatus = normalizeFilterStatus(searchParams.get("status"));
  const rawSort =
    searchParams.get("sortBy") ||
    sessionStorage.getItem("explore_sortBy") ||
    "Starting Soon";
  const selectedSort = [
    "Starting Soon",
    "Trending",
    "Popular",
    "Highest Rated",
