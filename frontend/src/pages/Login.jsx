import { showToast } from "../utils/showToast";
import React, {
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { useNavigate, Link } from "react-router-dom";
import { AuthContext } from "../context/authContext";
import Swal from "sweetalert2";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mail,
  Lock,
  ArrowRight,
  Fingerprint,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

import Spinner from "../components/spinner/LoadingSpinner";
import stickerPack from "../assets/images/login.jpg";

const Login = () => {
  const [credentials, setCredentials] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  const [errors, setErrors] = useState({
    email: "",
    password: "",
  });

  const { user, loading, login, loginWithGoogle } =
    useContext(AuthContext);

  const navigate = useNavigate();
  const googleButtonRef = useRef(null);
  const [isGisRendered, setIsGisRendered] = useState(false);
  const gisInitializedRef = useRef(false);
  const googleSuccessRef = useRef(null);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;

    return () => {
      isMounted.current = false;
    };
  }, []);

  const pending = useRef(false);
  const [signInError, setSignInError] = useState("");

  // Redirect once the auth provider has accepted or restored the session.
  useEffect(() => {
    if (loading || !user) return;
    const admin = user.isAdmin === true || user.type === "admin";
    navigate(admin ? "/admin" : "/", { replace: true });
  }, [loading, user, navigate]);

  const signIn = useCallback(async (method, input) => {
    if (pending.current || loading || user) return null;
    pending.current = true;
    setSignInError("");
    try {
      return await method(input);
    } catch {
      return { success: false, error: "Unable to sign in. Please try again." };
    } finally {
      pending.current = false;
    }
  }, [loading, user]);

  const handleGoogleSuccess = useCallback(
    async (response) => {
      if (!response?.credential) {
        setSignInError("Google sign-in was incomplete. Try again or use your password.");
        return;
      }

      const result = await signIn(loginWithGoogle, response.credential);
      if (!result || !isMounted.current) return;

      if (result.success) {
        showToast.success("Welcome back");
        return;
      }
