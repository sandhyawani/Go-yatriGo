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
  }, [formData, file, draftKey]);

  useEffect(() => {
    let current = true;
    setAutoCoverOptions([]);
    setIsFetchingAutoCover(false);
    if (!formData.destination.trim() || file || !isActuallyVerified(user)) return;
    const timeoutId = setTimeout(async () => {
      setIsFetchingAutoCover(true);
      try {
        const res = await axios.get(`/journeys/auto-cover-preview?destination=${encodeURIComponent(formData.destination)}&category=${encodeURIComponent(formData.category)}`);
        if (current && res.data?.success) {
          setAutoCoverOptions(res.data.urls || (res.data.url ? [res.data.url] : []));
          setSelectedAutoCoverIndex(0);
        }
      } catch (err) {
        console.error("Failed to fetch auto cover preview", err);
      } finally {
        if (current) setIsFetchingAutoCover(false);
      }
    }, 1500);
    return () => { current = false; clearTimeout(timeoutId); };
  }, [formData.destination, formData.category, file, user]);

  useEffect(() => {
    const handleScroll = () => {
      const sections = ["basics", "plan", "rules"];
      let current = "basics";
      for (const section of sections) {
        const el = document.getElementById(section);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= window.innerHeight / 2.5) {
            current = section;
          }
        }
      }
      setActiveSection(current);
    };
    const container = document.getElementById("main-scroll-container") || window;
    handleScroll();
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, []);

  const datesOK = Boolean(formData.startDate && formData.endDate &&
    moment(formData.startDate, "YYYY-MM-DD", true).isValid() &&
    moment(formData.endDate, "YYYY-MM-DD", true).isValid() &&
    formData.startDate >= todayStr && formData.startDate <= formData.endDate);
  const budgetOK = formData.budget === "" || (/^\d+(?:\.\d{1,2})?$/.test(formData.budget) && Number.isFinite(Number(formData.budget)));
  const isFormValid = Boolean(formData.title.trim() && formData.from.trim() && formData.destination.trim() &&
    datesOK && budgetOK && formData.description.length <= 500);
  const cover = imagePreview || autoCoverOptions[selectedAutoCoverIndex];

  const predefinedTags = [
    "luxury", "budget", "students", "family", "photography",
    "spiritual", "trekking", "roadtrip", "weekend", "foodie"
  ];

  const tagIcons = {
    luxury: "✨", budget: "💰", students: "🎓", family: "👨‍👩‍👧", photography: "📸",
    spiritual: "🧘", trekking: "🏔️", roadtrip: "🚗", weekend: "🌅", foodie: "🍜"
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    const val = type === "checkbox" ? checked : value;

    setFormData((prev) => {
      const updated = { ...prev, [name]: val };

      return updated;
    });
  };

  const handleTagToggle = (tag) => {
    setFormData((prev) => {
      if (prev.tags.includes(tag)) {
        return { ...prev, tags: prev.tags.filter((t) => t !== tag) };
      }
      if (prev.tags.length >= 8) return prev;
      return { ...prev, tags: [...prev.tags, tag] };
    });
  };

  const handleImageChange = (e) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(selectedFile.type)) {
      return showToast.error("Choose a JPG, PNG, WebP or GIF photo");
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      return showToast.error("Image size should be less than 5MB");
    }

    uploadCache.current = null;
    setFile(selectedFile);
    e.target.value = "";
  };

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const removeImage = () => {
    setImagePreview("");
    uploadCache.current = null;
    setFile(null);
    setFormData((prev) => ({ ...prev, coverImage: "" }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submitting.current || draftSaved.current) return;
    if (!isFormValid) {
      showToast.error("Please complete all required fields");
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    let toastId = toast.loading("Creating your adventure...");

    try {
      let imageUrl = formData.coverImage;
      if (!file && !imageUrl && autoCoverOptions.length > 0) {
        imageUrl = autoCoverOptions[selectedAutoCoverIndex];
      }

      if (file) {
        if (uploadCache.current?.file !== file) {
          const body = new FormData();
          body.append("image", file);
          const upload = await axios.post("/upload", body, { withCredentials: true });
          if (!upload.data?.success || !upload.data.url) throw new Error("Could not upload the photo. Retry or remove it.");
          uploadCache.current = { file, url: upload.data.url };
        }
        imageUrl = uploadCache.current.url;
      }

      const storageKey = "pendingBuddyTrip:" + (user._id || user.id);
      // Exclude the uploaded URL, which can change on a retry.
      const signature = JSON.stringify([formData.title.trim(), formData.from.trim(),
        formData.destination.trim(), formData.startDate, formData.endDate]);
      const idempotencyKey = tripRequestKey(storageKey, signature, pendingRequest);
      const payload = {
        idempotencyKey,
        title: formData.title,
        destination: formData.destination,
        from: formData.from,
        startDate: formData.startDate,
        endDate: formData.endDate,
        description: typeof formData.description === "string" ? formData.description.trim() : (formData.description || ""),
        coverImage: imageUrl,
        journeyType: "Group",
        privacy: formData.isPrivate ? "Private" : "Public",
        maxMembers: formData.maxMembers,
        sourceType: "explore",
        category: formData.category,
        budget: Number(formData.budget || 0),
        isExplorePrivate: formData.isPrivate,
        tags: formData.tags
      };

      const res = await axios.post("/journeys", payload, {
        withCredentials: true
      });

      if (!res.data?.success) throw new Error("Trip creation was not confirmed. Retry the same draft.");
      {
        draftSaved.current = true;
        try {
          localStorage.removeItem(draftKey);
          if (JSON.parse(localStorage.getItem(storageKey))?.id === idempotencyKey) {
            localStorage.removeItem(storageKey);
          }
        } catch { /* The server has already saved the trip. */ }
        toast.success(res.status === 200 ? "Trip already saved." : "Trip created successfully!", { id: toastId });
        navigate(formData.isPrivate ? "/social/journeys" : "/social/buddy");
      }
    } catch (err) {
      if (err.response?.status === 403 && err.response?.data?.code === "VERIFICATION_REQUIRED") {
        toast.dismiss(toastId);
        setShowVerificationModal(true);
      } else {
        toast.error(err.response?.data?.message || err.message || "Failed to create trip", {
          id: toastId
        });
      }
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const getDurationString = () => {
    if (formData.startDate && formData.endDate) {
      const start = moment(formData.startDate);
      const end = moment(formData.endDate);
      if (start.isValid() && end.isValid() && start.isSameOrBefore(end)) {
        const days = end.diff(start, 'days') + 1;
        return `${days} day${days > 1 ? 's' : ''} · ${start.format('MMM D')}–${end.format('MMM D')}`;
      }
    }
    return "Select valid dates";
  };

  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  if (!isActuallyVerified(user)) {
    return (
      <VerificationRequiredModal
        isOpen={true}
        onClose={() => {
          if (window.history.length > 1) {
            navigate(-1);
          } else {
            navigate("/social/buddy");
          }
        }}
        actionName="Host Trips"
        verificationStatus={user?.verificationStatus || "unverified"}
        rejectionReason={user?.verificationNote || ""}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background text-text-primary font-sans pb-28 lg:pb-12 selection:bg-primary-100 selection:text-primary-900 relative">
      <div className="absolute top-0 left-0 right-0 h-48 bg-gradient-to-b from-primary-50/70 to-transparent pointer-events-none z-0" />

      {/* Sticky Header */}
      <div className="sticky top-0 z-50 bg-white/90 backdrop-blur-xl border-b border-slate-200/70 shadow-2xs">
        <div className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 min-h-[60px] sm:min-h-[72px] py-2.5 sm:py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <button
              onClick={() => {
                if (window.history.length > 1) {
                  navigate(-1);
                } else {
                  navigate("/social/buddy");
                }
              }}
              className="p-2 rounded-xl hover:bg-slate-100 text-text-primary transition-colors shrink-0 cursor-pointer"
              title="Go back"
            >
              <ArrowLeft className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-text-primary tracking-tight truncate font-heading">
                Create New Trip
              </h1>
              <p className="text-[11px] font-medium text-text-muted hidden sm:block">
                Plan your adventure & find travel buddies
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {saveStatus && <span role="status" className="text-xs font-medium text-text-muted hidden md:inline-block bg-slate-100 px-2.5 py-1 rounded-lg">
              {saveStatus}
            </span>}
            <button
              disabled={!isFormValid || isSubmitting}
              onClick={handleSubmit}
              className={`px-4 py-2 rounded-xl text-xs sm:text-[13px] font-bold transition-all hidden lg:flex items-center gap-1.5 ${
                isFormValid && !isSubmitting
                  ? "bg-primary-600 hover:bg-primary-700 text-white shadow-sm shadow-primary-600/25 active:scale-95 cursor-pointer"
                  : "bg-slate-100 text-text-muted cursor-not-allowed"
              }`}
            >
              {isSubmitting ? "Launching..." : "Launch Trip →"}
            </button>
          </div>
        </div>

        {/* Multi-step Header */}
        <div className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 min-h-[46px] py-2.5 flex items-center gap-1.5 sm:gap-3 overflow-x-auto no-scrollbar border-t border-slate-100">
          {[
            { id: "basics", num: "01", label: "Basics" },
            { id: "plan", num: "02", label: "Trip Plan" },
            { id: "rules", num: "03", label: "Crew & Rules" }
          ].map((step, idx, arr) => (
            <div key={step.id} className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => scrollToSection(step.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold tracking-wide transition-all cursor-pointer ${
                  activeSection === step.id
                    ? "text-primary-700 bg-primary-50 font-extrabold"
                    : "text-text-muted hover:text-text-secondary hover:bg-slate-50"
                }`}
              >
                <span>{step.num}</span> <span>{step.label}</span>
              </button>
              {idx < arr.length - 1 && <span className="text-slate-300 mx-1">→</span>}
            </div>
          ))}
        </div>
      </div>

      <main className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 relative z-10">
        <form aria-busy={isSubmitting} onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          
          <fieldset disabled={isSubmitting} className="min-w-0 lg:col-span-8 space-y-6 sm:space-y-8">
            
            {/* Step 1: Basics */}
            <section id="basics" className="scroll-mt-36 space-y-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-text-primary tracking-tight font-heading">
                  Trip details
                </h2>
              </div>

              <div className="bg-surface rounded-2xl p-5 sm:p-6 shadow-xs border border-slate-200/80 space-y-5">
                
                <div className="w-full">
                  <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                    Trip Title
                  </label>
                  <input
                    aria-label="Trip title" name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="e.g. Weekend Escape to Manali"
                    className="input-field"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                      Starting from
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                      <input
                        aria-label="Starting city" name="from"
                        value={formData.from}
                        onChange={handleInputChange}
                        placeholder="Departure city"
                        className="input-field !pl-10"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                      Going to
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                      <input
                        aria-label="Destination" name="destination"
                        value={formData.destination}
                        onChange={handleInputChange}
                        placeholder="Destination city"
                        className="input-field !pl-10"
                      />
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-4">
                  <div className="flex flex-wrap items-center gap-3.5">
                    {cover ? (
                      <img src={cover} alt="Trip cover" className="w-20 h-14 rounded-lg object-cover shrink-0 border border-slate-200" />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-primary-50 flex items-center justify-center shrink-0">
                        <Camera className="w-5 h-5 text-brand" />
                      </div>
                    )}
                    <div className="flex-1 min-w-[140px]">
                      <p className="font-bold text-sm text-text-primary">Cover photo <span className="text-xs font-normal text-text-muted">(optional)</span></p>
                      <p className="text-xs text-slate-600 mt-0.5">{isFetchingAutoCover ? "Finding cover photos…" : "JPG, PNG, WebP or GIF · Up to 5 MB"}</p>
                    </div>
                    <input type="file" hidden ref={fileInputRef} accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleImageChange}/>
                    <button type="button" className="bg-white rounded-xl border border-slate-200 hover:bg-slate-50 px-3.5 py-2 text-brand text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                      onClick={() => fileInputRef.current?.click()}>{file ? "Change" : "Upload"}</button>
                    {file && <button type="button" className="text-rose-600 hover:text-rose-700 text-xs sm:text-sm font-semibold px-2 py-2 cursor-pointer" onClick={removeImage}>Remove</button>}
                  </div>
                  {!file && autoCoverOptions.length > 1 && <div className="flex gap-2.5 overflow-x-auto pt-3.5 pb-1">
                    {autoCoverOptions.map((url,idx) => <button type="button" key={idx} onClick={() => setSelectedAutoCoverIndex(idx)}
                      aria-label={"Choose cover " + (idx + 1)} aria-pressed={idx === selectedAutoCoverIndex}
                      className={`shrink-0 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${idx===selectedAutoCoverIndex ? "border-brand shadow-xs" : "border-transparent opacity-80 hover:opacity-100"}`}>
                      <img src={url} alt="" className="w-16 h-12 object-cover"/>
                    </button>)}
                  </div>}
                </div>
              </div>
            </section>

            {/* Step 2: Trip Plan */}
            <section id="plan" className="scroll-mt-36 space-y-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-text-primary tracking-tight font-heading">
                  Trip plan
                </h2>
              </div>

              <div className="bg-surface rounded-2xl p-5 sm:p-6 shadow-xs border border-slate-200/80 space-y-5">
                <div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                        Start date
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                        <input
                          type="date"
                          aria-label="Start date" name="startDate"
                          value={formData.startDate}
                          min={todayStr}
                          onChange={handleInputChange}
                          className="input-field !pl-10"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                        End date
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                        <input
                          type="date"
                          aria-label="End date" name="endDate"
                          value={formData.endDate}
                          min={formData.startDate || todayStr}
                          onChange={handleInputChange}
                          className="input-field !pl-10"
                        />
                      </div>
                    </div>
                  </div>
                  {formData.startDate && formData.startDate < todayStr && <p role="alert" className="text-red-700 text-xs mt-2">Choose today or a future start date.</p>}
                  {formData.endDate && formData.startDate > formData.endDate && <p role="alert" className="text-red-700 text-xs mt-2">End date must be on or after the start date.</p>}
                  {datesOK && (
                    <p className="text-[11px] font-bold text-primary-600 mt-2.5 inline-block px-2.5 py-1 rounded-lg bg-primary-50 border border-primary-100">
                      {getDurationString()}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                    Estimated budget <span className="text-[10px] font-normal normal-case text-text-muted">(Optional)</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-text-muted pointer-events-none">₹</span>
                    <input
                      name="budget"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      aria-label="Estimated budget"
                      value={formData.budget}
                      onChange={handleInputChange}
                      placeholder="Leave blank to split costs"
                      className="input-field !pl-9"
                    />
                  </div>
                  {!budgetOK && <span role="alert" className="text-red-700 text-xs mt-1.5 block">Enter a non-negative amount with up to two decimal places.</span>}
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                    Trip description <span className="text-[10px] font-normal normal-case text-text-muted">(Optional)</span>
                  </label>
                  <textarea
                    aria-label="Description" name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    maxLength={500}
                    rows="3"
                    placeholder="Describe planned activities and destinations..."
                    className="input-field resize-none"
                  />
                  <div className="flex justify-end items-center mt-1.5">
                    <span className={`text-[11px] font-semibold ${(formData.description?.length || 0) > 500 ? "text-rose-500" : "text-text-muted"}`}>
                      {formData.description?.length || 0}/500
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider">
                      Trip type
                    </label>
                    <span className="text-[11px] font-medium text-text-muted">
                      {formData.tags.length > 0 ? `${formData.tags.length}/8 selected` : "Up to 8"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {predefinedTags.map((tag) => {
                      const isSelected = formData.tags?.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleTagToggle(tag)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 cursor-pointer ${
                            isSelected
                              ? "bg-primary-50 text-primary-700 border-primary-300 shadow-2xs"
                              : "bg-white text-text-secondary border-slate-200 hover:border-primary-200 hover:bg-slate-50"
                          }`}
                        >
                          <span>{tagIcons[tag] || "🏷️"}</span>
                          <span className="capitalize">{tag}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Step 3: Crew & Rules */}
            <section id="rules" className="scroll-mt-36 space-y-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-text-primary tracking-tight font-heading">
                  Who's joining?
                </h2>
              </div>

              <div className="bg-surface rounded-2xl p-5 sm:p-6 shadow-xs border border-slate-200/80 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                      Group size
                    </label>
                    <div className="inline-flex items-center gap-2 p-1 rounded-xl bg-slate-50 border border-slate-200/80">
                      <button
                        type="button"
                        aria-label="Decrease group size"
                        onClick={() => setFormData((p) => ({ ...p, maxMembers: Math.max(2, p.maxMembers - 1) }))}
                        className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center hover:bg-slate-100 text-text-secondary font-bold transition-colors cursor-pointer"
                      >
                        −
                      </button>
                      <div className="text-sm font-bold text-text-primary min-w-[96px] text-center">
                        {formData.maxMembers} travelers
                      </div>
                      <button
                        type="button"
                        aria-label="Increase group size"
                        onClick={() => setFormData((p) => ({ ...p, maxMembers: Math.min(500, p.maxMembers + 1) }))}
                        className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center hover:bg-slate-100 text-text-secondary font-bold transition-colors cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                      Category
                    </label>
                    <CustomSelect
                      id="category"
                      name="category"
                      value={formData.category}
                      onChange={handleInputChange}
                      options={["Adventure", ...GROUP_CATEGORIES]}
                      placeholder="Select category"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-2">
                    Trip visibility
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div role="button" tabIndex={0} aria-pressed={!formData.isPrivate} onKeyDown={e => { if (["Enter", " "].includes(e.key)) { e.preventDefault(); e.currentTarget.click(); } }}
                      onClick={() => setFormData((p) => ({ ...p, isPrivate: false }))}
                      className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
                        !formData.isPrivate ? "border-primary-500 bg-primary-50/30 shadow-2xs" : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex justify-between items-center mb-1.5">
                        <div className="flex items-center gap-2">
                          <Globe className={`w-4 h-4 ${!formData.isPrivate ? "text-primary-600" : "text-text-muted"}`} />
                          <h3 className={`text-sm font-bold ${!formData.isPrivate ? "text-primary-900" : "text-text-primary"}`}>
                            Open Group
                          </h3>
                        </div>
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center ${!formData.isPrivate ? "bg-primary-500 text-white" : "border border-slate-300"}`}>
                          {!formData.isPrivate && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                      <p className="text-xs text-text-muted leading-relaxed">Travelers can discover this trip in Explore.</p>
                    </div>

                    <div role="button" tabIndex={0} aria-pressed={formData.isPrivate} onKeyDown={e => { if (["Enter", " "].includes(e.key)) { e.preventDefault(); e.currentTarget.click(); } }}
                      onClick={() => setFormData((p) => ({ ...p, isPrivate: true }))}
                      className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
                        formData.isPrivate ? "border-primary-500 bg-primary-50/30 shadow-2xs" : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex justify-between items-center mb-1.5">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className={`w-4 h-4 ${formData.isPrivate ? "text-primary-600" : "text-text-muted"}`} />
                          <h3 className={`text-sm font-bold ${formData.isPrivate ? "text-primary-900" : "text-text-primary"}`}>
                            Private group
                          </h3>
                        </div>
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center ${formData.isPrivate ? "bg-primary-500 text-white" : "border border-slate-300"}`}>
                          {formData.isPrivate && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                      <p className="text-xs text-text-muted leading-relaxed">Private trips are hidden from Explore.</p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-text-muted text-xs font-medium">
                    <span>🔒</span>
                    <span>Roster locks when journey starts.</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Mobile Bottom Sticky Action Bar */}
            <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-text-primary truncate">
                  {formData.title?.trim() || "New Trip"}
                </p>
                <p className="text-[11px] text-text-muted truncate">
                  {formData.destination?.trim() ? `📍 ${formData.destination}` : "Fill required fields"}
                </p>
              </div>
              <button
                type="button"
                disabled={!isFormValid || isSubmitting}
                onClick={handleSubmit}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                  isFormValid && !isSubmitting
                    ? "bg-primary-600 hover:bg-primary-700 text-white shadow-sm shadow-primary-600/25 active:scale-95 cursor-pointer"
                    : "bg-slate-100 text-text-muted cursor-not-allowed"
                }`}
              >
                {isSubmitting ? "Launching..." : "Launch Trip →"}
              </button>
            </div>
          </fieldset>

          {/* Desktop Sidebar Summary */}
          <div className="hidden lg:block lg:col-span-4 lg:sticky lg:top-[136px] lg:max-h-[calc(100dvh-152px)] lg:overflow-y-auto order-last">
            <div className="bg-surface rounded-2xl p-5 sm:p-6 shadow-xs border border-slate-200/80 flex flex-col">
              <h3 className="text-[11px] font-bold text-text-muted uppercase tracking-wider mb-4">
                Trip Preview
              </h3>
              
              {cover && <img className="w-full h-32 object-cover rounded-xl mb-3.5 border border-slate-100" src={cover} alt="Selected trip cover"/>}
              <h4 className="text-lg font-bold text-text-primary break-words mb-1">{formData.title.trim() || "Your trip"}</h4>
              <p className="text-sm text-slate-600 mb-5">{budgetOK && Number(formData.budget)>0 ? "₹" + Number(formData.budget).toLocaleString("en-IN") + " estimated" : "Split costs"}</p>
              <div className="space-y-4 mb-5">
                <div className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4 text-primary-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">Route</p>
                    <p className={`text-sm ${(formData.from.trim() || formData.destination.trim()) ? "text-text-primary font-bold" : "text-slate-400 font-medium"}`}>
                      {formData.from.trim() || "Start"} → {formData.destination.trim() || "Destination"}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">Dates</p>
                    <p className={`text-sm ${datesOK ? "text-text-primary font-bold" : "text-slate-400 font-medium"}`}>
                      {datesOK ? getDurationString() : "Add valid dates"}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-brand-50 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 text-brand" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">Group</p>
                    <p className="text-sm font-bold text-text-primary">Up to {formData.maxMembers} travelers</p>
                    <p className="text-[11px] text-text-muted">{formData.category} · {!formData.isPrivate ? "Open Group" : "Private group"}</p>
                  </div>
                </div>
              </div>

              {formData.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-4 mb-4 border-b border-slate-100">
                  {formData.tags.map((tag) => (
                    <span key={tag} className="px-2 py-0.5 rounded-md bg-slate-100 text-text-secondary text-[11px] font-medium capitalize">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="text-xs font-bold text-text-primary">Checklist</h4>
                  <span className="text-[11px] font-semibold text-text-muted">
                    {[Boolean(formData.title.trim()), Boolean(formData.from.trim()), Boolean(formData.destination.trim()), datesOK].filter(Boolean).length}/4 ready
                  </span>
                </div>
                <ul className="space-y-2 text-xs">
                  {[
                    { label: "Trip title", done: Boolean(formData.title?.trim()) },
                    { label: "Starting city", done: Boolean(formData.from?.trim()) },
                    { label: "Destination", done: Boolean(formData.destination?.trim()) },
                    { label: "Dates", done: datesOK }
                  ].map((item) => (
                    <li key={item.label} className={`flex items-center gap-2 ${item.done ? "text-emerald-600 font-semibold" : "text-text-muted"}`}>
                      {item.done ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />}
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </form>
      </main>

      {showVerificationModal && (
        <VerificationRequiredModal
          isOpen={showVerificationModal}
          onClose={() => setShowVerificationModal(false)}
          actionName="Host Trips"
          verificationStatus={user?.verificationStatus || "unverified"}
          rejectionReason={user?.verificationNote || ""}
        />
      )}
    </div>
  );
};

export default CreateBuddyTrip;