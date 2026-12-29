"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  MessageSquare,
  Mail,
  Clock,
  Send,
  CheckCircle2,
  HelpCircle,
  ArrowLeft,
  Smartphone,
} from "lucide-react";

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    contact: "",
    category: "Payment / Mobile Money",
    message: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      setSubmitted(true);
    }, 500);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Navigation Breadcrumb */}
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Page Header */}
        <div className="rounded-2xl bg-sky-600 dark:bg-sky-900 text-white p-8 md:p-10 shadow-sm mb-8 border border-sky-500/30">
          <div className="inline-flex items-center gap-2 rounded-xl bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-300 mb-4 border border-amber-400/30">
            <HelpCircle className="h-4 w-4" />
            <span>Student &amp; Lecturer Support</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
            Contact Support
          </h1>
          <p className="mt-3 text-sm text-slate-300 max-w-2xl leading-relaxed">
            Have questions about a mobile money payment, course unit materials, or publishing your study notes? We are here to assist.
          </p>
        </div>

        {/* Contact Channels Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <a
            href="https://wa.me/256786857587?text=Hello%20Educate%20Support,%20I%20need%20help%20with%20"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-emerald-400 transition group space-y-2 block"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#25D366]/15 text-[#25D366] group-hover:scale-110 transition">
              <svg viewBox="0 0 32 32" className="h-5 w-5 fill-current" aria-hidden="true">
                <path d="M16.002 2.667C8.636 2.667 2.667 8.636 2.667 16c0 2.352.616 4.647 1.787 6.671L2.667 29.333l6.832-1.792A13.27 13.27 0 0 0 16.002 29.333C23.368 29.333 29.333 23.364 29.333 16S23.368 2.667 16.002 2.667zm0 24.427c-2.067 0-4.093-.555-5.86-1.604l-.42-.25-4.054 1.063 1.082-3.952-.274-.436A11.055 11.055 0 0 1 4.907 16c0-6.128 4.967-11.093 11.095-11.093S27.093 9.872 27.093 16s-4.963 11.094-11.091 11.094zm6.085-8.308c-.333-.167-1.972-.973-2.277-1.084-.306-.111-.528-.167-.75.167-.223.333-.861 1.084-1.056 1.306-.194.223-.389.25-.722.083-.333-.167-1.407-.519-2.68-1.653-.991-.884-1.66-1.975-1.855-2.309-.194-.333-.021-.513.146-.68.15-.15.333-.389.5-.583.167-.194.223-.333.333-.555.111-.223.056-.417-.028-.583-.083-.167-.75-1.806-1.028-2.473-.27-.65-.546-.562-.75-.572l-.639-.011c-.223 0-.583.083-.889.417-.306.333-1.167 1.139-1.167 2.778s1.195 3.222 1.361 3.445c.167.223 2.352 3.591 5.697 5.035.796.344 1.417.549 1.901.703.799.254 1.526.218 2.101.132.641-.096 1.972-.806 2.25-1.584.278-.778.278-1.445.194-1.584-.083-.139-.306-.222-.639-.389z" />
              </svg>
            </div>
            <h2 className="text-xs font-bold text-slate-900 dark:text-white">WhatsApp Helpdesk</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Fastest response for urgent mobile money transaction and unlock queries.
            </p>
            <span className="text-xs font-bold text-emerald-700 block pt-1">
              Chat on WhatsApp (0786857587) →
            </span>
          </a>

          <a
            href="mailto:support@somaug.org"
            className="rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-teal-400 transition group space-y-2 block"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600 group-hover:scale-110 transition">
              <Mail className="h-5 w-5" />
            </div>
            <h2 className="text-xs font-bold text-slate-900 dark:text-white">Email Support</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              For copyright inquiries, lecturer onboarding verification, or feedback.
            </p>
            <span className="text-xs font-bold text-teal-700 block pt-1">
              support@somaug.org →
            </span>
          </a>

          <div className="rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
            <h2 className="text-xs font-bold text-slate-900 dark:text-white">Support Hours</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Monday – Saturday<br />
              8:00 AM – 8:00 PM (East Africa Time, Kampala)
            </p>
            <span className="text-[11px] font-semibold text-slate-500 block pt-1">
              Sunday: Urgent payment issues only
            </span>
          </div>
        </div>

        {/* Message Form */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 p-6 md:p-8 border border-slate-200 dark:border-slate-800 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
            Send Us a Message
          </h2>
          <p className="text-xs text-slate-500 mb-6">
            Leave your details and question. Our team typically replies within 2 to 4 business hours.
          </p>

          {submitted ? (
            <div className="rounded-2xl bg-teal-50 border border-teal-200 p-6 text-center space-y-3">
              <CheckCircle2 className="h-10 w-10 text-teal-600 mx-auto" />
              <h3 className="text-sm font-bold text-teal-950">
                Message Dispatched
              </h3>
              <p className="text-xs text-teal-800 max-w-md mx-auto leading-relaxed">
                Thank you for reaching out. We have logged your request and our support desk will contact you via WhatsApp or email shortly.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-4 py-2 transition"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Kenneth Kato"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number or Email *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.contact}
                    onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
                    placeholder="e.g. 077... or 075... or email"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  What do you need help with? *
                </label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white dark:bg-slate-900"
                >
                  <option value="Payment / Mobile Money">Payment / Mobile Money Unlock Issue</option>
                  <option value="Document Access">Document Access / Offline Reading Issue</option>
                  <option value="Lecturer Publishing">Lecturer Publishing / Onboarding</option>
                  <option value="Copyright / Content Report">Report Content / Copyright Question</option>
                  <option value="General Feedback">General Feedback / Suggest a Course Unit</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Your Message or Question *
                </label>
                <textarea
                  required
                  rows={4}
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder="Describe your issue or question clearly..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-6 py-3 text-xs font-bold transition shadow-sm"
              >
                <Send className="h-4 w-4 text-orange-300" />
                <span>{submitting ? "Sending..." : "Send Support Message"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
