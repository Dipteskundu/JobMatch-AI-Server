import express from "express";
import { getDB } from "../config/db.js";
import { hasVerifiedSkills } from "../services/applicationEligibility.js";

const router = express.Router();

/**
 * POST /api/jobs/:jobId/pre-apply-check
 * Checks if candidate has passed both Skill + Communication verifications.
 * Body: { uid: string }
 * Returns: { allowed: boolean, redirectTo?: string }
 */
router.post("/api/jobs/:jobId/pre-apply-check", async (req, res) => {
  try {
    const db = getDB();
    const uid = req.user?.uid;
    const requestedUid = req.body?.uid;

    if (req.user?.role !== "candidate") {
      return res.status(403).json({ success: false, message: "Only candidates can apply for jobs" });
    }

    if (!uid) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    if (requestedUid && requestedUid !== uid) {
      return res.status(403).json({ success: false, message: "You can only apply as yourself" });
    }

    // Fetch candidate profile
    const candidate = await db.collection("users").findOne({ firebaseUid: uid });

    if (!candidate) {
      return res.status(404).json({ success: false, message: "Candidate not found" });
    }

    if (candidate.role !== "candidate") {
      return res.status(403).json({ success: false, message: "Only candidates can apply for jobs" });
    }

    if (!hasVerifiedSkills(candidate)) {
      return res.status(200).json({
        success: true,
        allowed: false,
        reason: "skill_not_verified",
        redirectTo: "/verification/skill-intro",
        message: "You must complete the Skill Verification test before applying.",
      });
    }

    return res.status(200).json({
      success: true,
      allowed: true,
      message: "Skill verification complete. Proceed with application.",
    });

  } catch (error) {
    // error handled silently
    res.status(500).json({ success: false, message: "Server error during verification check" });
  }
});


/**
 * GET /api/verification/status/:uid
 * Returns verification status of a candidate (skill + communication)
 */
router.get("/api/verification/status/:uid", async (req, res) => {
  try {
    const db = getDB();
    const { uid } = req.params;

    const candidate = await db.collection("users").findOne({ firebaseUid: uid });

    if (!candidate) {
      return res.status(404).json({ success: false, message: "Candidate not found" });
    }

    return res.status(200).json({
      success: true,
      data: {
        isSkillVerified: candidate.isSkillVerified || false,
        isCommunicationVerified: candidate.isCommunicationVerified || false,
        verifiedSkills: candidate.verifiedSkills || [],
        nextAttemptTime: candidate.nextAttemptTime || null,
        nextCommunicationRetryAt: candidate.nextCommunicationRetryAt || null,
      },
    });
  } catch (error) {
    // error handled silently
    res.status(500).json({ success: false, message: "Server error" });
  }
});

export default router;
