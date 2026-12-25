function normalizeSkill(skill) {
  return typeof skill === "string" ? skill.trim().toLowerCase() : "";
}

export function hasVerifiedSkills(candidate) {
  const skills = Array.isArray(candidate?.skills) ? candidate.skills : [];
  if (skills.length === 0) return false;
  if (candidate.isSkillVerified === true) return true;

  const verifiedSkills = Array.isArray(candidate.verifiedSkills)
    ? new Set(candidate.verifiedSkills.map(normalizeSkill).filter(Boolean))
    : new Set();

  return skills.every((skill) => {
    const normalized = normalizeSkill(skill);
    return normalized !== "" && verifiedSkills.has(normalized);
  });
}
