import { describe, expect, it } from "vitest";
import { scorePublicationMatch } from "@/lib/search/publication-search";

const SAMPLE_DOCS = [
  {
    id: "doc-concrete",
    accessCode: "SOM-CONC1",
    title: "Concrete Technology & Mix Design",
    description: "Civil engineering lecture handouts covering aggregates, curing, and strength testing.",
    courseCode: "CIV 2104",
    courseName: "Civil Engineering Materials",
    documentType: "lecture_notes",
    lecturerName: "Eng. Sarah Kigozi",
    institutionName: "Makerere University",
    institutionShortCode: "MAK",
    topics: ["Concrete", "Cement", "Structural Testing"],
  },
  {
    id: "doc-algorithms",
    accessCode: "SOM-ALG2",
    title: "Data Structures & Algorithms",
    description: "Trees, graphs, and dynamic programming past paper solutions.",
    courseCode: "CSC 2101",
    courseName: "Algorithms",
    documentType: "past_paper_solution",
    lecturerName: "Assoc. Prof. David Okello",
    institutionName: "Makerere University",
    institutionShortCode: "MAK",
    topics: ["Graphs", "Sorting"],
  },
];

describe("Publication Search Scoring", () => {
  it("matches queries containing format noise words like 'concrete pdf'", () => {
    expect(scorePublicationMatch(SAMPLE_DOCS[0], "concrete pdf")).toBeGreaterThan(0);
    expect(scorePublicationMatch(SAMPLE_DOCS[1], "concrete pdf")).toBe(0);
  });

  it("matches compact course codes without spaces or hyphens", () => {
    expect(scorePublicationMatch(SAMPLE_DOCS[1], "csc2101")).toBeGreaterThan(0);
    expect(scorePublicationMatch(SAMPLE_DOCS[1], "CSC-2101")).toBeGreaterThan(0);
  });

  it("supports minor typos in publication titles and topics", () => {
    expect(scorePublicationMatch(SAMPLE_DOCS[0], "concete")).toBeGreaterThan(0);
    expect(scorePublicationMatch(SAMPLE_DOCS[0], "concret")).toBeGreaterThan(0);
  });

  it("matches human-readable document type labels like 'past paper'", () => {
    expect(scorePublicationMatch(SAMPLE_DOCS[1], "algorithms past paper")).toBeGreaterThan(0);
  });

  it("ranks title matches higher than description-only matches", () => {
    const titleMatch = {
      ...SAMPLE_DOCS[0],
      title: "Concrete Design Handbook",
      description: "Civil engineering guide",
    };
    const descOnlyMatch = {
      ...SAMPLE_DOCS[1],
      title: "Structural Engineering Basics",
      description: "Includes a brief chapter on concrete testing.",
    };
    expect(scorePublicationMatch(titleMatch, "concrete")).toBeGreaterThan(
      scorePublicationMatch(descOnlyMatch, "concrete")
    );
  });
});
