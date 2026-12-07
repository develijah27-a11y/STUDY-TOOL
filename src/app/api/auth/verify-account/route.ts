import { NextRequest, NextResponse } from "next/server";
import {
  findUserById,
  updateUserProfile,
  updateUserVerification,
  verifySessionToken,
} from "@/lib/auth/user-store";
import { dbStore } from "@/lib/db/in-memory-store";
import { getStorageAdapter } from "@/lib/storage/storage-adapter";
import { sendTransactionalNotification } from "@/lib/notifications/notification-service";

export async function POST(req: NextRequest) {
  try {
    let userId: string | null = null;
    const sessionCookie = req.cookies.get("somaug_session")?.value;
    if (sessionCookie) {
      const sessionUser = verifySessionToken(sessionCookie);
      if (sessionUser) userId = sessionUser.id;
    }

    const contentType = req.headers.get("content-type") || "";
    const fields: Record<string, any> = {};
    const uploadedFiles: Record<string, { buffer: Buffer; name: string }> = {};

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      for (const [key, value] of formData.entries()) {
        if (value instanceof File && value.size > 0) {
          uploadedFiles[key] = {
            buffer: Buffer.from(await value.arrayBuffer()),
            name: value.name,
          };
        } else {
          fields[key] = typeof value === "string" ? value : String(value);
        }
      }
    } else {
      Object.assign(fields, await req.json());
    }

    if (!userId && fields.userId) {
      userId = String(fields.userId);
    }

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const user = findUserById(userId);
    if (!user) {
      return NextResponse.json({ error: "User account not found." }, { status: 404 });
    }

    const role = fields.role === "lecturer" || user.role === "lecturer" ? "lecturer" : "student";

    const uploadEvidence = async (fileKey: string): Promise<string | undefined> => {
      const f = uploadedFiles[fileKey];
      if (!f) return undefined;
      try {
        const res = await getStorageAdapter().uploadDocument(f.buffer, f.name);
        return res.storageKey;
      } catch {
        return `uploaded:${f.name}`;
      }
    };

    if (role === "student") {
      const institutionId = String(fields.institutionId || user.institutionId || "").trim();
      const faculty = String(fields.faculty || user.faculty || "").trim();
      const department = String(fields.department || user.department || "").trim();
      const programmeId = String(fields.programmeId || user.programmeId || "").trim();
      const academicYear = Number(fields.academicYear || user.academicYear || 0);
      const registrationNumber = String(
        fields.registrationNumber || user.registrationNumber || ""
      ).trim();

      if (!institutionId || !faculty || !department || !programmeId || !academicYear || !registrationNumber) {
        return NextResponse.json(
          {
            error:
              "Institution, Faculty/School, Department, Course/Programme, Year of study, and Registration/Student number are all required.",
          },
          { status: 400 }
        );
      }

      const studentIdCardUrl =
        (await uploadEvidence("studentIdFile")) ||
        fields.studentIdCardUrl ||
        user.studentIdCardUrl;
      const admissionLetterUrl =
        (await uploadEvidence("admissionLetterFile")) ||
        fields.admissionLetterUrl ||
        user.admissionLetterUrl;

      if (!studentIdCardUrl && !admissionLetterUrl) {
        return NextResponse.json(
          {
            error:
              "Please upload your Student ID card (or an Admission letter as alternative evidence).",
          },
          { status: 400 }
        );
      }

      const updated = updateUserProfile(userId, {
        institutionId,
        faculty,
        department,
        programmeId,
        academicYear,
        registrationNumber,
        studentIdCardUrl,
        admissionLetterUrl,
      });
      updateUserVerification(userId, "pending_verification");

      await sendTransactionalNotification({
        userId,
        email: user.email,
        category: "verification",
        title: "Student Verification Submitted",
        message: `Thank you, ${user.fullName}. Your student verification details (Reg No: ${registrationNumber}) have been received and are under review.`,
      });

      return NextResponse.json({
        success: true,
        verificationStatus: "pending_verification",
        user: updated,
        message: "Student verification submitted for review.",
      });
    }

    // Lecturer Verification
    const institutionId = String(fields.institutionId || user.institutionId || "").trim();
    const faculty = String(fields.faculty || user.faculty || "").trim();
    const department = String(fields.department || user.department || "").trim();
    const teachingRole = String(fields.teachingRole || user.teachingRole || "").trim();
    const coursesTaughtRaw = fields.coursesTaught ?? user.coursesTaught ?? [];
    const coursesTaught = Array.isArray(coursesTaughtRaw)
      ? coursesTaughtRaw
      : String(coursesTaughtRaw)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
    const staffId = String(fields.staffId || user.staffId || "").trim();
    const institutionalEmail = String(
      fields.institutionalEmail || user.institutionalEmail || ""
    ).trim();

    if (!institutionId || !faculty || !department || !teachingRole || coursesTaught.length === 0) {
      return NextResponse.json(
        {
          error:
            "Institution, Faculty/School, Department, Academic position, and Subjects/Disciplines taught are required.",
        },
        { status: 400 }
      );
    }

    const staffIdCardUrl =
      (await uploadEvidence("staffIdFile")) ||
      fields.staffIdCardUrl ||
      user.staffIdCardUrl;
    const appointmentLetterUrl =
      (await uploadEvidence("appointmentLetterFile")) ||
      fields.appointmentLetterUrl ||
      user.appointmentLetterUrl;

    if (!staffIdCardUrl && !appointmentLetterUrl) {
      return NextResponse.json(
        {
          error:
            "Please upload your Staff ID card (or an Official appointment letter / employment confirmation as alternative evidence).",
        },
        { status: 400 }
      );
    }

    const updated = updateUserProfile(userId, {
      institutionId,
      faculty,
      department,
      teachingRole,
      coursesTaught,
      staffId: staffId || undefined,
      institutionalEmail: institutionalEmail || undefined,
      staffIdCardUrl,
      appointmentLetterUrl,
    });
    updateUserVerification(userId, "pending_verification");

    const lec = dbStore.lecturerProfiles.find((l) => l.userId === userId);
    if (lec) {
      lec.institutionId = institutionId;
      lec.department = department;
      lec.teachingRole = teachingRole;
      lec.institutionalEmail = institutionalEmail || lec.institutionalEmail;
      lec.verificationEvidenceUrl = staffIdCardUrl || appointmentLetterUrl;
      lec.verificationStatus = "under_review";
      lec.updatedAt = new Date().toISOString();
    }

    await sendTransactionalNotification({
      userId,
      email: institutionalEmail || user.email,
      category: "verification",
      title: "Lecturer Verification Submitted",
      message: `Thank you, ${user.fullName}. Your academic credentials (${teachingRole}, ${department}) have been submitted for admin verification.`,
    });

    return NextResponse.json({
      success: true,
      verificationStatus: "pending_verification",
      user: updated,
      message: "Lecturer verification submitted for review.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Verification submission failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
