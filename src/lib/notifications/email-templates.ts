export function escapeHtml(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getAppBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://study-tool-lime.vercel.app").replace(/\/+$/, "");
}

export function formatEATDateTime(iso: string): string {
  try {
    return `${new Date(iso).toLocaleString("en-UG", {
      timeZone: "Africa/Kampala",
      dateStyle: "medium",
      timeStyle: "short",
    })} EAT`;
  } catch {
    return iso;
  }
}

interface LayoutOptions {
  badge: string;
  title: string;
  subtitle?: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
  tone?: "emerald" | "gold" | "red";
}

export function renderEducateEmailLayout(opts: LayoutOptions): string {
  const accentColor =
    opts.tone === "red" ? "#dc2626" : opts.tone === "gold" ? "#d97706" : "#eab308";
  const ctaBg = opts.tone === "red" ? "#dc2626" : "#065f46";

  const ctaSection =
    opts.ctaLabel && opts.ctaUrl
      ? `
      <div style="text-align:center; margin:24px 0 6px;">
        <a href="${escapeHtml(opts.ctaUrl)}"
           style="display:inline-block; background:${ctaBg}; color:#ffffff; text-decoration:none; font-weight:700; font-size:13px; padding:12px 24px; border-radius:10px; letter-spacing:0.01em;">
          ${escapeHtml(opts.ctaLabel)}
        </a>
      </div>`
      : "";

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.title)}</title>
</head>
<body style="margin:0; padding:0; background:#f1f5f9; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9; padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px; background:#ffffff; border-radius:18px; overflow:hidden; border:1px solid #e2e8f0; box-shadow:0 8px 24px rgba(2,44,34,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg, #064e3b 0%, #022c22 100%); padding:26px 30px; color:#ffffff;">
              <div style="font-size:11px; font-weight:800; letter-spacing:0.1em; color:${accentColor}; text-transform:uppercase;">
                Educate &bull; ${escapeHtml(opts.badge)}
              </div>
              <h1 style="margin:8px 0 0; font-size:21px; line-height:1.3; font-weight:800; color:#ffffff;">
                ${escapeHtml(opts.title)}
              </h1>
              ${
                opts.subtitle
                  ? `<p style="margin:6px 0 0; font-size:13px; line-height:1.5; color:#d1fae5;">${escapeHtml(opts.subtitle)}</p>`
                  : ""
              }
            </td>
          </tr>
          <tr>
            <td style="padding:26px 30px; color:#1e293b; font-size:14px; line-height:1.65;">
              ${opts.bodyHtml}
              ${ctaSection}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 30px; background:#f8fafc; border-top:1px solid #e2e8f0; color:#64748b; font-size:11px; line-height:1.55;">
              ${escapeHtml(
                opts.footerNote ||
                  "Educate Academic Platform • Learn, Access & Achieve across Ugandan Universities & TVET Institutes."
              )}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

export function buildDetailRowsHtml(rows: Array<{ label: string; value: string; highlight?: boolean }>): string {
  return `
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; font-size:13px; margin:16px 0;">
    ${rows
      .map(
        (r, i) => `
      <tr>
        <td style="padding:9px 0; color:#64748b; ${i < rows.length - 1 ? "border-bottom:1px solid #f1f5f9;" : ""} font-weight:${r.highlight ? "800" : "500"};">
          ${escapeHtml(r.label)}
        </td>
        <td style="padding:9px 0; text-align:right; color:${r.highlight ? "#065f46" : "#0f172a"}; ${i < rows.length - 1 ? "border-bottom:1px solid #f1f5f9;" : ""} font-weight:${r.highlight ? "800" : "600"}; font-size:${r.highlight ? "15px" : "13px"};">
          ${escapeHtml(r.value)}
        </td>
      </tr>`
      )
      .join("")}
  </table>`;
}

export function buildWelcomeEmailHtml(params: {
  fullName: string;
  role: "student" | "lecturer" | "admin" | "co_admin";
  institutionName?: string;
}): string {
  const baseUrl = getAppBaseUrl();
  const isLecturer = params.role === "lecturer";
  const dashboardUrl = isLecturer ? `${baseUrl}/lecturer/dashboard` : `${baseUrl}/student/dashboard`;

  const bodyHtml = isLecturer
    ? `
      <p style="margin:0 0 14px;">Hello <strong>${escapeHtml(params.fullName)}</strong>,</p>
      <p style="margin:0 0 14px;">
        Thank you for registering as an educator on <strong>Educate</strong>${params.institutionName ? ` (${escapeHtml(params.institutionName)})` : ""}. Your lecturer profile has been created and is queued for credential review.
      </p>
      <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px; padding:16px 18px; margin:16px 0;">
        <div style="font-size:12px; font-weight:800; color:#065f46; text-transform:uppercase; margin-bottom:8px;">What Happens Next</div>
        <ul style="margin:0; padding-left:18px; color:#1e293b; font-size:13px; line-height:1.7;">
          <li>Submit your institutional staff ID or appointment letter for verification.</li>
          <li>Once approved, upload course notes, past papers, and revision guides in PDF format.</li>
          <li>Earn directly in UGX via MTN MoMo or Airtel Money on every verified student purchase.</li>
        </ul>
      </div>`
    : `
      <p style="margin:0 0 14px;">Hello <strong>${escapeHtml(params.fullName)}</strong>,</p>
      <p style="margin:0 0 14px;">
        Welcome to <strong>Educate</strong>${params.institutionName ? ` (${escapeHtml(params.institutionName)})` : ""}! Your student account is ready.
      </p>
      <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px; padding:16px 18px; margin:16px 0;">
        <div style="font-size:12px; font-weight:800; color:#065f46; text-transform:uppercase; margin-bottom:8px;">Get Started in Minutes</div>
        <ul style="margin:0; padding-left:18px; color:#1e293b; font-size:13px; line-height:1.7;">
          <li><strong>Explore Course Units:</strong> Browse verified notes and past papers for your programme.</li>
          <li><strong>Preview Before Unlocking:</strong> Read sample pages free, then unlock with Mobile Money or Wallet.</li>
          <li><strong>Study Offline &amp; Revise:</strong> Download materials for offline reading, flashcards, quizzes, and timed mock exams.</li>
        </ul>
      </div>`;

  return renderEducateEmailLayout({
    badge: isLecturer ? "Lecturer Onboarding" : "Welcome to Educate",
    title: isLecturer ? "Welcome to Educate — Application Received" : "Welcome to Educate!",
    subtitle: isLecturer
      ? "Publish verified academic materials and earn securely in UGX."
      : "Your academic library, revision tools, and course units are ready.",
    bodyHtml,
    ctaLabel: isLecturer ? "Open Lecturer Dashboard" : "Open Student Dashboard",
    ctaUrl: dashboardUrl,
  });
}

export function buildPurchaseReceiptEmailHtml(params: {
  studentName: string;
  studentEmail?: string;
  documentId: string;
  documentTitle: string;
  institutionName?: string;
  courseName?: string;
  lecturerName?: string;
  receiptReference: string;
  orderNumber: string;
  amountUGX: number;
  purchasedAt: string;
}): string {
  const baseUrl = getAppBaseUrl();
  const readUrl = `${baseUrl}/student/read/${encodeURIComponent(params.documentId)}`;
  const contextLine = [params.institutionName, params.courseName, params.lecturerName]
    .filter(Boolean)
    .join(" • ");

  const bodyHtml = `
    <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px 18px; margin-bottom:16px;">
      <div style="font-size:11px; text-transform:uppercase; font-weight:700; color:#64748b; margin-bottom:4px;">
        Unlocked Study Material
      </div>
      <div style="font-size:16px; font-weight:800; color:#0f172a;">
        ${escapeHtml(params.documentTitle)}
      </div>
      ${contextLine ? `<div style="font-size:12px; color:#475569; margin-top:4px;">${escapeHtml(contextLine)}</div>` : ""}
    </div>
    ${buildDetailRowsHtml([
      { label: "Receipt Reference", value: params.receiptReference },
      { label: "Order Number", value: params.orderNumber },
      { label: "Payment Method", value: "Educate Wallet (UGX)" },
      { label: "Date & Time", value: formatEATDateTime(params.purchasedAt) },
      {
        label: "Total Amount Paid",
        value: params.amountUGX === 0 ? "UGX 0 (Free)" : `UGX ${params.amountUGX.toLocaleString()}`,
        highlight: true,
      },
    ])}`;

  return renderEducateEmailLayout({
    badge: "Official Purchase Receipt",
    title: "Payment Confirmed",
    subtitle: `Thank you, ${params.studentName}. Your material is unlocked for online and offline study.`,
    bodyHtml,
    ctaLabel: "Open Material in Reader",
    ctaUrl: readUrl,
    footerNote: `Licensed for personal academic use by ${params.studentName}${params.studentEmail ? ` (${params.studentEmail})` : ""}. Need help? Visit Support Tickets in your dashboard.`,
  });
}

export function buildWalletReceiptEmailHtml(params: {
  recipientName: string;
  type: "deposit" | "withdrawal" | "payout";
  providerLabel: string;
  reference: string;
  amountUGX: number;
  newBalanceUGX?: number;
  timestamp: string;
  actionUrl: string;
}): string {
  const titleMap = {
    deposit: "Wallet Top-Up Confirmed",
    withdrawal: "Wallet Withdrawal Initiated",
    payout: "Lecturer Payout Requested",
  };
  const subtitleMap = {
    deposit: `UGX ${params.amountUGX.toLocaleString()} has been credited to your Educate wallet.`,
    withdrawal: `Your withdrawal of UGX ${params.amountUGX.toLocaleString()} is being processed.`,
    payout: `Your payout request of UGX ${params.amountUGX.toLocaleString()} is queued for settlement.`,
  };

  const rows: Array<{ label: string; value: string; highlight?: boolean }> = [
    { label: "Reference", value: params.reference },
    { label: "Channel", value: params.providerLabel },
    { label: "Date & Time", value: formatEATDateTime(params.timestamp) },
    { label: "Amount", value: `UGX ${params.amountUGX.toLocaleString()}`, highlight: true },
  ];
  if (typeof params.newBalanceUGX === "number") {
    rows.push({
      label: "Updated Wallet Balance",
      value: `UGX ${params.newBalanceUGX.toLocaleString()}`,
    });
  }

  const bodyHtml = `
    <p style="margin:0 0 12px;">Hello <strong>${escapeHtml(params.recipientName)}</strong>,</p>
    <p style="margin:0 0 12px;">Here are the official transaction details for your Educate wallet:</p>
    ${buildDetailRowsHtml(rows)}`;

  return renderEducateEmailLayout({
    badge: "Wallet Transaction Receipt",
    title: titleMap[params.type],
    subtitle: subtitleMap[params.type],
    bodyHtml,
    ctaLabel: "View Wallet History",
    ctaUrl: params.actionUrl,
  });
}

export function buildLecturerSaleEmailHtml(params: {
  lecturerName: string;
  documentTitle: string;
  orderNumber: string;
  grossAmountUGX: number;
  lecturerEarningsUGX: number;
  newBalanceUGX?: number;
  purchasedAt: string;
}): string {
  const baseUrl = getAppBaseUrl();
  const rows: Array<{ label: string; value: string; highlight?: boolean }> = [
    { label: "Material Purchased", value: params.documentTitle },
    { label: "Order Number", value: params.orderNumber },
    { label: "Gross Price", value: `UGX ${params.grossAmountUGX.toLocaleString()}` },
    { label: "Date & Time", value: formatEATDateTime(params.purchasedAt) },
    { label: "Net Credited to You", value: `UGX ${params.lecturerEarningsUGX.toLocaleString()}`, highlight: true },
  ];
  if (typeof params.newBalanceUGX === "number") {
    rows.push({
      label: "Updated Wallet Balance",
      value: `UGX ${params.newBalanceUGX.toLocaleString()}`,
    });
  }

  return renderEducateEmailLayout({
    badge: "New Publication Sale",
    title: "You Made a Sale!",
    subtitle: `UGX ${params.lecturerEarningsUGX.toLocaleString()} has been credited to your Educate lecturer wallet.`,
    bodyHtml: `<p style="margin:0 0 12px;">Hello <strong>${escapeHtml(params.lecturerName)}</strong>,</p>${buildDetailRowsHtml(rows)}`,
    ctaLabel: "Open Lecturer Dashboard",
    ctaUrl: `${baseUrl}/lecturer/dashboard`,
  });
}

export function buildVerificationStatusEmailHtml(params: {
  fullName: string;
  role: "student" | "lecturer";
  status: "submitted" | "verified" | "rejected" | "under_review";
  detailMessage: string;
  rejectionReason?: string;
}): string {
  const baseUrl = getAppBaseUrl();
  const ctaUrl =
    params.role === "lecturer" ? `${baseUrl}/lecturer/dashboard` : `${baseUrl}/student/dashboard`;
  const titleMap = {
    submitted: "Verification Documents Received",
    under_review: "Verification Under Review",
    verified: params.role === "lecturer" ? "Lecturer Account Verified!" : "Student Account Verified!",
    rejected: "Verification Update Required",
  };

  const reasonBox = params.rejectionReason
    ? `<div style="background:#fef2f2; border:1px solid #fecaca; border-radius:10px; padding:12px 14px; margin:14px 0; color:#991b1b; font-size:13px;">
         <strong>Reviewer Note:</strong> ${escapeHtml(params.rejectionReason)}
       </div>`
    : "";

  return renderEducateEmailLayout({
    badge: "Account Verification",
    title: titleMap[params.status],
    tone: params.status === "rejected" ? "red" : params.status === "verified" ? "emerald" : "gold",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hello <strong>${escapeHtml(params.fullName)}</strong>,</p>
      <p style="margin:0 0 12px;">${escapeHtml(params.detailMessage)}</p>
      ${reasonBox}`,
    ctaLabel: params.role === "lecturer" ? "Go to Lecturer Dashboard" : "Go to Student Dashboard",
    ctaUrl,
  });
}

export function buildSupportTicketEmailHtml(params: {
  ticketNumber: string;
  category: string;
  subject: string;
  rolePath?: "student" | "lecturer";
}): string {
  const baseUrl = getAppBaseUrl();
  const supportUrl =
    params.rolePath === "lecturer" ? `${baseUrl}/lecturer/support` : `${baseUrl}/student/support`;

  const bodyHtml = `
    <p style="margin:0 0 12px;">We have received your support ticket and logged it with our support team.</p>
    ${buildDetailRowsHtml([
      { label: "Ticket Number", value: params.ticketNumber, highlight: true },
      { label: "Category", value: params.category.replace(/_/g, " ") },
      { label: "Subject", value: params.subject },
    ])}`;

  return renderEducateEmailLayout({
    badge: "Support Ticket",
    title: `Ticket Received (${params.ticketNumber})`,
    subtitle: "Our support team will review and respond via your dashboard.",
    bodyHtml,
    ctaLabel: "View Support Tickets",
    ctaUrl: supportUrl,
  });
}
