import { describe, it, expect } from "vitest";
import {
  extractPdfMetadataAndPages,
  extractSinglePdfPageText,
} from "@/lib/documents/pdf-extractor";

describe("PDF Extractor Utility", () => {
  it("returns null gracefully for empty or too-small buffers", async () => {
    expect(await extractPdfMetadataAndPages(Buffer.from(""))).toBeNull();
    expect(await extractPdfMetadataAndPages(Buffer.from("%PDF"))).toBeNull();
  });

  it("handles malformed PDF buffers without throwing", async () => {
    const result = await extractSinglePdfPageText(
      Buffer.from("%PDF-1.7\nnot-a-real-pdf-xref-table-content"),
      1
    );
    expect(result).toBeNull();
  });
});
