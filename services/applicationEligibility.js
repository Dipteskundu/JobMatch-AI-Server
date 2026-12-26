function normalizeSkill(skill) {
  return typeof skill === "string" ? skill.trim().toLowerCase() : "";
}

export function hasVerifiedSkills(candidate) {
  return Boolean(candidate?.isSkillVerified);
}
