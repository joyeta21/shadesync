import React, { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';

export default function HomePage({ onOpenDashboard }) {
  const [cursor, setCursor] = useState({ x: -300, y: -300 });

  const handleMouseMove = (e) => {
    setCursor({ x: e.clientX, y: e.clientY });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className="relative min-h-screen bg-[#0B1416] text-[#E8F1EE] flex items-center justify-center overflow-hidden px-6"
    >
      {/* Shade circle that follows the cursor */}
      <div
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(240px circle at ${cursor.x}px ${cursor.y}px, rgba(61, 187, 122, 0.16), rgba(11, 20, 22, 0.85) 70%)`,
        }}
      />

      <div className="relative z-10 max-w-2xl w-full bg-[#111F22]/90 border border-[#1F3437] rounded-2xl p-10 text-center space-y-6 shadow-2xl">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0B1416] border border-[#1F3437] text-[#3DBB7A] text-xs font-semibold">
          <ShieldCheck className="w-4 h-4" />
          Urban Heat Intelligence & Cooling Management
        </div>

        <h1 className="text-5xl font-bold tracking-tight text-[#E8F1EE]">
          ShadeSync
        </h1>

        <p className="text-base text-[#E8F1EE]/75 leading-relaxed">
          Real-time microclimate monitoring, 360° geospatial heat-risk intelligence,
          and autonomous virtual cooling for safer, cooler urban plazas.
        </p>

        <div className="pt-2">
          <button
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#3DBB7A] hover:bg-[#34a369] text-[#0B1416] font-bold text-sm transition cursor-pointer"
          >
            Open Dashboard
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
