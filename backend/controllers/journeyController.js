const mongoose = require("mongoose");
const Journey = require("../models/Journey");
const JourneyMember = require("../models/JourneyMember");
const JourneyTimeline = require("../models/JourneyTimeline");
const JourneyWorkspace = require("../models/JourneyWorkspace");
const JourneyInvitation = require("../models/JourneyInvitation");
const JourneyJoinRequest = require("../models/JourneyJoinRequest");
const JourneyMemory = require("../models/JourneyMemory");
const JourneyGallery = require("../models/JourneyGallery");
const Notification = require("../models/Notification");
const notificationService = require("../services/notificationService");
const ChatRoom = require("../models/ChatRoom");
const Post = require("../models/Post");
const Story = require("../models/Story");
const User = require("../models/User");
const TravelGroup = require("../models/TravelGroup");
const imageService = require("../utils/imageService");
const { isValidObjectId } = require("../utils/validateObjectId");
const { toHttps, normalizeUserUrls, normalizeJourneyUrls } = require("../utils/toHttps");
const { isActuallyVerified } = require("../utils/verificationHelper");

exports.getAutoCoverPreview = async (req, res) => {
  try {
    const { destination, title, category } = req.query;
    if (!destination) {
      return res.status(400).json({ success: false, message: "Destination is required" });
    }
    const imageUrls = await imageService.fetchAutoCoverImages({ destination, title, category });
    res.json({ success: true, url: imageUrls[0], urls: imageUrls });
  } catch (error) {
    console.error("Error generating auto cover preview:", error);
    res.status(500).json({ success: false, message: "Server error fetching auto cover" });
  }
};

const journeyLifecycleController = require("./journeyLifecycleController");
const journeyHostController = require("./journeyHostController");
const journeyCancellationController = require("./journeyCancellationController");
const journeyMembershipController = require("./journeyMembershipController");

const { syncJourneyStatus } = journeyLifecycleController;

exports.createJourney = async (req, res) => {
  let session;
  let retryId;
  const replyToRetry = (saved) => {
    if (String(saved.creator?._id || saved.creator) !== String(req.user._id || req.user.id)) {
      return res.status(409).json({ success: false, message: "Trip request ID unavailable." });
    }
    return res.status(200).json({
      success: true, message: "Journey already created", journey: normalizeJourneyUrls(saved)
    });
  };
  try {
    session = await mongoose.startSession();
    session.startTransaction();
    if (!isActuallyVerified(req.user)) {
      return res.status(403).json({
        success: false,
        code: "VERIFICATION_REQUIRED",
        message: "Government ID verification is required to perform this action. Please verify your identity in profile settings.",
        verificationStatus: req.user?.verificationStatus || "unverified"
      });
    }

    const {
      title,
      description,
      coverImage,
      destination,
      from,
      destinationCoordinates,
      startDate,
      endDate,
      privacy,
      journeyType,
      maxMembers,
      sourceType,
      sourceId,
      invitedUserIds,
      category,
      budget,
      allowJoinAfterStart,
      isExplorePrivate,
      tags
    } = req.body;

    const trimmedTitle = typeof title === "string" ? title.trim() : "";
    if (!trimmedTitle) {
      return res.status(400).json({ success: false, message: "Title is required" });
    }

    const trimmedDestination = typeof destination === "string" ? destination.trim() : "";
    if (!trimmedDestination) {
      return res.status(400).json({ success: false, message: "Destination is required" });
    }

    if (!startDate || isNaN(new Date(startDate).getTime())) {
      return res.status(400).json({ success: false, message: "Valid start date is required" });
    }

    if (!endDate || isNaN(new Date(endDate).getTime())) {
      return res.status(400).json({ success: false, message: "Valid end date is required" });
    }

    const parsedStartDate = new Date(startDate);
    const parsedEndDate = new Date(endDate);

    if (parsedEndDate < parsedStartDate) {
      return res.status(400).json({ success: false, message: "End date cannot be earlier than start date" });
    }

    const validPrivacyEnums = ["Public", "Followers Only", "Friends Only", "Private"];
    if (privacy && !validPrivacyEnums.includes(privacy)) {
      return res.status(400).json({ success: false, message: "Invalid privacy setting" });
    }

    const validJourneyTypes = ["Solo", "Friends", "Group", "Solo Journey", "Shared Journey"];
    if (journeyType && !validJourneyTypes.includes(journeyType)) {
      return res.status(400).json({ success: false, message: "Invalid journey type" });
    }

    if (maxMembers !== undefined && (typeof maxMembers !== "number" || isNaN(maxMembers) || maxMembers < 1)) {
      return res.status(400).json({ success: false, message: "Capacity must be a positive number" });
    }

    const userId = req.user._id || req.user.id;

    const finalSourceType = sourceType || "manual";

    if (sourceId && mongoose.isValidObjectId(sourceId)) {
      const existingJourneyById = await Journey.findById(sourceId).session(session);
      if (existingJourneyById) {
        return res.status(200).json({
          success: true,
          message: "Journey created successfully",
          journey: existingJourneyById
        });
      }
    }
    
    if (finalSourceType === "explore" && sourceId) {
      const existingJourney = await Journey.findOne({
        $or: [
          { sourceType: "explore", sourceId: sourceId },
          { sourceId: sourceId }
        ]
      }).session(session);
      if (existingJourney) {
        return res.status(200).json({
          success: true,
          message: "Journey created successfully",
          journey: existingJourney
        });
      }
    }

    const { idempotencyKey } = req.body;
    if (idempotencyKey != null && idempotencyKey !== "") {
      if (typeof idempotencyKey !== "string" || !/^[a-f0-9]{24}$/i.test(idempotencyKey)) {
        return res.status(400).json({ success: false, message: "Invalid trip request ID." });
      }
      retryId = idempotencyKey;
      const saved = await Journey.findById(retryId).session(session);
      if (saved) return replyToRetry(saved);
    }

    const user = await User.findById(userId).session(session);
    let membersList = [{ user: userId, role: "Organizer", joinedAt: new Date() }];
    let chatMembers = [userId];

    let exploreGroupCoverImage = null;
    if (finalSourceType === "explore" && sourceId) {
      const exploreGroup = await TravelGroup.findById(sourceId).session(session);
      if (exploreGroup) {
        if (exploreGroup.coverImage) {
          exploreGroupCoverImage = exploreGroup.coverImage;
        }
        if (exploreGroup.members) {
          exploreGroup.members.forEach((m) => {
            const mIdStr = (m.user?._id || m.user).toString();
            if (mIdStr !== userId.toString()) {
              membersList.push({
                user: m.user?._id || m.user,
                role: m.role === "cohost" ? "Co-Organizer" : "Member",
                joinedAt: new Date()
              });
              chatMembers.push(m.user?._id || m.user);
            }
          });
        }
      }
    }

    const chatRoom = await ChatRoom.create([{
      name: title.trim(),
      type: "group",
      members: chatMembers
    }], { session });
    const chatRoomId = chatRoom[0]._id;

    const rawCoverImage = exploreGroupCoverImage || coverImage?.trim() || await imageService.fetchAutoCoverImage({ destination, title, category });
    const finalCoverImage = toHttps(rawCoverImage);

    const journeyPayload = {
      title: title.trim(),
      description: typeof description === "string" ? description.trim() : (description || ""),
      coverImage: finalCoverImage,
      destination: destination.trim(),
      from: from ? from.trim() : "",
      destinationCoordinates,
      startDate,
      endDate,
      privacy: privacy ? privacy : (finalSourceType === "manual" ? "Private" : "Public"),
      journeyType: journeyType || (membersList.length > 1 ? "Friends" : "Solo"),
      status: "Planning",
      sourceType: finalSourceType,
      sourceId: sourceId || null,
      createdFrom: finalSourceType === "explore" ? "Explore Travel Squad" : "Manual Creation",
      creator: userId,
      maxMembers: maxMembers || 50,
      members: membersList,
      memberCount: membersList.length,
      chatRoomId: chatRoomId,
      category: category || "Adventure",
      budget: budget || 0,
      allowJoinAfterStart: allowJoinAfterStart !== undefined ? allowJoinAfterStart : true,
      isExplorePrivate: isExplorePrivate !== undefined ? isExplorePrivate : false,
      tags: Array.isArray(tags) ? tags : []
    };

    if (idempotencyKey) {
      journeyPayload._id = idempotencyKey;
    }

    const newJourney = await Journey.create([journeyPayload], { session });

    await ChatRoom.findByIdAndUpdate(chatRoomId, { journeyId: newJourney[0]._id }).session(session);

    await JourneyMember.create(
    membersList.map((m) => ({
      journeyId: newJourney[0]._id,
      userId: m.user,
      role: m.role
    })),
    { session }
    );

    await JourneyTimeline.create([{
      journeyId: newJourney[0]._id,
      userId,
      userName: user ? user.name : "Organizer",
      userPic: user ? user.profilePic : "",
      eventType: "journey_created",
      title: "Journey Created",
      description: `Organized a new travel workspace for ${destination}`
    }], { session });

    let createdInvites = [];
    if (finalSourceType !== "explore" && Array.isArray(invitedUserIds) && invitedUserIds.length > 0) {
      let validIds = invitedUserIds.filter((id) => id && id.toString() !== userId.toString());

      const filteredIds = [];
      for (const invId of validIds) {
        const targetUser = await User.findById(invId);
        if (targetUser) {
          const mode = targetUser.privacySettings?.journeyInvites || "everyone";
          if (mode === "none") continue;
          if (mode === "mates_only") {
            const isMate = targetUser.following?.some((id) => id.toString() === userId.toString()) &&
            targetUser.followers?.some((id) => id.toString() === userId.toString());
            if (!isMate) continue;
          }
          filteredIds.push(invId);
        }
      }
      validIds = filteredIds;

      if (validIds.length > 0) {
        createdInvites = await JourneyInvitation.create(
          validIds.map((invId) => ({
            journeyId: newJourney[0]._id,
            inviterId: userId,
            inviteeId: invId,
            type: "invitation",
            status: "pending",
            role: "Member",
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
          })),
          { session }
        );

        newJourney[0].pendingInvitationCount = validIds.length;
        await newJourney[0].save({ session });
      }
    }

    await session.commitTransaction();
    if (createdInvites.length) {
      const io = req.app.get("io");
      createdInvites.forEach((inv) => {
        Promise.resolve().then(() => notificationService.createNotification({
          sender: userId,
          receiver: inv.inviteeId,
          type: "journey_invitation",
          category: "Journey",
          journey: newJourney[0]._id,
          journeyModel: "Journey",
          entityId: inv._id,
          entityType: "JourneyInvitation",
          title: "Journey Invitation",
          message: `${user?.name || "A traveler"} invited you to join "${title}"`,
          link: `/social/journeys/${newJourney[0]._id}`
        }, io)).catch(err => console.error("Journey notification failed:", err));
      });
    }

    res.status(201).json({
      success: true,
      message: "Journey created successfully",
      journey: normalizeJourneyUrls(newJourney[0])
    });
  } catch (error) {

    const isDuplicateKey = error.code === 11000 && error.keyPattern && error.keyPattern.sourceType && error.keyPattern.sourceId;
    const isWriteConflict = error.code === 112 || (error.hasErrorLabel && error.hasErrorLabel('TransientTransactionError'));
    
    // A simultaneous submission may have committed under the same unique _id.
    if (retryId && (error.code === 11000 || isWriteConflict ||
        error.hasErrorLabel?.("UnknownTransactionCommitResult"))) {
      try {
        const saved = await Journey.findById(retryId);
        if (saved) return replyToRetry(saved);
      } catch (readError) {
        console.error("Failed to check committed trip:", readError);
      }
      return res.status(503).json({ success: false, message: "Could not confirm the trip. Retry the same draft." });
    }

    if (isDuplicateKey || isWriteConflict) {
      const { sourceType, sourceId } = req.body;
      const finalSourceType = sourceType || "manual";
      
      if (sourceId) {
        let existingJourney = await Journey.findOne({
          $or: [
            ...(mongoose.isValidObjectId(sourceId) ? [{ _id: sourceId }] : []),
            { sourceType: finalSourceType, sourceId: sourceId },
            { sourceId: sourceId }
          ]
        });
        
        if (!existingJourney && isWriteConflict) {
          await new Promise(resolve => setTimeout(resolve, 800));
          existingJourney = await Journey.findOne({
            $or: [
              ...(mongoose.isValidObjectId(sourceId) ? [{ _id: sourceId }] : []),
              { sourceType: finalSourceType, sourceId: sourceId },
              { sourceId: sourceId }
            ]
          });
        }

        if (existingJourney) {
          return res.status(200).json({
            success: true,
            message: "Journey created successfully",
            journey: normalizeJourneyUrls(existingJourney)
          });
        }
      }
    }

    console.error("Error creating journey:", error);
    res.status(500).json({ success: false, message: error.message || "Server Error" });
  } finally {
    if (session) {
      try {
        if (session.inTransaction()) await session.abortTransaction();
      } catch (err) {
        console.error("Journey rollback failed:", err);
      } finally {
        try { await session.endSession(); }
        catch (err) { console.error("Journey session cleanup failed:", err); }
      }
    }
  }
};

exports.getMyJourneys = async (req, res) => {
  try {
    const rawUserId = req.user?._id || req.user?.id;
    if (!rawUserId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const userIdStr = rawUserId.toString();
    const userIdObj = mongoose.isValidObjectId(userIdStr) ? new mongoose.Types.ObjectId(userIdStr) : null;
    const { filter, status } = req.query;

    const userConditions = [{ creator: rawUserId }, { "members.user": rawUserId }];
    if (userIdObj) {
      userConditions.push({ creator: userIdObj }, { "members.user": userIdObj });
    }
    userConditions.push({ creator: userIdStr }, { "members.user": userIdStr });

    let query = {
      $or: userConditions
    };

    if (status && status !== "all") {
      query.status = status;
    }

    let journeys = await Journey.find(query).sort({ startDate: 1 });
    if (!journeys || !Array.isArray(journeys)) {
      journeys = [];
    }

    const syncedJourneys = await Promise.all(
      journeys.map(async (j) => {
        try {
          return await syncJourneyStatus(j);
        } catch (syncErr) {
          console.error("Non-fatal sync error in getMyJourneys:", syncErr?.message || syncErr);
          return j;
        }
      })
    );

    const validSyncedJourneys = syncedJourneys.filter(Boolean);
    const syncedIds = validSyncedJourneys.map((j) => j._id).filter(Boolean);

    let populatedJourneys = [];
    if (syncedIds.length > 0) {
      populatedJourneys = await Journey.find({ _id: { $in: syncedIds } })
        .populate("creator", "name profilePic pic img avatar isVerified")
        .populate("members.user", "name profilePic pic img avatar isVerified")
        .sort({ startDate: 1 });
    }

    let finalJourneys = populatedJourneys || [];
    if (filter === "upcoming") {
      finalJourneys = populatedJourneys.filter((j) => j && (j.status === "Upcoming" || j.status === "Planning"));
    } else if (filter === "ongoing") {
      finalJourneys = populatedJourneys.filter((j) => j && j.status === "Ongoing");
    } else if (filter === "completed") {
      finalJourneys = populatedJourneys.filter((j) => j && j.status === "Completed");
    } else if (filter === "cancelled") {
      finalJourneys = populatedJourneys.filter((j) => j && (j.status === "Cancelled" || j.isCancelled));
    }

    const safeFinalJourneys = (finalJourneys || []).map((j) => {
      try {
        return normalizeJourneyUrls(j);
      } catch (normErr) {
        return j;
      }
    });

    res.json({
      success: true,
      count: safeFinalJourneys.length,
      journeys: safeFinalJourneys
    });
  } catch (error) {
    console.error("Error fetching user journeys:", error);
    res.status(500).json({ success: false, code: "INTERNAL_SERVER_ERROR", message: "Failed to fetch user journeys" });
  }
};

exports.getJourneyById = async (req, res) => {
  try {
    const id = req.params.id || req.params.journeyId;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        code: "INVALID_ID",
        message: "Invalid journey ID format: must be a 24-character hexadecimal ObjectId."
      });
    }

    const userId = req.user ? (req.user._id || req.user.id) : null;
    const userIdStr = userId ? userId.toString() : "";

    let journey = await Journey.findById(id);
    if (!journey) {
      return res.status(404).json({
        success: false,
        code: "NOT_FOUND",
        message: "Journey not found"
      });
    }

    try {
      journey = await syncJourneyStatus(journey);
    } catch (syncErr) {
      console.error("Non-fatal: syncJourneyStatus failed for journey", id, syncErr?.message || syncErr);
    }

    journey = await Journey.findById(id).
    populate("creator", "name username profilePic pic img avatar bio isVerified").
    populate("members.user", "name username profilePic pic img avatar bio isVerified");

    if (!journey) {
      return res.status(404).json({
        success: false,
        code: "NOT_FOUND",
        message: "Journey not found"
      });
    }

    const isMember = Boolean(
      userIdStr && (
        (journey.members || []).some((m) => {
          const mUserId = m?.user?._id || m?.user;
          return mUserId && mUserId.toString() === userIdStr;
        }) ||
        Boolean(journey.creator && (journey.creator._id || journey.creator).toString() === userIdStr)
      )
    );

    if (journey.privacy === "Private" && !isMember && (!req.user || !req.user.isAdmin)) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "Access denied. Private journey."
      });
    }

    const timeline = await JourneyTimeline.find({ journeyId: id }).sort({ createdAt: -1 });
    const safetyState = computeSafetyState(journey, timeline || []);

    const journeyObj = journey.toObject ? journey.toObject() : { ...journey };
    journeyObj.timeline = timeline || [];
    journeyObj.safetyState = safetyState;

    return res.status(200).json({
      success: true,
      journey: normalizeJourneyUrls(journeyObj),
      isMember,
      safetyState
    });
  } catch (error) {
    console.error("Error fetching journey by ID:", error);
    return res.status(500).json({
      success: false,
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred while loading journey details."
    });
  }
};

exports.updateJourney = async (req, res) => {
  try {
    const id = req.params.id || req.params.journeyId;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, code: "INVALID_ID", message: "Invalid journey ID format" });
    }
    const userId = req.user._id || req.user.id;

    let journey = await Journey.findById(id);
    if (!journey) return res.status(404).json({ success: false, code: "NOT_FOUND", message: "Journey not found" });

    if (journey.creator.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: "Only the journey creator can edit details" });
    }

    if (String(journey.status || "").toLowerCase() === "cancelled") {
      return res.status(400).json({ success: false, message: "Cannot update a cancelled journey" });
    }

    const allowedUpdates = [
      "title",
      "description",
      "coverImage",
      "destination",
      "from",
      "destinationCoordinates",
      "startDate",
      "endDate",
      "privacy",
      "journeyType",
      "maxMembers",
      "category",
      "budget",
      "tags"
    ];

    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) {
        if (field === "description") {
          journey[field] = typeof req.body[field] === "string" ? req.body[field].trim() : (req.body[field] || "");
        } else if (field === "coverImage") {
          journey[field] = toHttps(req.body[field]);
        } else {
          journey[field] = req.body[field];
        }
      }
    });

    if (journey.members.length > (journey.maxMembers || 50)) {
      return res.status(400).json({
        success: false,
        message: `Capacity cannot be lower than existing member count (${journey.members.length})`
      });
    }

    await journey.save();

    const io = req.app.get("io");
    (journey.members || []).forEach((m) => {
      const memId = (m.user?._id || m.user).toString();
      if (memId !== userId.toString()) {
        notificationService.createNotification({
          sender: userId,
          receiver: memId,
          type: "journey_updated",
          category: "Journey",
          journey: journey._id,
          journeyModel: "Journey",
          entityId: journey._id,
          entityType: "Journey",
          title: "Journey Updated",
          message: `The journey "${journey.title}" details were updated.`,
          link: `/social/journeys/${journey._id}`
        }, io).catch(() => {});
      }
    });

    res.json({ success: true, message: "Journey updated successfully", journey: normalizeJourneyUrls(journey) });
  } catch (error) {
    console.error("Error updating journey:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.deleteJourney = async (req, res) => {
  const id = req.params.id || req.params.journeyId;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ success: false, code: "INVALID_ID", message: "Invalid journey ID format" });
  }
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const userId = req.user._id || req.user.id;

    const journey = await Journey.findById(id).session(session);
    if (!journey) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ success: false, code: "NOT_FOUND", message: "Journey not found" });
    }

    if (journey.creator.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: "Only the creator can delete this journey" });
    }

    await Journey.findByIdAndDelete(id).session(session);
    await JourneyMember.deleteMany({ journeyId: id }).session(session);
    await JourneyTimeline.deleteMany({ journeyId: id }).session(session);
    await JourneyWorkspace.deleteMany({ journeyId: id }).session(session);
    await JourneyInvitation.deleteMany({ journeyId: id }).session(session);
    await JourneyJoinRequest.deleteMany({ journeyId: id }).session(session);
    await JourneyMemory.deleteMany({ journeyId: id }).session(session);
    await JourneyGallery.deleteMany({ journeyId: id }).session(session);

    if (journey.chatRoomId) {
      await ChatRoom.findByIdAndDelete(journey.chatRoomId).session(session);
    }

    await session.commitTransaction();
    session.endSession();

    res.json({ success: true, message: "Journey deleted successfully" });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error("Error deleting journey:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.getWorkspaceItems = async (req, res) => {
  try {
    const { id } = req.params;
    const items = await JourneyWorkspace.find({ journeyId: id }).populate("creatorId", "name profilePic").sort({ isPinned: -1, updatedAt: -1 });
    res.json({ success: true, items });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.addWorkspaceItem = async (req, res) => {
  try {
    const { id } = req.params;
    const { category, title, content, items, isPinned } = req.body;
    const userId = req.user._id || req.user.id;
    const userName = req.user.name || req.user.username || "Traveler";
    const userPic = req.user.profilePic || req.user.pic || req.user.avatar || "";

    const item = await JourneyWorkspace.create({
      journeyId: id,
      creatorId: userId,
      creatorName: userName,
      creatorPic: userPic,
      category,
      title,
      content,
      items: Array.isArray(items) ? items : [],
      isPinned: Boolean(isPinned)
    });

    res.status(201).json({ success: true, note: item, item });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message || "Server Error" });
  }
};

exports.updateWorkspaceItem = async (req, res) => {
  try {
    const { itemId } = req.params;
    const item = await JourneyWorkspace.findByIdAndUpdate(itemId, req.body, { new: true });
    res.json({ success: true, note: item, item });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message || "Server Error" });
  }
};

exports.deleteWorkspaceItem = async (req, res) => {
  try {
    const { itemId } = req.params;
    await JourneyWorkspace.findByIdAndDelete(itemId);
    res.json({ success: true, message: "Item deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

const JOURNEY_MILESTONES = [
  "Started Journey",
  "Reached Destination",
  "Reached Accommodation",
  "Returning Home",
  "Reached Home Safely"
];
exports.JOURNEY_MILESTONES = JOURNEY_MILESTONES;

const computeSafetyState = (journey, timelineEvents = []) => {
  if (!journey) return null;

  const milestoneEvents = timelineEvents
    .filter(e => e.eventType === "safe_checkin" && JOURNEY_MILESTONES.includes(e.checkInType))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const completedMilestones = [];
  const completedMilestoneDetails = {};
  for (const ev of milestoneEvents) {
    if (!completedMilestones.includes(ev.checkInType)) {
      completedMilestones.push(ev.checkInType);
      completedMilestoneDetails[ev.checkInType] = {
        time: ev.createdAt,
        location: ev.locationName || ev.location || "",
        userId: ev.userId,
        userName: ev.userName
      };
    }
  }

  const nextIndex = completedMilestones.length;
  const nextExpectedMilestone = nextIndex < JOURNEY_MILESTONES.length ? JOURNEY_MILESTONES[nextIndex] : null;
  const isSafetyComplete = completedMilestones.length === JOURNEY_MILESTONES.length || journey.status === "Completed";
  const canCheckIn = !isSafetyComplete && journey.status !== "Cancelled" && journey.status !== "Archived" && journey.isCancelled !== true;

  const allCheckInEvents = timelineEvents
    .filter(e => e.eventType === "safe_checkin")
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const lastCheckIn = allCheckInEvents[0] ? {
    id: allCheckInEvents[0]._id,
    type: allCheckInEvents[0].checkInType || "safe_confirmation",
    title: allCheckInEvents[0].title,
    time: allCheckInEvents[0].createdAt,
    location: allCheckInEvents[0].locationName || allCheckInEvents[0].location || "",
    userName: allCheckInEvents[0].userName,
    isQuickSafe: allCheckInEvents[0].checkInType === "safe_confirmation" || !allCheckInEvents[0].checkInType
  } : null;

  const isSosActive = journey.isEmergencyActive === true || journey.safetyStatus === "SOS_ACTIVE" || timelineEvents.some(e => e.eventType === "emergency_alert" && !e.isResolved);

  let safetyStatus = "SAFE";
  let safetyStatusText = "Recently confirmed";
  let safetyStatusSubtext = "All good with your travel squad.";
  let safetyStatusColor = "emerald";

  if (isSosActive) {
    safetyStatus = "SOS_ACTIVE";
    safetyStatusText = "SOS Active";
    safetyStatusSubtext = "Emergency alert is active.";
    safetyStatusColor = "rose";
  } else if (journey.status === "Ongoing") {
    if (lastCheckIn) {
      const hoursSince = (Date.now() - new Date(lastCheckIn.time).getTime()) / (1000 * 60 * 60);
      if (hoursSince > 24) {
        safetyStatus = "CHECK_IN_OVERDUE";
        safetyStatusText = "Check-in overdue";
        safetyStatusSubtext = "We haven't received a safety check-in recently. Check in when convenient.";
        safetyStatusColor = "orange";
      } else if (hoursSince > 12) {
        safetyStatus = "CHECK_IN_DUE";
        safetyStatusText = "Check-in due";
        safetyStatusSubtext = "A routine safety check-in is due.";
        safetyStatusColor = "amber";
      } else {
        safetyStatus = "SAFE";
        safetyStatusText = "Recently confirmed";
        safetyStatusSubtext = "All good with your travel squad.";
        safetyStatusColor = "emerald";
      }
    } else {
      const journeyStartTime = new Date(journey.startDate || journey.updatedAt || journey.createdAt || Date.now()).getTime();
      const hoursSinceStart = (Date.now() - journeyStartTime) / (1000 * 60 * 60);
      if (hoursSinceStart > 24) {
        safetyStatus = "CHECK_IN_OVERDUE";
        safetyStatusText = "Check-in overdue";
        safetyStatusSubtext = "We haven't received a safety check-in recently. Check in when convenient.";
        safetyStatusColor = "orange";
      } else {
        safetyStatus = "CHECK_IN_DUE";
        safetyStatusText = "Check-in due";
        safetyStatusSubtext = "No check-in recorded yet.";
        safetyStatusColor = "amber";
      }
    }
  } else if (journey.status === "Completed") {
    safetyStatus = "COMPLETED";
    safetyStatusText = "Journey safely completed";
    safetyStatusSubtext = "All milestones completed.";
    safetyStatusColor = "emerald";
  } else if (journey.status === "Cancelled" || journey.isCancelled) {
    safetyStatus = "CANCELLED";
    safetyStatusText = "Journey cancelled";
    safetyStatusSubtext = "Trip has been cancelled.";
    safetyStatusColor = "slate";
  } else {
    safetyStatus = "STANDBY";
    safetyStatusText = "Pre-trip standby";
    safetyStatusSubtext = "Journey has not started yet.";
    safetyStatusColor = "sky";
  }

  return {
    completedMilestones,
    completedMilestoneDetails,
    nextExpectedMilestone,
    isSafetyComplete,
    canCheckIn,
    lastCheckIn,
    safetyStatus,
    safetyStatusText,
    safetyStatusSubtext,
    safetyStatusColor,
    allMilestones: JOURNEY_MILESTONES
  };
};

exports.computeSafetyState = computeSafetyState;

exports.getTimeline = async (req, res) => {
  try {
    const { id } = req.params;
    const journey = await Journey.findById(id);
    const timeline = await JourneyTimeline.find({ journeyId: id }).sort({ createdAt: -1 });
    const safetyState = journey ? computeSafetyState(journey, timeline) : null;
    res.json({ success: true, timeline, safetyState });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.safeCheckIn = async (req, res) => {
  let session = null;
  let useTransaction = false;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
    useTransaction = true;
  } catch (e) {
    session = null;
    useTransaction = false;
  }

  try {
    const { id } = req.params;
    const { checkInType, location, message, locationName, note, isQuickSafe, coordinates } = req.body;
    const userId = req.user._id || req.user.id;

    const userQuery = User.findById(userId);
    if (useTransaction) userQuery.session(session);
    const user = await userQuery;

    if (!user) {
      if (useTransaction) await session.abortTransaction();
      if (session) session.endSession();
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const journeyQuery = Journey.findById(id);
    if (useTransaction) journeyQuery.session(session);
    const journey = await journeyQuery;

    if (!journey) {
      if (useTransaction) await session.abortTransaction();
      if (session) session.endSession();
      return res.status(404).json({ success: false, message: "Journey not found" });
    }

    const isMember = journey.members?.some(
      (m) => (m.user?._id || m.user).toString() === userId.toString()
    ) || (journey.creator && (journey.creator._id || journey.creator).toString() === userId.toString());

    if (!isMember) {
      if (useTransaction) await session.abortTransaction();
      if (session) session.endSession();
      return res.status(403).json({ success: false, code: "NOT_JOURNEY_MEMBER", message: "Only journey members can broadcast check-ins." });
    }

    if (journey.status === "Cancelled" || journey.isCancelled) {
      if (useTransaction) await session.abortTransaction();
      if (session) session.endSession();
      return res.status(400).json({ success: false, code: "JOURNEY_NOT_ACTIVE", message: "Cannot check in to a cancelled journey." });
    }

    const finalLocation = location || locationName || journey.destination || "Current Location";
    const finalNote = message || note || "";

    const isExplicitQuickSafe = isQuickSafe === true || checkInType === "safe_confirmation" || checkInType === "Safety Confirmation" || !checkInType;

    if (isExplicitQuickSafe) {
      const createPayload = {
        journeyId: id,
        userId,
        userName: user.name || "Traveler",
        userPic: user.profilePic || user.pic || user.avatar || "",
        eventType: "safe_checkin",
        title: "Safety Confirmation",
        checkInType: "safe_confirmation",
        description: finalNote || `${user.name || "Traveler"} checked in as safe at ${finalLocation}`,
        locationName: finalLocation,
        coordinates: coordinates || null
      };

      let checkIn;
      if (useTransaction) {
        const created = await JourneyTimeline.create([createPayload], { session });
        checkIn = created[0];
      } else {
        checkIn = await JourneyTimeline.create(createPayload);
      }

      journey.stats = journey.stats || {};
      journey.stats.checkInsCount = (journey.stats.checkInsCount || 0) + 1;
      if (useTransaction) {
        await journey.save({ session });
      } else {
        await journey.save();
      }

      const recipientIds = (journey.members || [])
        .map(m => (m.user?._id || m.user).toString())
        .filter(uId => uId !== userId.toString());

      if (useTransaction) {
        await session.commitTransaction();
        session.endSession();
      }

      const io = req.app.get("io");
      recipientIds.forEach(rId => {
        notificationService.createNotification({
          sender: userId,
          receiver: rId,
          type: "safe_checkin",
          category: "Safety",
          journey: journey._id,
          journeyModel: "Journey",
          entityId: journey._id,
          entityType: "Journey",
          title: "Safe Check-in",
          message: `🛡️ ${user.name || "A buddy"} confirmed they are safe at ${finalLocation}.`,
          link: `/social/journeys/${journey._id}`
        }, io).catch(() => {});
      });

      const allTimeline = await JourneyTimeline.find({ journeyId: id }).sort({ createdAt: -1 });
      const safetyState = computeSafetyState(journey, allTimeline);

      return res.status(201).json({
        success: true,
        message: "You're marked safe.",
        checkIn,
        timelineEntry: checkIn,
        isQuickSafe: true,
        safetyState
      });
    }

    if (!JOURNEY_MILESTONES.includes(checkInType)) {
      if (useTransaction) await session.abortTransaction();
      if (session) session.endSession();
      return res.status(400).json({
        success: false,
        code: "MILESTONE_OUT_OF_ORDER",
        message: `Invalid check-in type: '${checkInType}'. Valid milestones: ${JOURNEY_MILESTONES.join(", ")}`
      });
    }

    if (journey.status === "Completed") {
      if (useTransaction) await session.abortTransaction();
      if (session) session.endSession();
      return res.status(400).json({
        success: false,
        code: "JOURNEY_NOT_ACTIVE",
        message: "Journey is already completed. No further milestone check-ins can be recorded."
      });
    }

    const timelineQuery = JourneyTimeline.find({
      journeyId: id,
      eventType: "safe_checkin",
      checkInType: { $in: JOURNEY_MILESTONES }
    }).sort({ createdAt: 1 });
    if (useTransaction) timelineQuery.session(session);
    const existingMilestoneEvents = await timelineQuery;

    const completedMilestones = [];
    for (const ev of existingMilestoneEvents) {
      if (!completedMilestones.includes(ev.checkInType)) {
        completedMilestones.push(ev.checkInType);
      }
    }

    if (completedMilestones.includes(checkInType)) {
      if (useTransaction) await session.abortTransaction();
      if (session) session.endSession();
      return res.status(409).json({
        success: false,
        code: "MILESTONE_ALREADY_COMPLETED",
        message: `'${checkInType}' has already been recorded for this journey.`
      });
    }

    const nextExpectedIndex = completedMilestones.length;
    const nextExpectedMilestone = JOURNEY_MILESTONES[nextExpectedIndex];

    if (!nextExpectedMilestone) {
      if (useTransaction) await session.abortTransaction();
      if (session) session.endSession();
      return res.status(400).json({
        success: false,
        code: "MILESTONE_OUT_OF_ORDER",
        message: "All journey milestones have already been completed."
      });
    }

    if (checkInType !== nextExpectedMilestone) {
      if (useTransaction) await session.abortTransaction();
      if (session) session.endSession();
      return res.status(400).json({
        success: false,
        code: "MILESTONE_OUT_OF_ORDER",
        message: `Cannot check in to '${checkInType}'. Next required milestone is '${nextExpectedMilestone}'.`
      });
    }

    const createPayload = {
      journeyId: id,
      userId,
      userName: user.name || "Traveler",
      userPic: user.profilePic || user.pic || user.avatar || "",
      eventType: "safe_checkin",
      title: checkInType,
      checkInType: checkInType,
      description: finalNote || `Milestone reached: ${checkInType} at ${finalLocation}`,
      locationName: finalLocation,
      coordinates: coordinates || null
    };

    let checkIn;
    if (useTransaction) {
      const created = await JourneyTimeline.create([createPayload], { session });
      checkIn = created[0];
    } else {
      checkIn = await JourneyTimeline.create(createPayload);
    }

    if (checkInType === "Started Journey" && (journey.status === "Planning" || journey.status === "Upcoming")) {
      journey.status = "Ongoing";
    }

    if (checkInType === "Reached Home Safely") {
      journey.status = "Completed";
      journey.completedAt = new Date();
    }

    journey.stats = journey.stats || {};
    journey.stats.checkInsCount = (journey.stats.checkInsCount || 0) + 1;
    if (useTransaction) {
      await journey.save({ session });
    } else {
      await journey.save();
    }

    const recipientIds = (journey.members || [])
      .map(m => (m.user?._id || m.user).toString())
      .filter(uId => uId !== userId.toString());

    if (useTransaction) {
      await session.commitTransaction();
      session.endSession();
    }

    const io = req.app.get("io");
    recipientIds.forEach(rId => {
      notificationService.createNotification({
        sender: userId,
        receiver: rId,
        type: "safe_checkin",
        category: "Safety",
        journey: journey._id,
        journeyModel: "Journey",
        entityId: journey._id,
        entityType: "Journey",
        title: "Milestone Reached",
        message: `📍 ${user.name || "A buddy"} checked in: ${checkInType} at ${finalLocation}.`,
        link: `/social/journeys/${journey._id}`
      }, io).catch(() => {});
    });

    const allTimeline = await JourneyTimeline.find({ journeyId: id }).sort({ createdAt: -1 });
    const safetyState = computeSafetyState(journey, allTimeline);

    return res.status(201).json({
      success: true,
      message: `Checked in: ${checkInType}!`,
      checkIn,
      timelineEntry: checkIn,
      isQuickSafe: false,
      safetyState
    });
  } catch (error) {
    if (useTransaction && session) {
      try { await session.abortTransaction(); } catch (e) {}
      try { session.endSession(); } catch (e) {}
    }
    const isWriteConflict = error.code === 112 || (error.hasErrorLabel && error.hasErrorLabel('TransientTransactionError'));
    if (isWriteConflict) {
      try {
        const { checkInType } = req.body || {};
        if (checkInType) {
          const existing = await JourneyTimeline.findOne({
            journeyId: req.params.id,
            eventType: "safe_checkin",
            checkInType
          });
          if (existing) {
            return res.status(409).json({
              success: false,
              code: "MILESTONE_ALREADY_COMPLETED",
              message: `'${checkInType}' has already been recorded for this journey.`
            });
          }
        }
        return res.status(409).json({
          success: false,
          code: "MILESTONE_ALREADY_COMPLETED",
          message: "Another check-in request is being processed. Please retry."
        });
      } catch (err) {

      }
    }
    console.error("Error doing safe check-in:", error);
    res.status(500).json({ success: false, message: error.message || "Server Error" });
  }
};

exports.getGallery = async (req, res) => {
  try {
    const { id } = req.params;
    const journey = await Journey.findById(id);
    if (journey) {
      await syncJourneyStatus(journey);
    }
    const gallery = await JourneyGallery.find({ journeyId: id }).populate("uploadedBy", "name profilePic").sort({ createdAt: -1 });
    const normalizedGallery = gallery.map((item) => {
      const it = item.toObject ? item.toObject() : { ...item };
      it.mediaUrl = toHttps(it.mediaUrl);
      it.uploaderPic = toHttps(it.uploaderPic);
      if (it.uploadedBy && typeof it.uploadedBy === "object") {
        it.uploadedBy = normalizeUserUrls(it.uploadedBy);
      }
      return it;
    });
    res.json({ success: true, gallery: normalizedGallery });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.addGalleryItem = async (req, res) => {
  try {
    const { id } = req.params;
    const { url, caption, type } = req.body;
    const userId = req.user._id || req.user.id;

    const item = await JourneyGallery.create({
      journeyId: id,
      mediaUrl: toHttps(url),
      caption,
      mediaType: type || "image",
      itemType: type === "video" ? "video" : "photo",
      uploaderId: userId,
      uploaderName: req.user.name || "",
      uploaderPic: toHttps(req.user.profilePic || req.user.pic || req.user.avatar || "")
    });

    const normalizedItem = item.toObject ? item.toObject() : { ...item };
    normalizedItem.mediaUrl = toHttps(normalizedItem.mediaUrl);
    normalizedItem.uploaderPic = toHttps(normalizedItem.uploaderPic);

    res.status(201).json({ success: true, item: normalizedItem });
  } catch (error) {
    console.error("Error adding gallery item:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.getMemories = async (req, res) => {
  try {
    const { id } = req.params;
    const journey = await Journey.findById(id);
    if (!journey) return res.status(404).json({ success: false, message: "Journey not found" });

    await syncJourneyStatus(journey);

    const isUnlocked = journey.status === "Completed";
    if (!isUnlocked) {
      return res.json({
        success: true,
        unlocked: false,
        message: "Your Scrapbook will unlock after the journey is completed",
        endDate: journey.endDate
      });
    }

    const memory = await JourneyMemory.findOne({ journeyId: id }).
    populate("comments.userId", "name profilePic");

    let normalizedMemory = null;
    if (memory) {
      normalizedMemory = memory.toObject ? memory.toObject() : { ...memory };
      normalizedMemory.coverImage = toHttps(normalizedMemory.coverImage);
      if (Array.isArray(normalizedMemory.comments)) {
        normalizedMemory.comments = normalizedMemory.comments.map((c) => ({
          ...c,
          userPic: toHttps(c.userPic),
          userId: c.userId && typeof c.userId === "object" ? normalizeUserUrls(c.userId) : c.userId,
        }));
      }
      if (Array.isArray(normalizedMemory.participants)) {
        normalizedMemory.participants = normalizedMemory.participants.map((p) => ({
          ...p,
          pic: toHttps(p.pic),
        }));
      }
    }

    res.json({
      success: true,
      unlocked: true,
      memory: normalizedMemory,
      memories: normalizedMemory ? [normalizedMemory] : []
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.addMemoryComment = async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;
    const userId = req.user._id || req.user.id;

    const journey = await Journey.findById(id);
    if (journey) {
      await syncJourneyStatus(journey);
    }

    const memory = await JourneyMemory.findOneAndUpdate(
      { journeyId: id },
      { $push: { comments: { userId, text, createdAt: new Date() } } },
      { new: true }
    ).populate("comments.userId", "name profilePic");

    if (journey) {
      const io = req.app.get("io");
      const hostId = (journey.creator?._id || journey.creator).toString();
      const user = await User.findById(userId).select("name");
      await notificationService.createNotification({
        sender: userId,
        receiver: hostId,
        type: "memory_comment",
        category: "Social",
        journey: journey._id,
        journeyModel: "Journey",
        entityId: journey._id,
        entityType: "JourneyMemory",
        title: "New Memory Comment",
        message: `${user?.name || "A traveler"} commented on memories of "${journey.title}".`,
        link: `/social/journeys/${journey._id}`
      }, io).catch(() => {});
    }

    res.json({ success: true, memory });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.reactToMemory = async (req, res) => {
  try {
    const { id } = req.params;
    const { reactionType } = req.body;
    const userId = req.user._id || req.user.id;

    const journey = await Journey.findById(id);
    if (journey) {
      await syncJourneyStatus(journey);
    }

    const memory = await JourneyMemory.findOne({ journeyId: id });
    if (!memory) return res.status(404).json({ success: false, message: "Memory not found" });

    let isNewReaction = false;
    const existingIndex = memory.reactions.findIndex((r) => r.userId.toString() === userId.toString());
    if (existingIndex > -1) {
      if (memory.reactions[existingIndex].type === reactionType) {
        memory.reactions.splice(existingIndex, 1);
      } else {
        memory.reactions[existingIndex].type = reactionType;
      }
    } else {
      memory.reactions.push({ userId, type: reactionType || "love" });
      isNewReaction = true;
    }

    await memory.save();

    if (isNewReaction && journey) {
      const io = req.app.get("io");
      const hostId = (journey.creator?._id || journey.creator).toString();
      const user = await User.findById(userId).select("name");
      await notificationService.createNotification({
        sender: userId,
        receiver: hostId,
        type: "memory_like",
        category: "Social",
        journey: journey._id,
        journeyModel: "Journey",
        entityId: journey._id,
        entityType: "JourneyMemory",
        title: "Reaction on Memory",
        message: `${user?.name || "A traveler"} reacted to memories of "${journey.title}".`,
        link: `/social/journeys/${journey._id}`
      }, io).catch(() => {});
    }

    res.json({ success: true, memory });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.getUserStatistics = async (req, res) => {
  try {
    const userId = req.params.id || req.user._id || req.user.id;

    const allJourneys = await Journey.find({
      $or: [{ creator: userId }, { "members.user": userId }]
    });

    const activeJourneys = allJourneys.filter((j) => !j.isCancelled && String(j.status || "").toLowerCase() !== "cancelled");
    const completedJourneys = activeJourneys.filter((j) => j.status === "Completed");

    let totalDurationDays = 0;
    const uniqueDestinations = new Set();
    const companionIds = new Set();

    activeJourneys.forEach((j) => {
      if (j.destination) uniqueDestinations.add(j.destination.trim().toLowerCase());
      if (j.startDate && j.endDate) {
        const start = new Date(j.startDate);
        const end = new Date(j.endDate);
        const days = Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
        totalDurationDays += days;
      } else if (j.durationDays) {
        totalDurationDays += j.durationDays;
      }

      if (j.members && Array.isArray(j.members)) {
        j.members.forEach((m) => {
          const memId = (m.user?._id || m.user).toString();
          if (memId !== userId.toString()) {
            companionIds.add(memId);
          }
        });
      }
    });

    const totalPostsCount = await Post.countDocuments({ userId: userId });
    const totalStoriesCount = await Story.countDocuments({ userId: userId });
    const userDoc = await User.findById(userId).select("followers following reputationPoints verified");

    const tripMateController = require("./tripMateController");
    const validTripMates = await tripMateController.getValidTripMates(userId);
    const tripMatesCount = validTripMates.length;

    const ongoing = activeJourneys.filter((j) => {
      const s = String(j.status || "").toLowerCase();
      return s === "ongoing" || s === "active" || s === "active now" || s === "open";
    }).length;
    const upcoming = activeJourneys.filter((j) => {
      const s = String(j.status || "").toLowerCase();
      return s === "upcoming" || s === "planning" || s === "pending" || (!["ongoing", "active", "active now", "open", "completed"].includes(s));
    }).length;

    res.json({
      success: true,
      stats: {
        totalJourneys: activeJourneys.length,
        completedJourneysCount: completedJourneys.length,
        destinationsExploredCount: uniqueDestinations.size,
        totalTravelDays: totalDurationDays,
        totalCompanionsMet: companionIds.size,
        totalPostsCount,
        totalStoriesCount,
        followersCount: userDoc?.followers?.length || 0,
        followingCount: userDoc?.following?.length || 0,
        tripMatesCount,
        reputationPoints: userDoc?.reputationPoints || 100,
        isVerified: userDoc?.verified || false,
        ongoing,
        upcoming,
        postsShared: totalPostsCount,
        companionsCount: companionIds.size,
        achievements: (() => {
          const badges = [];
          if (completedJourneys.length >= 1) {
            badges.push({ title: "First Steps", desc: "Completed your first collaborative journey." });
          }
          if (completedJourneys.length >= 5) {
            badges.push({ title: "Seasoned Traveler", desc: "Successfully completed 5 trips." });
          }
          if (totalDurationDays >= 30) {
            badges.push({ title: "Globetrotter", desc: "Spent over a month traveling the world." });
          }
          if (companionIds.size >= 3) {
            badges.push({ title: "Social Butterfly", desc: "Traveled with 3 or more mates." });
          }
          if (uniqueDestinations.size >= 3) {
            badges.push({ title: "Explorer", desc: "Visited at least 3 distinct destinations." });
          }
          return badges;
        })()
      }
    });
  } catch (error) {
    console.error("Error generating user statistics:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.getPreviousCompanions = async (req, res) => {
  try {
    const userId = req.query.userId || req.user._id || req.user.id;
    const search = req.query.search || "";
    const limit = parseInt(req.query.limit) || 50;

    const journeys = await Journey.find({
      $or: [{ creator: userId }, { "members.user": userId }],
      status: { $ne: "Cancelled" }
    }).
    populate("members.user", "name username bio pic avatar profilePic isVerified verificationStatus").
    populate("creator", "name username bio pic avatar profilePic isVerified verificationStatus").
    sort({ startDate: -1, createdAt: -1 });

    const buddyTrips = await TravelGroup.find({
      $or: [{ host: userId }, { "members.user": userId }],
      status: { $ne: "cancelled" }
    }).
    populate("members.user", "name username bio pic avatar profilePic isVerified verificationStatus").
    populate("host", "name username bio pic avatar profilePic isVerified verificationStatus").
    sort({ startDate: -1, createdAt: -1 });

    const journeySourceIds = new Set(
      journeys
        .filter((j) => (j.sourceType === "explore" || j.sourceType === "travel_group") && j.sourceId)
        .map((j) => j.sourceId.toString())
    );
    const filteredBuddyTrips = buddyTrips.filter(
      (trip) => !journeySourceIds.has((trip._id || trip.id).toString())
    );

    const companionMap = {};
    const groupedByJourney = [];

    journeys.forEach((j) => {
      const journeyCompanions = [];
      const allUsersInJourney = [];

      if (j.creator && j.creator._id) allUsersInJourney.push(j.creator);
      if (j.members && Array.isArray(j.members)) {
        j.members.forEach((m) => {
          if (m.user && m.user._id) allUsersInJourney.push(m.user);
        });
      }

      allUsersInJourney.forEach((u) => {
        const uId = u._id.toString();
        if (uId !== userId.toString()) {
          journeyCompanions.push(u);
          if (!companionMap[uId]) {
            companionMap[uId] = {
              _id: u._id,
              name: u.name,
              username: u.username,
              bio: u.bio || "Travel Enthusiast",
              profilePic: toHttps(u.profilePic || u.pic || u.avatar),
              verified: u.isVerified || u.verificationStatus === "verified",
              tripsCount: 0,
              lastJourney: {
                title: j.title,
                destination: j.destination,
                date: j.startDate || j.createdAt
              },
              category: "Previous Companions",
              pill: "Past Companion"
            };
          }
          companionMap[uId].tripsCount += 1;
        }
      });

      if (journeyCompanions.length > 0) {
        groupedByJourney.push({
          _id: j._id,
          title: j.title,
          destination: j.destination,
          startDate: j.startDate,
          companions: journeyCompanions
        });
      }
    });

    filteredBuddyTrips.forEach((trip) => {
      const allUsersInTrip = [];

      if (trip.host && trip.host._id) allUsersInTrip.push(trip.host);
      if (trip.members && Array.isArray(trip.members)) {
        trip.members.forEach((m) => {
          if (m.user && m.user._id) allUsersInTrip.push(m.user);
        });
      }

      const tripCompanions = [];
      allUsersInTrip.forEach((u) => {
        const uId = u._id.toString();
        if (uId !== userId.toString()) {
          tripCompanions.push(u);
          if (!companionMap[uId]) {
            companionMap[uId] = {
              _id: u._id,
              name: u.name,
              username: u.username,
              bio: u.bio || "Travel Enthusiast",
              profilePic: toHttps(u.profilePic || u.pic || u.avatar),
              verified: u.isVerified || u.verificationStatus === "verified",
              tripsCount: 0,
              lastJourney: {
                title: trip.title || trip.destination,
                destination: trip.destination,
                date: trip.startDate || trip.createdAt
              },
              category: "Previous Companions",
              pill: "Past Companion"
            };
          }
          companionMap[uId].tripsCount += 1;
        }
      });

      if (tripCompanions.length > 0) {
        groupedByJourney.push({
          _id: trip._id,
          title: trip.title || trip.destination,
          destination: trip.destination,
          startDate: trip.startDate,
          companions: tripCompanions
        });
      }
    });

    let companions = Object.values(companionMap);

    if (search.trim()) {
      const kw = search.toLowerCase();
      companions = companions.filter(
      (c) => c.name && c.name.toLowerCase().includes(kw) || c.username && c.username.toLowerCase().includes(kw)
      );
    }

    companions.sort((a, b) => {
      if (b.tripsCount !== a.tripsCount) return b.tripsCount - a.tripsCount;
      return new Date(b.lastJourney.date).getTime() - new Date(a.lastJourney.date).getTime();
    });

    const totalCount = companions.length;
    const slicedCompanions = companions.slice(0, limit);

    res.json({
      success: true,
      count: slicedCompanions.length,
      totalCount,
      hasMore: totalCount > limit,
      companions: slicedCompanions,
      groupedByJourney: groupedByJourney.slice(0, 10)
    });
  } catch (error) {
    console.error("Error loading previous companions:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.syncJourneyStatus = journeyLifecycleController.syncJourneyStatus;
exports.syncJourneyStatusHandler = journeyLifecycleController.syncJourneyStatusHandler;

exports.transferHost = journeyHostController.transferHost;

exports.cancelJourney = journeyCancellationController.cancelJourney;
exports.evaluateCancellationRules = journeyCancellationController.evaluateCancellationRules;

exports.inviteMembers = journeyMembershipController.inviteMembers;
exports.acceptInvitation = journeyMembershipController.acceptInvitation;
exports.rejectInvitation = journeyMembershipController.rejectInvitation;
exports.leaveJourney = journeyMembershipController.leaveJourney;
exports.removeMember = journeyMembershipController.removeMember;
exports.getMyInvitations = journeyMembershipController.getMyInvitations;
exports.getJourneyInvitations = journeyMembershipController.getJourneyInvitations;
exports.resendInvitation = journeyMembershipController.resendInvitation;
exports.cancelInvitation = journeyMembershipController.cancelInvitation;
exports.updateMemberRole = journeyMembershipController.updateMemberRole;
exports.requestToJoinJourney = journeyMembershipController.requestToJoinJourney;
exports.getJourneyJoinRequests = journeyMembershipController.getJourneyJoinRequests;
exports.cancelJourneyJoinRequest = journeyMembershipController.cancelJourneyJoinRequest;
exports.acceptJourneyJoinRequest = journeyMembershipController.acceptJourneyJoinRequest;
exports.rejectJourneyJoinRequest = journeyMembershipController.rejectJourneyJoinRequest;
exports.getMyJoinRequest = journeyMembershipController.getMyJoinRequest;
exports.revokeSocketRoomAccess = journeyMembershipController.revokeSocketRoomAccess;
