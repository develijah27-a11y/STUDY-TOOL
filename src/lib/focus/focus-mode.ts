export type CallAllowanceRule = "none" | "starred" | "contacts" | "everyone";

export type AndroidDndPermissionStatus =
  | "unavailable_on_web"
  | "granted"
  | "denied";

export type FocusSessionStatus =
  | "idle"
  | "running"
  | "paused"
  | "completed"
  | "cancelled";

export interface FocusSessionRecord {
  sessionId: string;
  studentId: string;
  durationMinutes: number;
  startedAtMs: number;
  endsAtMs: number;
  pausedRemainingMs: number | null;
  status: FocusSessionStatus;
  callRule: CallAllowanceRule;
  allowRepeatCallers: boolean;
  systemDndActive: boolean;
}

export interface AndroidFocusBridgeInterface {
  isNotificationPolicyAccessGranted(): boolean;
  openNotificationPolicySettings(): void;
  activateFocusDnd(callRule: CallAllowanceRule, allowRepeatCallers: boolean): boolean;
  restorePreviousDnd(): boolean;
  isSystemDndActive(): boolean;
}

declare global {
  interface Window {
    SomaUGAndroidFocus?: AndroidFocusBridgeInterface;
  }
}

export function isNativeAndroidBridgeAvailable(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.SomaUGAndroidFocus &&
      typeof window.SomaUGAndroidFocus.isNotificationPolicyAccessGranted === "function" &&
      typeof window.SomaUGAndroidFocus.activateFocusDnd === "function" &&
      typeof window.SomaUGAndroidFocus.restorePreviousDnd === "function"
  );
}

export function getAndroidDndPermissionStatus(): AndroidDndPermissionStatus {
  if (!isNativeAndroidBridgeAvailable() || !window.SomaUGAndroidFocus) {
    return "unavailable_on_web";
  }
  try {
    return window.SomaUGAndroidFocus.isNotificationPolicyAccessGranted()
      ? "granted"
      : "denied";
  } catch {
    return "denied";
  }
}

export function openAndroidDndSettings(): boolean {
  if (!isNativeAndroidBridgeAvailable() || !window.SomaUGAndroidFocus) {
    return false;
  }
  try {
    window.SomaUGAndroidFocus.openNotificationPolicySettings();
    return true;
  } catch {
    return false;
  }
}

export function tryActivateAndroidDnd(
  callRule: CallAllowanceRule,
  allowRepeatCallers: boolean
): boolean {
  if (getAndroidDndPermissionStatus() !== "granted" || !window.SomaUGAndroidFocus) {
    return false;
  }
  try {
    return Boolean(window.SomaUGAndroidFocus.activateFocusDnd(callRule, allowRepeatCallers));
  } catch {
    return false;
  }
}

export function tryRestoreAndroidDnd(): boolean {
  if (!isNativeAndroidBridgeAvailable() || !window.SomaUGAndroidFocus) {
    return false;
  }
  try {
    return Boolean(window.SomaUGAndroidFocus.restorePreviousDnd());
  } catch {
    return false;
  }
}

export function validateFocusDuration(minutes: number): { valid: boolean; error?: string } {
  if (!Number.isFinite(minutes) || !Number.isInteger(minutes)) {
    return { valid: false, error: "Duration must be a whole number of minutes." };
  }
  if (minutes < 1 || minutes > 480) {
    return { valid: false, error: "Duration must be between 1 minute and 8 hours (480 minutes)." };
  }
  return { valid: true };
}

export function getFocusStorageKey(studentId: string): string {
  return `somaug_focus_session_${studentId}`;
}

export function loadLocalFocusSession(studentId: string): FocusSessionRecord | null {
  if (typeof window === "undefined" || !studentId) return null;
  try {
    const raw = localStorage.getItem(getFocusStorageKey(studentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FocusSessionRecord;
    if (!parsed || parsed.studentId !== studentId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalFocusSession(session: FocusSessionRecord | null, studentId: string): void {
  if (typeof window === "undefined" || !studentId) return;
  try {
    const key = getFocusStorageKey(studentId);
    if (!session) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(session));
    }
  } catch { }
}

export function computeRemainingMs(session: FocusSessionRecord, nowMs = Date.now()): number {
  if (session.status === "paused" && session.pausedRemainingMs !== null) {
    return Math.max(0, session.pausedRemainingMs);
  }
  if (session.status === "running") {
    return Math.max(0, session.endsAtMs - nowMs);
  }
  return 0;
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}
