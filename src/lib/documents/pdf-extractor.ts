/**
 * Server-side PDF page count & per-page text extraction using pdf-parse v2.
 */

export interface ExtractedPdfContent {
  pageCount: number;
  pages: string[];
}

export async function extractPdfMetadataAndPages(
  pdfBuffer: Buffer
): Promise<ExtractedPdfContent | null> {
  if (!pdfBuffer || pdfBuffer.length < 16) return null;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PDFParse } = require("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(pdfBuffer) });
    const result = await parser.getText();
    await parser.destroy?.();

    const pages: string[] = Array.isArray(result?.pages)
      ? result.pages.map((p: any) => String(p?.text || "").trim())
      : result?.text
        ? [String(result.text).trim()]
        : [];

    const pageCount = Math.max(1, Number(result?.total || pages.length || 1));
    return {
      pageCount,
      pages,
    };
  } catch (err) {
    console.warn("[PDF Extractor] Could not parse PDF text/pages:", err);
    return null;
  }
}

export async function extractSinglePdfPageText(
  pdfBuffer: Buffer,
  pageNumber: number
): Promise<string | null> {
  const extracted = await extractPdfMetadataAndPages(pdfBuffer);
  if (!extracted || pageNumber < 1 || pageNumber > extracted.pages.length) {
    return null;
  }
  const text = extracted.pages[pageNumber - 1]?.trim();
  return text && text.length > 0 ? text : null;
}
