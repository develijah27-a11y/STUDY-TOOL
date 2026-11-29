import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format exact integer UGX amounts according to Bank of Uganda / East African convention.
 * e.g., 5000 -> "UGX 5,000"
 */
export function formatUGX(amount: number | bigint): string {
  const intAmount = typeof amount === "bigint" ? Number(amount) : Math.round(amount);
  return `UGX ${new Intl.NumberFormat("en-UG").format(intAmount)}`;
}

/**
 * Format date in clear readable format: e.g. "06 Nov 2026, 14:30"
 */
export function formatDate(date: string | Date | number): string {
  const d = new Date(date);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/**
 * Truncate long strings safely with ellipsis
 */
export function truncate(text: string, length: number): string {
  if (!text || text.length <= length) return text;
  return `${text.slice(0, length)}...`;
}

/**
 * Center-crop and compress a profile photo to a crisp 160x160 JPEG Data URL (<10KB).
 */
export function compressProfileImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Deterministic formatted SomaUG Wallet Account Number from userId (e.g., "SOMA-4920-8019").
 */
export function formatWalletAccountNumber(userId: string): string {
  const str = userId || "somaug-user";
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  const part1 = String((hash % 9000) + 1000);
  const digits = str.replace(/\D/g, "");
  const part2 = digits.length >= 4 ? digits.slice(-4) : String(((hash >> 4) % 9000) + 1000);
  return `SOMA-${part1}-${part2}`;
}

