import React, { useEffect, useState } from 'react';

export const SplashScreen: React.FC = () => {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fadeDelay = prefersReduced ? 150 : 650;
    const hideDelay = prefersReduced ? 200 : 950;

    const t1 = window.setTimeout(() => setFading(true), fadeDelay);
    const t2 = window.setTimeout(() => setVisible(false), hideDelay);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-white to-blue-50 transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-4 px-6 text-center">
        <img
          src="/pedalpoint-logo.svg"
          alt="PedalPoint"
          className="h-36 w-auto drop-shadow-sm"
        />
        <div className="w-48 h-1.5 bg-slate-200 rounded-full overflow-hidden mt-2">
          <div className="h-full bg-gradient-to-r from-blue-700 via-sky-500 to-emerald-500 rounded-full animate-[pulse_1s_ease-in-out_infinite] w-full" />
        </div>
        <p className="text-xs font-medium text-slate-500 tracking-wide">
          Carregando sistema de controle e acesso...
        </p>
      </div>
    </div>
  );
};
