const User = require("../models/User");
const Session = require("../models/Session");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { getJwtSecret } = require("../config/jwt");
const sendEmail = require("../utils/sendEmail");
const { INDIAN_STATES_AND_CITIES } = require("../utils/locationData");
const { normalizeUserUrls } = require("../utils/toHttps");

const TOKEN_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "30d";
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 6;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_AVATAR = "";
const SAFE_RESET_MESSAGE = "If this account is eligible, check your inbox for a reset code.";

const normalizeEmail = (email) =>
typeof email === "string" ? email.trim().toLowerCase() : "";

const normalizeText = (value) =>
typeof value === "string" ? value.trim() : "";

const isValidEmail = (email) => EMAIL_REGEX.test(email);

const createUsernameFromName = (name) => {
  const base = normalizeText(name).replace(/[^a-z0-9]/gi, "").toLowerCase() || "traveler";
  const randomNumber = Math.floor(1000 + Math.random() * 9000);
  return `${base}${randomNumber}`;
};

const serializeUser = (user) => {
  const data = user?.toObject ? user.toObject() : { ...(user || {}) };
  delete data.password;
  delete data.resetAttempts;
  delete data.resetPasswordToken;
  delete data.resetPasswordExpire;
  return normalizeUserUrls(data);
};

const buildTokenPayload = (user) => ({
  id: user._id,
  isAdmin: Boolean(user.isAdmin)
});

const signAuthToken = (user) =>
jwt.sign(buildTokenPayload(user), getJwtSecret(), { expiresIn: TOKEN_EXPIRES_IN });

const getTokenExpiresAt = (token) => {
  const decoded = jwt.decode(token);
  return decoded?.exp ? decoded.exp * 1000 : Date.now() + TOKEN_TTL_MS;
};

const getRequestToken = (req) =>
req.cookies?.access_token || req.headers.authorization?.split(" ")[1] || null;

const handleDuplicateUserError = (error, res) => {
  if (error?.code !== 11000) return false;

  const duplicatedField = Object.keys(error.keyPattern || error.keyValue || {})[0];
  const message = duplicatedField === "username" ?
  "Username already taken" :
  "Email already registered";

  res.status(409).json({
    success: false,
    message
  });
  return true;
};

const handleValidationError = (error, res) => {
  if (error?.name !== "ValidationError") return false;

  const firstError = Object.values(error.errors || {})[0];
  res.status(400).json({
    success: false,
    message: firstError?.message || "Invalid user details"
  });
  return true;
};

const registerUser = async (req, res, next) => {
  try {
    const {
      email: rawEmail,
      password,
      name,
      img,
      username,
      acceptedPolicies,
      city,
      state,
      mobile,
      govId,
      govIdType
    } = req.body;

    const email = normalizeEmail(rawEmail);
    const trimmedName = normalizeText(name);

    if (!acceptedPolicies) {
      return res.status(400).json({
        success: false,
        message: "Please accept Privacy Policy and Terms of Service"
      });
    }

    if (!trimmedName) {
      return res.status(400).json({
        success: false,
        message: "Name is required"
      });
    }

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required"
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address"
      });
    }

    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
      });
    }

    const trimmedState = typeof state === "string" ? state.trim() : "";
    const trimmedCity = typeof city === "string" ? city.trim() : "";

    if (trimmedState) {
      const validCities = INDIAN_STATES_AND_CITIES[trimmedState];
      if (!validCities) {
        return res.status(400).json({
          success: false,
          message: `Invalid state selected: ${trimmedState}`
        });
      }

      if (trimmedCity && !validCities.includes(trimmedCity)) {
        return res.status(400).json({
          success: false,
          message: `City ${trimmedCity} does not belong to ${trimmedState}`
        });
      }
    }

    const existingUser = await User.findOne({ email }).select("_id");
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered"
      });
    }

    let finalUsername = username?.trim().toLowerCase();
    if (!finalUsername) {
      finalUsername = createUsernameFromName(trimmedName);
    }

    if (!/^[a-z0-9._-]{3,30}$/.test(finalUsername)) {
      return res.status(400).json({
        success: false,
        message: "Username can contain only letters, numbers, dots, underscores, and hyphens"
      });
    }

    const usernameExists = await User.findOne({ username: finalUsername }).select("_id");
    if (usernameExists) {
      return res.status(409).json({
        success: false,
        message: "Username already taken"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      name: trimmedName,
      fullname: trimmedName,
      email,
      username: finalUsername,
      password: hashedPassword,
      mobile: normalizeText(mobile),
      govId: normalizeText(govId),
      govIdType: normalizeText(govIdType),
      img: img || DEFAULT_AVATAR,
      avatar: img || DEFAULT_AVATAR,
      profilePic: img || "",
      pic: img || DEFAULT_AVATAR,
      city: trimmedCity,
      state: trimmedState,
      followers: [],
      following: [],
      policiesAcceptedAt: new Date(),
      isAdmin: false,
      isVerified: false,
      verificationStatus: normalizeText(govId) ? "pending" : "unverified"
    });

    await user.save();

    res.status(201).json({
      success: true,
      message: "User registered successfully"
    });
  } catch (error) {
    if (handleDuplicateUserError(error, res)) return;
    if (handleValidationError(error, res)) return;
    next(error);
  }
};

const completeAuthSession = async (user, req, res) => {
  if (user.isDeleted || user.isSuspended) {
    return res.status(403).json({
      success: false,
      message: "This account is not available. Please contact support."
    });
  }

  if (user.isDeactivated) {
    user.isDeactivated = false;
    await user.save();
  }

  const token = signAuthToken(user);
  const tokenExpiresAt = getTokenExpiresAt(token);

  await Session.create({
    user: user._id,
    token,
    browser: req.headers["user-agent"],
    ipAddress: req.ip
  });

  const { getValidTripMates } = require("./tripMateController");
  const validTripMates = await getValidTripMates(user._id);
  const tripMatesCount = validTripMates.length;

  const userData = serializeUser(user);
  userData.tripMatesCount = tripMatesCount;

  return res
    .cookie("access_token", token, {
      httpOnly: true,
      maxAge: 30 * 24 * 60 * 60 * 1000,
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      secure: process.env.NODE_ENV === "production"
    })
    .status(200)
    .json({
      success: true,
      details: userData,
      isAdmin: user.isAdmin,
      token,
      tokenExpiresAt
    });
};

const loginUser = async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address"
      });
    }

    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    return await completeAuthSession(user, req, res);
  } catch (error) {
    next(error);
  }
};

const googleAuthUser = async (req, res, next) => {
  try {
    const { credential } = req.body;
    if (!credential || typeof credential !== "string") {
      return res.status(400).json({
        success: false,
        message: "Google credential is required"
      });
    }

    const { verifyGoogleIdToken } = require("../services/googleAuth");
    let googleProfile;
    try {
      googleProfile = await verifyGoogleIdToken(credential);
    } catch (err) {
      return res.status(err.statusCode || 401).json({
        success: false,
        message: err.message || "Google authentication failed"
      });
    }

    const { sub, email, name, picture } = googleProfile;

    let existingSocialUser = await User.findOne({
      provider: "google",
      providerId: sub
    });

    if (existingSocialUser) {
      return await completeAuthSession(existingSocialUser, req, res);
    }

    const existingEmailUser = await User.findOne({ email });
    if (existingEmailUser) {
      const providerName =
        existingEmailUser.provider === "facebook"
          ? "Facebook"
          : "email and password";
      return res.status(409).json({
        success: false,
        code: "ACCOUNT_COLLISION",
        message: `An account already exists with this email. Please sign in using your ${providerName}.`
      });
    }

    try {
      const newUser = new User({
        name: name || "Traveler",
        fullname: name || "Traveler",
        email,
        provider: "google",
        providerId: sub,
        img: picture || "",
        avatar: picture || "",
        policiesAcceptedAt: new Date(),
        isAdmin: false,
        isVerified: false,
        verificationStatus: "unverified",
        role: "Traveler",
        type: "traveler",
        country: "India",
        city: "",
        state: "",
        govId: "",
        govIdType: "",
        mobile: "",
        followers: [],
        following: []
      });

      await newUser.save();
      return await completeAuthSession(newUser, req, res);
    } catch (createErr) {
      if (createErr.code === 11000) {
        const reFetchedUser = await User.findOne({
          provider: "google",
          providerId: sub
        });
        if (reFetchedUser) {
          return await completeAuthSession(reFetchedUser, req, res);
        }
        return res.status(409).json({
          success: false,
          code: "ACCOUNT_COLLISION",
          message: "An account already exists with this email. Please sign in with your existing account."
        });
      }
      throw createErr;
    }
  } catch (error) {
    next(error);
  }
};

const logoutUser = async (req, res, next) => {
  try {
    const token = getRequestToken(req);

    if (token) {
      const session = await Session.findOne({ token });
      if (session) {
        const userIdStr = session.user.toString();
        const io = req.app.get("io");
        if (io && io.sockets && io.sockets.sockets) {
          for (const socket of io.sockets.sockets.values()) {
            if (socket.userId === userIdStr) {
              socket.disconnect(true);
            }
          }
        }
      }
      await Session.deleteOne({ token });
    }

    res.clearCookie("access_token", {
      httpOnly: true,
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      secure: process.env.NODE_ENV === "production"
    });
    res.status(200).json({
      success: true,
      message: "Logged out successfully"
    });
  } catch (error) {
    next(error);
  }
};

const OTP_LIMIT = 5;
const eligibleAccount = email => ({ email, isDeleted: { $ne: true }, isSuspended: { $ne: true } });
const otpDigest = (email, otp) => crypto.createHmac("sha256", getJwtSecret())
  .update(JSON.stringify(["password-reset", email, otp])).digest("hex");

const resetpasswordrequest = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!isValidEmail(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    return res.status(503).json({ success: false, message: "Password recovery is temporarily unavailable." });
  }
  const reply = () => res.status(200).json({ success: true, message: SAFE_RESET_MESSAGE });
  try {
    const otp = crypto.randomInt(100000, 1000000).toString();
    const resetPasswordToken = otpDigest(email, otp);
    const resetPasswordExpire = new Date(Date.now() + 15 * 60 * 1000);
    const user = await User.findOneAndUpdate(eligibleAccount(email),
      { $set: { resetPasswordToken, resetPasswordExpire, resetAttempts: 0 } },
      { new: true, projection: { _id: 1 } });
    if (!user) return reply();
    try {
      await sendEmail({
        to: email, subject: "Your Go YatriGo password reset code",
        text: "Your six-digit code is " + otp + ". It expires in 15 minutes.\n\n" +
          "Enter the code and your email on the password reset screen. Only the latest code works. " +
          "If you did not request this, ignore this email. Never share this code."
      });
    } catch {
      console.error("Password reset email delivery failed.");
      await User.updateOne({ _id: user._id, resetPasswordToken, resetPasswordExpire },
        { $unset: { resetPasswordToken: 1, resetPasswordExpire: 1, resetAttempts: 1 } });
    }
    return reply();
  } catch {
    return res.status(503).json({ success: false, message: "Password recovery is temporarily unavailable." });
  }
};

const resetpassword = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const otp = normalizeText(req.body?.otp);
  const password = req.body?.password;
  const invalid = () => res.status(400).json({ success: false, message: "Invalid or expired code." });
  if (!isValidEmail(email) || !/^[0-9]{6}$/.test(otp)) return invalid();
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ success: false, message: "Password is too short." });
  }
  try {
    const digest = otpDigest(email, otp);
    const active = { ...eligibleAccount(email), resetPasswordExpire: { $gt: new Date() },
      resetAttempts: { $lt: OTP_LIMIT } };
    // Check the current challenge before charging a failed attempt.
    const account = await User.findOne(active).select("+resetPasswordToken +resetPasswordExpire");
    if (!account?.resetPasswordToken) return invalid();
    const challenge = { ...active, _id: account._id, resetPasswordToken: account.resetPasswordToken,
      resetPasswordExpire: { $eq: account.resetPasswordExpire, $gt: new Date() } };
    if (digest !== account.resetPasswordToken) {
      await User.updateOne(challenge, { $inc: { resetAttempts: 1 } });
      return invalid();
    }
    const hash = await bcrypt.hash(password, 10);
    challenge.resetPasswordExpire.$gt = new Date();
    const result = await User.updateOne(challenge, {
      $set: { password: hash },
      $unset: { resetPasswordToken: 1, resetPasswordExpire: 1, resetAttempts: 1 }
    }, { runValidators: true });
    if (result.modifiedCount !== 1) return invalid();
    return res.status(200).json({ success: true, message: "Password reset successfully" });
  } catch {
    return res.status(503).json({ success: false, message: "Password recovery is temporarily unavailable." });
  }
};

const checkEmailExists = async (req, res, next) => {
  try {
    const email = normalizeEmail(req.query.email);
    if (!email) return res.status(400).json({ success: false, message: "Email parameter is required" });

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Please enter a valid email address" });
    }

    const user = await User.findOne({ email }).select("_id");
    if (user) {
      return res.status(409).json({
        success: false,
        message: "Email already exists"
      });
    }

    res.status(200).json({
      success: true,
      message: "Email is available"
    });
  } catch (error) {
    next(error);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const userId = req.user?.id || req.user?._id;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required"
      });
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
      });
    }

    if (oldPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must differ from current password"
      });
    }

    const user = await User.findById(userId).select("+password");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Incorrect old password"
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password changed successfully"
    });
  } catch (error) {
    next(error);
  }
};

const getCurrentUser = async (req, res) => {
  const token = getRequestToken(req);

  if (!req.user) {
    return res.status(200).json({
      success: false,
      message: "Not authenticated"
    });
  }

  res.status(200).json({
    success: true,
    details: serializeUser(req.user),
    isAdmin: Boolean(req.user?.isAdmin),
    token,
    tokenExpiresAt: token ? getTokenExpiresAt(token) : null
  });
};

module.exports = {
  registerUser,
  loginUser,
  googleAuthUser,
  logoutUser,
  resetpasswordrequest,
  resetpassword,
  checkEmailExists,
  changePassword,
  getCurrentUser
};
