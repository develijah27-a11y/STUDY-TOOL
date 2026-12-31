"use client";

import React, { useState, useEffect } from "react";
import { CheckCircle2, ChevronDown } from "lucide-react";

export function LandingRevealObserver() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const elements = document.querySelectorAll(".reveal-element");

    if (prefersReducedMotion) {
      elements.forEach((el) => el.classList.add("revealed"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("revealed");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -30px 0px" }
    );

    elements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  return null;
}

export function LandingCourseRequestForm() {
  const [courseCode, setCourseCode] = useState("");
  const [courseTitle, setCourseTitle] = useState("");
  const [institutionName, setInstitutionName] = useState("");
  const [studentContact, setStudentContact] = useState("");
  const [requestSent, setRequestSent] = useState(false);
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingRequest(true);
    setTimeout(() => {
      setSubmittingRequest(false);
      setRequestSent(true);
      setCourseCode("");
      setCourseTitle("");
      setInstitutionName("");
      setStudentContact("");
    }, 300);
  };

  if (requestSent) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-2xl bg-sky-100 dark:bg-sky-950/80 border border-sky-300 dark:border-sky-700 p-5 text-center space-y-1.5 max-w-sm mx-auto shadow-xs"
      >
        <CheckCircle2 className="h-7 w-7 text-sky-600 dark:text-sky-400 mx-auto" aria-hidden="true" />
        <p className="text-sm font-black text-sky-900 dark:text-sky-200">Course Request Logged</p>
        <p className="text-xs text-sky-800 dark:text-sky-300 leading-relaxed font-medium">
          Our academic coordinators have received your request and will follow up with faculty educators.
        </p>
        <button
          type="button"
          onClick={() => setRequestSent(false)}
          className="text-xs text-orange-600 dark:text-orange-400 underline font-bold pt-1 touch-target"
        >
          Submit another request
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleRequestSubmit} className="max-w-md mx-auto space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="req-course-unit" className="sr-only">
            Course unit
          </label>
          <input
            id="req-course-unit"
            type="text"
            required
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
            placeholder="Course unit (e.g. Mechanics)"
            className="h-11 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 px-3.5 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition font-medium w-full shadow-2xs"
          />
        </div>
        <div>
          <label htmlFor="req-programme-subject" className="sr-only">
            Programme or Subject
          </label>
          <input
            id="req-programme-subject"
            type="text"
            required
            value={courseTitle}
            onChange={(e) => setCourseTitle(e.target.value)}
            placeholder="Programme or Subject"
            className="h-11 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 px-3.5 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition font-medium w-full shadow-2xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="req-institution" className="sr-only">
            University or Institute
          </label>
          <input
            id="req-institution"
            type="text"
            required
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            placeholder="University / Institute"
            className="h-11 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 px-3.5 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition font-medium w-full shadow-2xs"
          />
        </div>
        <div>
          <label htmlFor="req-contact" className="sr-only">
            Phone or Email (Optional)
          </label>
          <input
            id="req-contact"
            type="text"
            value={studentContact}
            onChange={(e) => setStudentContact(e.target.value)}
            placeholder="Phone or Email (Optional)"
            className="h-11 rounded-xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 px-3.5 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition font-medium w-full shadow-2xs"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={submittingRequest}
        className="w-full h-11 whitespace-nowrap rounded-xl bg-orange-700 hover:bg-orange-800 active:scale-[0.98] text-white text-xs sm:text-sm font-bold transition shadow-orange-soft touch-target"
      >
        {submittingRequest ? "Submitting..." : "Submit Course Request"}
      </button>
    </form>
  );
}

export function LandingFaqAccordion({
  faqs,
}: {
  faqs: Array<{ q: string; a: string }>;
}) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  return (
    <div className="space-y-2 reveal-element">
      {faqs.map((item, index) => {
        const isOpen = openFaqIndex === index;
        return (
          <div
            key={index}
            className={`rounded-2xl border-2 transition-all duration-200 overflow-hidden ${
              isOpen
                ? "border-sky-500 dark:border-sky-400 bg-white dark:bg-slate-900 shadow-xs"
                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-300 dark:hover:border-sky-700"
            }`}
          >
            <button
              type="button"
              onClick={() => setOpenFaqIndex(isOpen ? null : index)}
              className="w-full flex items-center justify-between p-3.5 sm:p-4 text-left text-xs sm:text-sm font-bold text-slate-900 dark:text-white hover:bg-sky-50/50 dark:hover:bg-slate-800 transition min-h-[48px] touch-target"
            >
              <span className="pr-2">{item.q}</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 shrink-0 ${
                  isOpen ? "rotate-180 text-orange-500" : "text-slate-400"
                }`}
              />
            </button>
            {isOpen && (
              <div className="px-4 pb-3.5 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-2.5 leading-relaxed font-normal bg-sky-50/30 dark:bg-slate-800/40">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
