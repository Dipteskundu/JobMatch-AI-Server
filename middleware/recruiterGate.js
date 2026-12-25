export async function requireRecruiter(req, res, next) {
  const role = req.user && req.user.role;
  if (!role) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  if (role !== "recruiter" && role !== "employer" && role !== "admin") {
    return res.status(403).json({ success: false, message: "Recruiter access required" });
  }

  // Check if recruiter is verified
  const db = getDB();
  let user = null;
  if (req.user && req.user.uid) {
    user = await db.collection('users').findOne({ firebaseUid: req.user.uid });
  }
  if (user && user.role === 'recruiter' && !user.isRecruiterVerified) {
    return res.status(403).json({
      success: false,
      message: "Recruiter must complete verification before posting jobs",
    });
  }
  next();
}

export function requireAdmin(req, res, next) {
  const role = req.user && req.user.role;
  if (!role || role !== "admin") {
    return res.status(403).json({ success: false, message: "Admin access required" });
  }
  next();
}
