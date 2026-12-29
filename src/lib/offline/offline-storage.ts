/**
 * IndexedDB Offline Storage Manager for SomaUG Academic
 * Stores encrypted document chunks, offline licenses, reading progress, and material metadata.
 *
 * NOTE: Original decrypted PDFs are NEVER stored here. Only authenticated AES-GCM
 * encrypted chunks and signed offline licenses reside in IndexedDB.
 */

import { EncryptedChunkPayload } from "@/lib/crypto/document-encryption";
import { OfflineLicense } from "@/lib/offline/offline-license";

export interface OfflineMaterialMeta {
  documentId: string;
  studentId?: string;
  title: string;
  lecturerName: string;
  institutionName: string;
  courseCode: string;
  courseName?: string;
  pageCount: number;
  fileSizeBytes: number;
  documentVersion: number;
  availableVersion?: number;
  downloadedAt: string;
  lastUpdatedAt?: string;
  lastReadPage: number;
  totalChunks: number;
  licenseId: string;
  keyHex: string; // Wrapped / derived decryption key for this material
  downloadStatus?: "completed" | "failed" | "paused" | "downloading";
  downloadError?: string;
  completedChunks?: number;
}

export interface ReadingProgressRecord {
  documentId: string;
  lastReadPage: number;
  totalPages: number;
  updatedAt: string;
}

export interface StorageEstimateResult {
  usedBytes: number;
  quotaBytes?: number;
  percentageUsed: number;
  offlineDocumentsCount: number;
  persistent: boolean;
}

const DB_NAME = "SomaUG_OfflineStore_v1";
const DB_VERSION = 2;

class OfflineStorageManager {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getDB(): Promise<IDBDatabase> {
    if (typeof window === "undefined" || !window.indexedDB) {
      return Promise.reject(new Error("IndexedDB is not supported in this environment"));
    }

    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains("offline_materials")) {
          db.createObjectStore("offline_materials", { keyPath: "documentId" });
        }

        if (!db.objectStoreNames.contains("encrypted_chunks")) {
          // Key path is composite: documentId + "_" + chunkIndex
          const chunkStore = db.createObjectStore("encrypted_chunks", { keyPath: "id" });
          chunkStore.createIndex("by_document", "documentId", { unique: false });
        }

        if (!db.objectStoreNames.contains("offline_licenses")) {
          db.createObjectStore("offline_licenses", { keyPath: "documentId" });
        }

        if (!db.objectStoreNames.contains("reading_progress")) {
          db.createObjectStore("reading_progress", { keyPath: "documentId" });
        }

        if (!db.objectStoreNames.contains("download_sessions")) {
          db.createObjectStore("download_sessions", { keyPath: "documentId" });
        }

        if (!db.objectStoreNames.contains("annotations")) {
          const annStore = db.createObjectStore("annotations", { keyPath: "id" });
          annStore.createIndex("by_document", "documentId", { unique: false });
          annStore.createIndex("by_student", "studentId", { unique: false });
          annStore.createIndex("by_sync_status", "syncStatus", { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return this.dbPromise;
  }

  // --- Chunks ---
  public async saveChunk(
    documentId: string,
    chunkIndex: number,
    payload: EncryptedChunkPayload
  ): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("encrypted_chunks", "readwrite");
      const store = tx.objectStore("encrypted_chunks");
      const id = `${documentId}_chunk_${chunkIndex}`;
      store.put({
        id,
        documentId,
        chunkIndex,
        payload,
        savedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getChunksForDocument(documentId: string): Promise<EncryptedChunkPayload[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("encrypted_chunks", "readonly");
      const store = tx.objectStore("encrypted_chunks");
      const index = store.index("by_document");
      const request = index.getAll(IDBKeyRange.only(documentId));

      request.onsuccess = () => {
        const records = request.result || [];
        records.sort((a, b) => a.chunkIndex - b.chunkIndex);
        resolve(records.map((r) => r.payload));
      };
      request.onerror = () => reject(request.error);
    });
  }

  public async getCompletedChunkIndices(documentId: string): Promise<number[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("encrypted_chunks", "readonly");
      const store = tx.objectStore("encrypted_chunks");
      const index = store.index("by_document");
      const request = index.getAll(IDBKeyRange.only(documentId));

      request.onsuccess = () => {
        const records = request.result || [];
        resolve(records.map((r) => r.chunkIndex));
      };
      request.onerror = () => reject(request.error);
    });
  }

  // --- Material Metadata ---
  public async saveMaterialMeta(meta: OfflineMaterialMeta): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("offline_materials", "readwrite");
      const store = tx.objectStore("offline_materials");
      store.put(meta);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getMaterialMeta(
    documentId: string,
    studentId?: string
  ): Promise<OfflineMaterialMeta | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("offline_materials", "readonly");
      const store = tx.objectStore("offline_materials");
      const request = store.get(documentId);
      request.onsuccess = () => {
        const res: OfflineMaterialMeta | null = request.result || null;
        if (res && studentId && res.studentId && res.studentId !== studentId) {
          resolve(null);
          return;
        }
        resolve(res);
      };
      request.onerror = () => reject(request.error);
    });
  }

  public async getAllOfflineMaterials(studentId?: string): Promise<OfflineMaterialMeta[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("offline_materials", "readonly");
      const store = tx.objectStore("offline_materials");
      const request = store.getAll();
      request.onsuccess = () => {
        const all: OfflineMaterialMeta[] = request.result || [];
        if (typeof studentId === "string") {
          if (!studentId) {
            resolve([]);
            return;
          }
          resolve(all.filter((m) => m.studentId === studentId));
        } else {
          resolve(all);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  // --- Licenses ---
  public async saveLicense(license: OfflineLicense): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("offline_licenses", "readwrite");
      const store = tx.objectStore("offline_licenses");
      store.put(license);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getLicense(documentId: string): Promise<OfflineLicense | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("offline_licenses", "readonly");
      const store = tx.objectStore("offline_licenses");
      const request = store.get(documentId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  // --- Reading Progress ---
  public async saveReadingProgress(
    documentId: string,
    lastReadPage: number,
    totalPages: number
  ): Promise<void> {
    const db = await this.getDB();
    const now = new Date().toISOString();

    // Update both reading_progress and offline_materials
    return new Promise((resolve, reject) => {
      const tx = db.transaction(["reading_progress", "offline_materials"], "readwrite");
      const progStore = tx.objectStore("reading_progress");
      progStore.put({ documentId, lastReadPage, totalPages, updatedAt: now });

      const matStore = tx.objectStore("offline_materials");
      const getReq = matStore.get(documentId);
      getReq.onsuccess = () => {
        if (getReq.result) {
          getReq.result.lastReadPage = lastReadPage;
          matStore.put(getReq.result);
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getReadingProgress(documentId: string): Promise<ReadingProgressRecord | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("reading_progress", "readonly");
      const store = tx.objectStore("reading_progress");
      const request = store.get(documentId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  // --- Deletion (Does NOT delete purchase entitlement!) ---
  public async deleteOfflineMaterial(documentId: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(
        ["offline_materials", "encrypted_chunks", "offline_licenses", "download_sessions"],
        "readwrite"
      );

      tx.objectStore("offline_materials").delete(documentId);
      tx.objectStore("offline_licenses").delete(documentId);
      tx.objectStore("download_sessions").delete(documentId);

      // Delete all chunks for this document
      const chunkStore = tx.objectStore("encrypted_chunks");
      const index = chunkStore.index("by_document");
      const request = index.getAllKeys(IDBKeyRange.only(documentId));
      request.onsuccess = () => {
        const keys = request.result;
        for (const key of keys) {
          chunkStore.delete(key);
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async clearAllOfflineData(): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(
        [
          "offline_materials",
          "encrypted_chunks",
          "offline_licenses",
          "download_sessions",
          "reading_progress",
          "annotations",
        ],
        "readwrite"
      );
      tx.objectStore("offline_materials").clear();
      tx.objectStore("encrypted_chunks").clear();
      tx.objectStore("offline_licenses").clear();
      tx.objectStore("download_sessions").clear();
      tx.objectStore("reading_progress").clear();
      tx.objectStore("annotations").clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // --- Storage Accounting ---
  public async getStorageEstimate(): Promise<StorageEstimateResult> {
    let usedBytes = 0;
    let quotaBytes: number | undefined;
    let persistent = false;

    // 1. Calculate actual size from offline materials
    const materials = await this.getAllOfflineMaterials();
    for (const m of materials) {
      usedBytes += m.fileSizeBytes;
    }

    // 2. Query browser StorageManager API if supported
    if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        if (typeof est.quota === "number") quotaBytes = est.quota;
        if (typeof est.usage === "number" && est.usage > usedBytes) {
          usedBytes = est.usage;
        }
      } catch {
        // storage estimate unsupported
      }

      if (navigator.storage.persisted) {
        try {
          persistent = await navigator.storage.persisted();
        } catch {
          // ignore
        }
      }
    }

    const percentageUsed = quotaBytes && quotaBytes > 0 ? (usedBytes / quotaBytes) * 100 : 0;

    return {
      usedBytes,
      quotaBytes,
      percentageUsed: Number(percentageUsed.toFixed(2)),
      offlineDocumentsCount: materials.length,
      persistent,
    };
  }

  public async requestPersistentStorage(): Promise<boolean> {
    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      try {
        return await navigator.storage.persist();
      } catch {
        return false;
      }
    }
    return false;
  }

  // --- Offline Study Annotations, Notes & Bookmarks (IndexedDB + Sync Queue) ---

  private async migrateLegacyLocalStorageAnnotations(): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      const migratedFlag = localStorage.getItem("somaug_annotations_idb_migrated");
      if (migratedFlag === "1") return;
      const keysToMigrate: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("somaug_annotations_") && key !== "somaug_annotations_idb_migrated") {
          keysToMigrate.push(key);
        }
      }
      if (keysToMigrate.length > 0) {
        const db = await this.getDB();
        const tx = db.transaction("annotations", "readwrite");
        const store = tx.objectStore("annotations");
        for (const key of keysToMigrate) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              for (const item of parsed) {
                if (item && item.id) {
                  store.put({
                    ...item,
                    syncStatus: item.syncStatus || "pending_sync",
                    updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
                    version: item.version || 1,
                  });
                }
              }
            }
          }
          localStorage.removeItem(key);
        }
        await new Promise<void>((res) => {
          tx.oncomplete = () => res();
          tx.onerror = () => res();
        });
      }
      localStorage.setItem("somaug_annotations_idb_migrated", "1");
    } catch { }
  }

  public async getAnnotations(documentId: string, studentId?: string): Promise<StudyAnnotation[]> {
    if (typeof window === "undefined") return [];
    await this.migrateLegacyLocalStorageAnnotations();
    try {
      const db = await this.getDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("annotations", "readonly");
        const store = tx.objectStore("annotations");
        const index = store.index("by_document");
        const req = index.getAll(IDBKeyRange.only(documentId));
        req.onsuccess = () => {
          const list: StudyAnnotation[] = req.result || [];
          resolve(
            list
              .filter((a) => !a.deletedAt && (!studentId || !a.studentId || a.studentId === studentId))
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          );
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  public async saveAnnotation(annotation: StudyAnnotation): Promise<StudyAnnotation> {
    if (typeof window === "undefined") return annotation;
    await this.migrateLegacyLocalStorageAnnotations();
    const now = new Date().toISOString();
    const record: StudyAnnotation = {
      ...annotation,
      updatedAt: annotation.updatedAt || now,
      version: annotation.version || 1,
      syncStatus: annotation.syncStatus || (typeof navigator !== "undefined" && !navigator.onLine ? "pending_sync" : "saved_local"),
    };
    const db = await this.getDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("annotations", "readwrite");
      tx.objectStore("annotations").put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return record;
  }

  public async updateAnnotation(
    id: string,
    updates: Partial<Pick<StudyAnnotation, "content" | "title" | "color" | "syncStatus" | "syncError">>
  ): Promise<StudyAnnotation | null> {
    if (typeof window === "undefined") return null;
    const db = await this.getDB();
    const existing: StudyAnnotation | null = await new Promise((resolve, reject) => {
      const tx = db.transaction("annotations", "readonly");
      const req = tx.objectStore("annotations").get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (!existing) return null;
    const updated: StudyAnnotation = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
      version: (existing.version || 1) + 1,
      syncStatus: updates.syncStatus || "pending_sync",
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("annotations", "readwrite");
      tx.objectStore("annotations").put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return updated;
  }

  public async deleteAnnotation(id: string, _documentId: string): Promise<void> {
    if (typeof window === "undefined") return;
    await this.migrateLegacyLocalStorageAnnotations();
    const db = await this.getDB();
    const existing: StudyAnnotation | null = await new Promise((resolve) => {
      const tx = db.transaction("annotations", "readonly");
      const req = tx.objectStore("annotations").get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });

    if (existing && existing.studentId && existing.syncStatus === "synced") {
      // Soft-delete tombstone so deletion also syncs cleanly when online
      const tombstone: StudyAnnotation = {
        ...existing,
        deletedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        version: (existing.version || 1) + 1,
        syncStatus: "pending_sync",
      };
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("annotations", "readwrite");
        tx.objectStore("annotations").put(tombstone);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("annotations", "readwrite");
      tx.objectStore("annotations").delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getPendingSyncAnnotations(studentId: string): Promise<StudyAnnotation[]> {
    if (typeof window === "undefined") return [];
    await this.migrateLegacyLocalStorageAnnotations();
    try {
      const db = await this.getDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("annotations", "readonly");
        const req = tx.objectStore("annotations").getAll();
        req.onsuccess = () => {
          const all: StudyAnnotation[] = req.result || [];
          resolve(
            all.filter(
              (a) =>
                (!a.studentId || a.studentId === studentId) &&
                (a.syncStatus === "pending_sync" ||
                  a.syncStatus === "saved_local" ||
                  a.syncStatus === "sync_failed")
            )
          );
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  public async markAnnotationsSyncStatus(
    ids: string[],
    syncStatus: AnnotationSyncStatus,
    syncError?: string
  ): Promise<void> {
    if (typeof window === "undefined" || ids.length === 0) return;
    const db = await this.getDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("annotations", "readwrite");
      const store = tx.objectStore("annotations");
      for (const id of ids) {
        const req = store.get(id);
        req.onsuccess = () => {
          const item: StudyAnnotation | undefined = req.result;
          if (!item) return;
          if (item.deletedAt && syncStatus === "synced") {
            store.delete(id);
          } else {
            store.put({
              ...item,
              syncStatus,
              syncError: syncError || undefined,
            });
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getAllAnnotations(studentId?: string): Promise<StudyAnnotation[]> {
    if (typeof window === "undefined") return [];
    await this.migrateLegacyLocalStorageAnnotations();
    try {
      const db = await this.getDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("annotations", "readonly");
        const req = tx.objectStore("annotations").getAll();
        req.onsuccess = () => {
          const all: StudyAnnotation[] = req.result || [];
          resolve(
            all
              .filter((a) => !a.deletedAt && (!studentId || !a.studentId || a.studentId === studentId))
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          );
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }
}

export type AnnotationSyncStatus = "saved_local" | "pending_sync" | "synced" | "sync_failed";

export interface StudyAnnotation {
  id: string;
  studentId?: string;
  documentId: string;
  pageNumber: number;
  type: "bookmark" | "note" | "highlight" | "photo";
  content?: string;
  selectedText?: string;
  title?: string;
  imageUrl?: string;
  color?: string;
  syncStatus?: AnnotationSyncStatus;
  syncError?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string;
}

export const offlineStorage = new OfflineStorageManager();

