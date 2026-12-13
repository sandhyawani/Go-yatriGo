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
  const navigate = useNavigate();
  const submitting = useRef(false);
  const pendingRequest = useRef(null);
  const draftSaved = useRef(false);
  const fileInputRef = useRef(null);
  const todayStr = new Date().toISOString().split("T")[0];

  const [formData, setFormData] = useState({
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
  });

  const [imagePreview, setImagePreview] = useState("");
  const [file, setFile] = useState(null);
  const [autoCoverOptions, setAutoCoverOptions] = useState([]);
  const [selectedAutoCoverIndex, setSelectedAutoCoverIndex] = useState(0);
  const [isFetchingAutoCover, setIsFetchingAutoCover] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeSection, setActiveSection] = useState("basics");
  const [showVerificationModal, setShowVerificationModal] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("createTripDraft");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setFormData((prev) => ({
          ...prev,
          ...parsed,
          description: parsed.description !== undefined && parsed.description !== null ? parsed.description : ""
        }));
        if (parsed.coverImage && !parsed.coverImage.startsWith("blob:")) {
            setImagePreview(parsed.coverImage);
        }
      } catch (e) {}
    }
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (draftSaved.current) return;
      const toSave = { ...formData, coverImage: file ? "" : formData.coverImage };
      localStorage.setItem("createTripDraft", JSON.stringify(toSave));
    }, 1000);
    return () => clearTimeout(timeout);
  }, [formData, file]);

  useEffect(() => {
    if (!formData.destination || file) {
      setAutoCoverOptions([]);
      return;
    }
    const timeoutId = setTimeout(async () => {
      setIsFetchingAutoCover(true);
      try {
