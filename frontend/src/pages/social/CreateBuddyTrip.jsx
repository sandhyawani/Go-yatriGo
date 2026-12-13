import React, { useState, useContext, useRef, useEffect } from "react";
import axios from "../../api/axios";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../../context/authContext";
import { GROUP_CATEGORIES } from "../../constants/groupCategories";
import CustomSelect from "../../components/ui/CustomSelect";
import { MapPin, Calendar, Users, ArrowLeft, Globe, ShieldCheck, Camera, Check, Circle } from "lucide-react";
import { showToast } from "../../utils/showToast";
import { toast } from "sonner";
import moment from "moment";
import { isActuallyVerified } from "../../utils/verification";
import VerificationRequiredModal from "../../components/modals/VerificationRequiredModal";

// Persist the request ID before sending so a lost response or reload is safe.
function tripRequestKey(storageKey, signature, ref) {
  let prior = ref.current;
  try {
    prior = prior || JSON.parse(localStorage.getItem(storageKey));
  } catch { /* Private browsing can disable storage. */ }
  if (prior?.signature !== signature || !/^[a-f0-9]{24}$/.test(prior?.id || "")) {
    const bytes = window.crypto.getRandomValues(new Uint8Array(12));
    const id = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    prior = { signature, id };
  }
  ref.current = prior;
  try { localStorage.setItem(storageKey, JSON.stringify(prior)); } catch { /* Keep the in-memory ID. */ }
  return prior.id;
}

const CreateBuddyTrip = () => {
  const { user } = useContext(AuthContext);
  return <TripForm key={user?._id || user?.id || "guest"} user={user} />;
};

const TripForm = ({ user }) => {
  const navigate = useNavigate();
  const submitting = useRef(false);
  const pendingRequest = useRef(null);
  const draftSaved = useRef(false);
  const fileInputRef = useRef(null);
  const draftKey = "createTripDraft:" + (user?._id || user?.id);
  const uploadCache = useRef(null);
  const [activeSection, setActiveSection] = useState("basics");
  const todayStr = moment().format("YYYY-MM-DD");

  const [formData, setFormData] = useState(() => {
    const blank = {
    title: "",
    from: "",
    destination: "",
    startDate: "",
    endDate: "",
    description: "",
    maxMembers: 4,
    category: "Adventure",
    isPrivate: false,
    tags: [],
    budget: "",
    coverImage: ""
    };
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey));
      if (!draft || typeof draft !== "object") return blank;
      for (const key of ["title","from","destination","startDate","endDate","description","category","budget"]) {
        if (typeof draft[key] === "string") blank[key] = draft[key];
      }
      if (Array.isArray(draft.tags)) blank.tags = draft.tags.filter(t => typeof t === "string").slice(0,8);
      if (Number.isInteger(draft.maxMembers) && draft.maxMembers >= 2 && draft.maxMembers <= 500) blank.maxMembers = draft.maxMembers;
      blank.isPrivate = draft.isPrivate === true;
    } catch { /* Continue without a saved draft. */ }
    return blank;
  });

  const [imagePreview, setImagePreview] = useState("");
  const [file, setFile] = useState(null);
  const [autoCoverOptions, setAutoCoverOptions] = useState([]);
  const [selectedAutoCoverIndex, setSelectedAutoCoverIndex] = useState(0);
  const [isFetchingAutoCover, setIsFetchingAutoCover] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const [showVerificationModal, setShowVerificationModal] = useState(false);

  useEffect(() => {
    const changed = formData.title || formData.from || formData.destination || formData.startDate ||
      formData.endDate || formData.description || formData.tags.length || formData.budget ||
      formData.maxMembers !== 4 || formData.category !== "Adventure" || formData.isPrivate || formData.coverImage;
    setSaveStatus(changed ? "Saving…" : "");
    const timer = setTimeout(() => {
      if (draftSaved.current) return;
      try {
        if (!changed) { localStorage.removeItem(draftKey); return; }
        localStorage.setItem(draftKey, JSON.stringify({ ...formData, coverImage: file ? "" : formData.coverImage }));
        setSaveStatus(file ? "Draft saved without photo" : "Draft saved");
      } catch { setSaveStatus("Draft could not be saved"); }
    }, 650);
    return () => clearTimeout(timer);
