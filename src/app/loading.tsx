import React from "react";

export default function RootLoading() {
  return (
    <div className="min-h-[80svh] flex flex-col items-center justify-center gap-3 px-4">
      <div className="relative flex items-center justify-center">
        <span className="absolute h-20 w-20 rounded-2xl bg-sky-500/15 animate-ping motion-reduce:animate-none" />
        <img
          src="/images/somaug-logo.png"
          alt="SomaUG Academic"
          width={64}
          height={64}
          className="relative h-16 w-16 rounded-2xl object-cover shadow-md border border-sky-200 dark:border-sky-800"
        />
      </div>
      <span className="text-sm font-black tracking-tight text-sky-700 dark:text-sky-400">
        SomaUG
      </span>
    </div>
  );
}
