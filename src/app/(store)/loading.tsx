import React from "react";

export default function StoreLoading() {
  return (
    <div className="w-full flex-1 max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-8 animate-pulse">
      <div className="h-10 w-64 bg-slate-200 rounded-xl" />
      <div className="h-56 sm:h-72 w-full bg-slate-200 rounded-3xl" />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl border border-slate-200/80 p-3 space-y-3"
          >
            <div className="aspect-square bg-slate-200 rounded-xl" />
            <div className="h-4 w-3/4 bg-slate-200 rounded" />
            <div className="h-4 w-1/2 bg-slate-200 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}
