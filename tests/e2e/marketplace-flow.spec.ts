import { test, expect } from "@playwright/test";

test.use({ channel: "chrome" });

test.describe("SomaUG Academic Marketplace E2E Flow", () => {
  test("Sign Up -> Publish PDF -> Search Catalogue -> Deposit -> Purchase -> Reader", async ({
    page,
    request,
  }) => {
    const uniqueSuffix = Date.now();
    const studentEmail = `e2e.student.${uniqueSuffix}@mak.ac.ug`;
    const lecturerEmail = `e2e.lecturer.${uniqueSuffix}@mak.ac.ug`;

    // 1. Register a Student account via Sign Up page
    await page.goto("/sign-up");
    await expect(page.getByRole("heading", { name: /Create Student Account/i })).toBeVisible();

    const signUpRes = await request.post("/api/auth/sign-up", {
      data: {
        email: studentEmail,
        password: "Password123!",
        fullName: "E2E Student",
        role: "student",
        institutionId: "inst-mak",
      },
    });
    expect(signUpRes.ok()).toBeTruthy();
    const studentData = await signUpRes.json();
    const studentId = studentData.user.id;

    // 2. Register & Publish a real PDF as a Lecturer
    const lecSignUpRes = await request.post("/api/auth/sign-up", {
      data: {
        email: lecturerEmail,
        password: "Password123!",
        fullName: "E2E Lecturer",
        role: "lecturer",
        institutionId: "inst-mak",
      },
    });
    expect(lecSignUpRes.ok()).toBeTruthy();
    const lecData = await lecSignUpRes.json();
    const lecturerId = lecData.user.id;

    const docTitle = `E2E Distributed Systems Notes ${uniqueSuffix}`;
    const publishRes = await request.post("/api/documents", {
      multipart: {
        action: "publish_document",
        userId: lecturerId,
        lecturerName: "E2E Lecturer",
        title: docTitle,
        description: "End-to-end verified lecture notes covering distributed consensus.",
        institutionId: "inst-mak",
        courseUnitId: "Distributed Systems",
        courseName: "Distributed Systems",
        documentType: "lecture_notes",
        priceUGX: "5000",
        pageCount: "12",
        topics: "Consensus,Raft",
        ownershipConfirmed: "true",
        file: {
          name: "e2e-notes.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"),
        },
      },
    });
    expect(publishRes.ok()).toBeTruthy();
    const published = await publishRes.json();
    expect(published.success).toBe(true);
    const docId = published.document.id;

    // 3. Search Catalogue UI for the newly published document
    await page.goto("/catalogue");
    const searchInput = page.getByPlaceholder(/search/i).first();
    await searchInput.fill(docTitle);
    await expect(page.getByText(docTitle).first()).toBeVisible({ timeout: 15_000 });

    // 4. Sign back in as Student, Deposit UGX into Student Wallet & Purchase the document
    const reSignIn = await request.post("/api/auth/sign-in", {
      data: { email: studentEmail, password: "Password123!" },
    });
    expect(reSignIn.ok()).toBeTruthy();

    const depRef = `E2E-DEP-${uniqueSuffix}`;
    const initDep = await request.post("/api/wallet", {
      data: {
        action: "deposit_initiate",
        studentId,
        phoneNumber: "0772123456",
        amountUGX: 10000,
        reference: depRef,
      },
    });
    if (!initDep.ok()) {
      throw new Error(`deposit_initiate failed (${initDep.status()}): ${await initDep.text()}`);
    }
    expect(initDep.ok()).toBeTruthy();

    const confirmDep = await request.post("/api/wallet", {
      data: {
        action: "deposit_confirm_webhook",
        reference: depRef,
        provider: "MTN",
        status: "SUCCESSFUL",
        amountUGX: 10000,
      },
    });
    expect(confirmDep.ok()).toBeTruthy();

    const purchaseRes = await request.post("/api/wallet", {
      data: {
        action: "purchase_document",
        studentId,
        documentId: docId,
        idempotencyKey: `E2E-PUR-${uniqueSuffix}`,
        pin: "1234",
      },
    });
    expect(purchaseRes.ok()).toBeTruthy();
    const purchaseData = await purchaseRes.json();
    expect(purchaseData.success).toBe(true);

    // 5. Verify Protected Reader authorization for Page 1
    const readerRes = await request.get(
      `/api/reader?userId=${encodeURIComponent(studentId)}&documentId=${encodeURIComponent(docId)}&page=1`
    );
    expect(readerRes.ok()).toBeTruthy();
    const readerData = await readerRes.json();
    expect(readerData.authorized).toBe(true);
    expect(readerData.accessMode).toBe("entitled_full_access");
  });
});
