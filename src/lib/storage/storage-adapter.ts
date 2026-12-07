import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

export interface StorageUploadResult {
  storageKey: string;
  fileSizeBytes: number;
  checksumSha256: string;
}

export interface StorageAdapter {
  uploadDocument(fileBuffer: Buffer, fileName: string): Promise<StorageUploadResult>;
  getDocumentBuffer(storageKey: string): Promise<Buffer>;
  deleteDocument(storageKey: string): Promise<void>;
}

/**
 * Local Disk Storage Adapter for development and testing.
 * Stores files outside public web directory with non-guessable hashed filenames.
 */
export class LocalStorageAdapter implements StorageAdapter {
  private baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = baseDir || path.join(process.cwd(), ".private_storage");
  }

  private async ensureDir() {
    try {
      await fs.mkdir(this.baseDir, { recursive: true });
    } catch {
      // directory already exists
    }
  }

  async uploadDocument(fileBuffer: Buffer, fileName: string): Promise<StorageUploadResult> {
    await this.ensureDir();
    const checksumSha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");
    const ext = path.extname(fileName) || ".pdf";
    const storageKey = `docs/${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;
    const fullPath = path.join(this.baseDir, storageKey);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, fileBuffer);

    return {
      storageKey,
      fileSizeBytes: fileBuffer.length,
      checksumSha256,
    };
  }

  async getDocumentBuffer(storageKey: string): Promise<Buffer> {
    const fullPath = path.join(this.baseDir, storageKey);
    return await fs.readFile(fullPath);
  }

  async deleteDocument(storageKey: string): Promise<void> {
    const fullPath = path.join(this.baseDir, storageKey);
    try {
      await fs.unlink(fullPath);
    } catch {
      // ignore if already deleted
    }
  }
}

/**
 * Supabase Storage Adapter for production cloud persistence.
 * Stores real PDF files in a private "documents" bucket.
 */
export class SupabaseStorageAdapter implements StorageAdapter {
  private bucketName = "documents";
  private bucketChecked = false;

  private getClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    return createClient(url, key, { auth: { persistSession: false } });
  }

  private async ensureBucket() {
    if (this.bucketChecked) return;
    const sb = this.getClient();
    const { data: buckets } = await sb.storage.listBuckets();
    const exists = (buckets || []).some((b) => b.name === this.bucketName);
    if (!exists) {
      await sb.storage.createBucket(this.bucketName, {
        public: false,
        fileSizeLimit: 50 * 1024 * 1024, // 50 MB max
        allowedMimeTypes: ["application/pdf"],
      });
    }
    this.bucketChecked = true;
  }

  async uploadDocument(fileBuffer: Buffer, fileName: string): Promise<StorageUploadResult> {
    await this.ensureBucket();
    const sb = this.getClient();
    const checksumSha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");
    const ext = path.extname(fileName) || ".pdf";
    const storageKey = `docs/${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;

    const { error } = await sb.storage.from(this.bucketName).upload(storageKey, fileBuffer, {
      contentType: "application/pdf",
      upsert: false,
    });

    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }

    return {
      storageKey,
      fileSizeBytes: fileBuffer.length,
      checksumSha256,
    };
  }

  async getDocumentBuffer(storageKey: string): Promise<Buffer> {
    const sb = this.getClient();
    const { data, error } = await sb.storage.from(this.bucketName).download(storageKey);
    if (error || !data) {
      throw new Error(`Supabase Storage download failed: ${error?.message || "No data"}`);
    }
    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async deleteDocument(storageKey: string): Promise<void> {
    const sb = this.getClient();
    await sb.storage.from(this.bucketName).remove([storageKey]);
  }
}

let activeStorage: StorageAdapter | null = null;

export function getStorageAdapter(): StorageAdapter {
  if (!activeStorage) {
    const useSupabase =
      !process.env.VITEST &&
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

    activeStorage = useSupabase ? new SupabaseStorageAdapter() : new LocalStorageAdapter();
  }
  return activeStorage;
}
