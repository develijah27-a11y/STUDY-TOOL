const DOCUMENT_TYPE_SEARCH_LABELS: Record<string, string> = {
  lecture_notes: "lecture notes",
  past_paper_solution: "past paper solution exam marking guide",
  study_guide: "study guide revision",
  lab_manual: "lab manual practical handbook",
  curriculum_summary: "curriculum summary cheat sheet",
  textbook_supplement: "textbook supplement",
  assignment_guide: "assignment guide coursework",
};

const NOISE_QUERY_TOKENS = new Set([
  "pdf",
  "doc",
  "docx",
  "document",
  "file",
  "ebook",
  "material",
  "materials",
  "the",
  "a",
  "an",
  "of",
  "for",
  "in",
  "on",
  "and",
  "to",
  "by",
]);

export interface SearchablePublication {
  id?: string;
  accessCode?: string;
  title?: string;
  description?: string;
  courseCode?: string;
  courseName?: string;
  courseUnitId?: string;
  documentType?: string;
  lecturerName?: string;
  institutionName?: string;
  institutionShortCode?: string;
  topics?: string[];
  salesCount?: number;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[-_/.,:;()[\]{}]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isWithinEditDistance(a: string, b: string, maxDist: number): boolean {
  if (Math.abs(a.length - b.length) > maxDist) return false;
  if (a === b) return true;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return false;
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length] <= maxDist;
}

function tokenMatchesText(token: string, normalizedText: string, words: string[]): boolean {
  if (!normalizedText) return false;
  if (normalizedText.includes(token)) return true;

  const compactText = normalizedText.replace(/\s+/g, "");
  if (token.length >= 3 && compactText.includes(token)) return true;

  if (token.length >= 4) {
    const maxDist = token.length >= 7 ? 2 : 1;
    for (const word of words) {
      if (word.length >= 3 && isWithinEditDistance(token, word, maxDist)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Scores how well a publication matches a user search query.
 * Returns 0 if it does not match, or a positive relevance score (> 0) if it matches.
 */
export function scorePublicationMatch(doc: SearchablePublication, rawQuery: string): number {
  const normalizedQuery = normalizeText(rawQuery);
  if (!normalizedQuery) return 1;

  const rawTokens = normalizedQuery.split(" ").filter(Boolean);
  const filteredTokens = rawTokens.filter((t) => !NOISE_QUERY_TOKENS.has(t));
  const queryTokens = filteredTokens.length > 0 ? filteredTokens : rawTokens;

  const title = normalizeText(doc.title || "");
  const course = normalizeText(
    [doc.courseCode || "", doc.courseName || "", doc.accessCode || "", doc.id || ""].join(" ")
  );
  const topicsAndType = normalizeText(
    [
      ...(Array.isArray(doc.topics) ? doc.topics : []),
      DOCUMENT_TYPE_SEARCH_LABELS[doc.documentType || ""] || doc.documentType || "",
    ].join(" ")
  );
  const meta = normalizeText(
    [doc.lecturerName || "", doc.institutionName || "", doc.institutionShortCode || ""].join(" ")
  );
  const description = normalizeText(`${doc.description || ""} pdf`);

  const allText = `${title} ${course} ${topicsAndType} ${meta} ${description}`.trim();
  const allWords = Array.from(new Set(allText.split(" ").filter(Boolean)));
  const titleWords = title.split(" ").filter(Boolean);
  const courseWords = course.split(" ").filter(Boolean);
  const topicWords = topicsAndType.split(" ").filter(Boolean);
  const metaWords = meta.split(" ").filter(Boolean);
  const descWords = description.split(" ").filter(Boolean);

  let totalScore = 0;

  // Exact phrase bonus
  const meaningfulPhrase = queryTokens.join(" ");
  if (meaningfulPhrase && title.includes(meaningfulPhrase)) {
    totalScore += 25;
  }

  for (const token of queryTokens) {
    let tokenScore = 0;
    if (tokenMatchesText(token, title, titleWords)) tokenScore += 10;
    if (tokenMatchesText(token, course, courseWords)) tokenScore += 8;
    if (tokenMatchesText(token, topicsAndType, topicWords)) tokenScore += 6;
    if (tokenMatchesText(token, meta, metaWords)) tokenScore += 4;
    if (tokenMatchesText(token, description, descWords)) tokenScore += 2;

    if (tokenScore === 0) {
      return 0;
    }
    totalScore += tokenScore;
  }

  // Fallback check if every word was stripped as noise
  if (totalScore === 0 && !tokenMatchesText(normalizedQuery, allText, allWords)) {
    return 0;
  }

  return totalScore;
}
