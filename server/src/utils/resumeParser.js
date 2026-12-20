const fs = require('fs');
const pdfParse = require('pdf-parse/lib/pdf-parse');
const ApiError = require('./apiError');
const { verifyPdfMagicBytes, removeUploadedFile } = require('../middleware/upload');

const KNOWN_SKILLS = [
  'JavaScript',
  'TypeScript',
  'React',
  'Next.js',
  'Redux',
  'Vue.js',
  'Angular',
  'HTML',
  'CSS',
  'Tailwind CSS',
  'Bootstrap',
  'Node.js',
  'Express.js',
  'Express',
  'NestJS',
  'Python',
  'Django',
  'Flask',
  'FastAPI',
  'Java',
  'Spring Boot',
  'C++',
  'C#',
  '.NET',
  'Go',
  'Rust',
  'PHP',
  'Laravel',
  'Ruby on Rails',
  'MongoDB',
  'Mongoose',
  'PostgreSQL',
  'MySQL',
  'SQLite',
  'Redis',
  'SQL',
  'GraphQL',
  'REST API',
  'Microservices',
  'Docker',
  'Kubernetes',
  'AWS',
  'Azure',
  'GCP',
  'Terraform',
  'Linux',
  'CI/CD',
  'Git',
  'GitHub Actions',
  'Jenkins',
  'Jest',
  'Supertest',
  'Cypress',
  'Playwright',
  'Postman',
  'Figma',
  'UI/UX',
  'Machine Learning',
  'Deep Learning',
  'TensorFlow',
  'PyTorch',
  'Pandas',
  'NumPy',
  'Power BI',
  'Tableau',
  'Agile',
  'Scrum',
  'Jira',
];

const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const extractEmail = (text) => {
  const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0].toLowerCase() : '';
};

const extractPhone = (text) => {
  const matches = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}/g) || [];
  for (const raw of matches) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
      return digits.slice(1);
    }
    if (digits.length >= 10 && digits.length <= 15) {
      return raw.trim();
    }
  }
  return '';
};

const extractName = (lines, email) => {
  const skipWords = /^(resume|curriculum vitae|cv|profile|summary|contact|email|phone|mobile|address|linkedin|github)$/i;
  const emailPrefix = email ? email.split('@')[0].toLowerCase() : '';

  for (const line of lines.slice(0, 8)) {
    const clean = line.replace(/[|•·]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 3 || clean.length > 60) continue;
    if (clean.includes('@') || /https?:\/\/|www\./i.test(clean) || /\d/.test(clean)) continue;
    if (skipWords.test(clean)) continue;

    const words = clean.split(' ').filter(Boolean);
    if (words.length >= 2 && words.length <= 4 && words.every((w) => /^[A-Za-z][A-Za-z.'-]*$/.test(w))) {
      return clean;
    }
  }

  if (emailPrefix && /^[a-z]+([._-][a-z]+)+$/i.test(emailPrefix)) {
    return emailPrefix
      .split(/[._-]/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(' ');
  }
  return '';
};

const extractSkills = (text) => {
  const found = [];
  const seen = new Set();

  const addSkill = (label) => {
    const norm = label.toLowerCase();
    if (!seen.has(norm)) {
      seen.add(norm);
      found.push(label);
    }
  };

  for (const skill of KNOWN_SKILLS) {
    const rx = new RegExp(`(^|[^a-zA-Z0-9+#.])${escapeRx(skill)}($|[^a-zA-Z0-9+#.])`, 'i');
    if (rx.test(text)) {
      addSkill(skill);
    }
  }

  // Also parse explicit "Skills: ..." lines if present
  const skillsLineMatch = text.match(/(?:technical\s+)?skills\s*[:\-]\s*([^\n\r]+)/i);
  if (skillsLineMatch) {
    const items = skillsLineMatch[1]
      .split(/[,|•/]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2 && s.length <= 35 && !/\d{4}/.test(s));
    for (const item of items) {
      addSkill(item);
    }
  }

  return found;
};

const extractExperience = (text) => {
  const explicitMatches = [
    ...text.matchAll(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|work experience|exp)/gi),
  ];
  let best = null;
  for (const m of explicitMatches) {
    const val = parseFloat(m[1]);
    if (!Number.isNaN(val) && val >= 0 && val <= 50) {
      best = best === null ? val : Math.max(best, val);
    }
  }
  if (best !== null) return best;

  // Fallback: compute span from explicit work year ranges like 2021 - 2025 or 2021 - Present
  const currentYear = new Date().getFullYear();
  const rangeMatches = [
    ...text.matchAll(/\b(20\d{2}|19\d{2})\s*[-–—to]+\s*(20\d{2}|present|current)\b/gi),
  ];
  let minStart = null;
  let maxEnd = null;
  for (const m of rangeMatches) {
    const start = parseInt(m[1], 10);
    const end = /present|current/i.test(m[2]) ? currentYear : parseInt(m[2], 10);
    if (end >= start && end - start <= 45) {
      minStart = minStart === null ? start : Math.min(minStart, start);
      maxEnd = maxEnd === null ? end : Math.max(maxEnd, end);
    }
  }
  if (minStart !== null && maxEnd !== null) {
    return Math.max(0, maxEnd - minStart);
  }
  return null;
};

const extractEducation = (lines) => {
  const degreeRx =
    /\b(B\.?Tech|B\.?E\.?|M\.?Tech|M\.?E\.?|BCA|MCA|B\.?Sc|M\.?Sc|MBA|BBA|B\.?Com|M\.?Com|Ph\.?D|Bachelor(?:'s)?|Master(?:'s)?|Diploma|Associate)\b/i;

  const matches = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.length > 140) continue;
    if (degreeRx.test(line)) {
      matches.push(line);
      if (matches.length >= 2) break;
    }
  }
  return matches.join(' | ');
};

/**
 * Parses an uploaded PDF resume file without saving anything to MongoDB.
 * Cleans up the temporary file before returning extracted preview fields.
 */
const parseResumeFile = async (file) => {
  if (!file || (!Buffer.isBuffer(file.buffer) && !file.path)) {
    throw new ApiError(400, 'Resume PDF file is required');
  }

  try {
    await verifyPdfMagicBytes(file);
    const buffer = Buffer.isBuffer(file.buffer) ? file.buffer : await fs.promises.readFile(file.path);

    let parsed;
    try {
      parsed = await pdfParse(new Uint8Array(buffer));
    } catch {
      throw new ApiError(400, 'Could not read text from the uploaded PDF file');
    }

    const rawText = (parsed?.text || '').replace(/\r/g, '\n');
    const lines = rawText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const email = extractEmail(rawText);
    const phone = extractPhone(rawText);
    const name = extractName(lines, email);
    const skills = extractSkills(rawText);
    const experience = extractExperience(rawText);
    const education = extractEducation(lines);

    const warnings = [];
    if (lines.length === 0) {
      warnings.push(
        'No selectable text found in PDF (it may be a scanned image). Please enter candidate details manually.'
      );
    } else {
      if (!name) warnings.push('Could not reliably detect candidate name; please verify manually.');
      if (!email) warnings.push('Could not detect email address; please enter manually.');
    }

    return {
      extracted: {
        name,
        email,
        phone,
        skills,
        education,
        experience: experience !== null ? experience : '',
      },
      meta: {
        textExtracted: lines.length > 0,
        pageCount: parsed?.numpages || 1,
        warnings,
      },
    };
  } finally {
    await removeUploadedFile(file);
  }
};

module.exports = { parseResumeFile, KNOWN_SKILLS };
