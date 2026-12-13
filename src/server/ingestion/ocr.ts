/**
 * OCR fallback boundary for scanned PDFs (no text layer).
 *
 * The Gemini reader (ai/media.ts) implements this when the Gemini engine is configured. It only copies
 * out what is printed; the rule-based parser still reads the rows, and the person confirms them before
 * they are saved (see pending-report.ts). Without it, scans return `pdf_no_text_layer`.
 */
export interface OcrProvider {
  readonly id: string;
  isAvailable(): boolean;
  /** Rows that were visible but not legible enough to copy. Set by recognise(). */
  readonly unclear?: string[];
  /** Returns plain-text lines per page. */
  recognise(bytes: Uint8Array, mimeType?: string): Promise<{ pageNumber: number; lines: string[] }[]>;
}

export const unavailableOcr: OcrProvider = {
  id: "none",
  isAvailable: () => false,
  recognise: async () => {
    throw new Error("No OCR provider configured");
  },
};

/** Below this many characters across the document we treat the PDF as image-only. */
export const MIN_TEXT_LAYER_CHARS = 40;
