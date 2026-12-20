const SKILL_ALIASES = {
  js: 'javascript',
  ts: 'typescript',
  reactjs: 'react',
  'react.js': 'react',
  nodejs: 'node.js',
  node: 'node.js',
  expressjs: 'express',
  'express.js': 'express',
  nextjs: 'next.js',
  mongo: 'mongodb',
  postgres: 'postgresql',
  tailwind: 'tailwind css',
  tailwindcss: 'tailwind css',
  rest: 'rest api',
  restful: 'rest api',
  k8s: 'kubernetes',
  py: 'python',
  cplusplus: 'c++',
  csharp: 'c#',
};

const normalizeSkill = (skill = '') => {
  const cleaned = String(skill).trim().toLowerCase();
  if (!cleaned) return '';
  return SKILL_ALIASES[cleaned] || cleaned;
};

/**
 * Computes an explainable Candidate-Job match percentage (0-100) kept strictly
 * independent of interviewer evaluation scores and without automatic rejection.
 */
const calculateCandidateJobMatch = (candidate, job) => {
  if (!candidate || !job) {
    return {
      matchScore: 0,
      breakdown: { skillsScore: 0, skillsWeight: 70, experienceScore: 0, experienceWeight: 30 },
      matchedSkills: [],
      missingSkills: [],
      extraSkills: [],
      explanation: 'Job or candidate details unavailable for matching.',
    };
  }

  const jobSkills = Array.isArray(job.skills) ? job.skills.filter(Boolean) : [];
  const candidateSkills = Array.isArray(candidate.skills) ? candidate.skills.filter(Boolean) : [];

  const candidateSkillMap = new Map();
  for (const raw of candidateSkills) {
    const norm = normalizeSkill(raw);
    if (norm && !candidateSkillMap.has(norm)) {
      candidateSkillMap.set(norm, raw);
    }
  }

  const matchedSkills = [];
  const missingSkills = [];
  const matchedNormalized = new Set();

  for (const reqSkill of jobSkills) {
    const norm = normalizeSkill(reqSkill);
    if (!norm) continue;
    if (candidateSkillMap.has(norm)) {
      matchedSkills.push(reqSkill);
      matchedNormalized.add(norm);
    } else {
      missingSkills.push(reqSkill);
    }
  }

  const extraSkills = candidateSkills.filter((s) => !matchedNormalized.has(normalizeSkill(s)));

  const hasSkillCriteria = jobSkills.length > 0;
  const skillsScore = hasSkillCriteria ? (matchedSkills.length / jobSkills.length) * 100 : 100;

  const candExp = Number(candidate.experience ?? 0);
  const expMin = Number(job.experienceMin ?? 0);
  const expMax = job.experienceMax != null ? Number(job.experienceMax) : null;
  const hasExpCriteria = expMin > 0 || expMax != null;

  let experienceScore = 100;
  let experienceNote = 'Meets baseline experience expectations';

  if (hasExpCriteria) {
    if (candExp >= expMin && (expMax == null || candExp <= expMax)) {
      experienceScore = 100;
      experienceNote =
        expMax != null
          ? `Experience (${candExp} yrs) fits the ${expMin}–${expMax} yrs range`
          : `Experience (${candExp} yrs) meets the ${expMin}+ yrs requirement`;
    } else if (candExp < expMin && expMin > 0) {
      experienceScore = Math.max(0, Math.round((candExp / expMin) * 100));
      experienceNote = `Experience (${candExp} yrs) is below the ${expMin} yrs target (${experienceScore}%)`;
    } else if (expMax != null && candExp > expMax) {
      experienceScore = 85;
      experienceNote = `Experience (${candExp} yrs) exceeds the ${expMax} yrs target range`;
    }
  }

  let skillsWeight = 70;
  let experienceWeight = 30;
  if (!hasSkillCriteria && hasExpCriteria) {
    skillsWeight = 0;
    experienceWeight = 100;
  } else if (hasSkillCriteria && !hasExpCriteria) {
    skillsWeight = 100;
    experienceWeight = 0;
  }

  const matchScore = Math.round(
    (skillsScore * skillsWeight + experienceScore * experienceWeight) / (skillsWeight + experienceWeight || 1)
  );

  const skillSummary = hasSkillCriteria
    ? `Matched ${matchedSkills.length} of ${jobSkills.length} required skill(s)`
    : 'No required skills specified on job';

  return {
    matchScore,
    breakdown: {
      skillsScore: Math.round(skillsScore),
      skillsWeight,
      experienceScore: Math.round(experienceScore),
      experienceWeight,
    },
    matchedSkills,
    missingSkills,
    extraSkills,
    explanation: `${skillSummary}. ${experienceNote}.`,
  };
};

module.exports = { calculateCandidateJobMatch, normalizeSkill };
