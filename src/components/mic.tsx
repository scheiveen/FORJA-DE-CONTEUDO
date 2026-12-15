"use client";

import { useRef, useState, useSyncExternalStore } from "react";

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
  onend: () => void;
  onerror: () => void;
  start: () => void;
  stop: () => void;
};
type RecCtor = new () => Rec;
const ctor = () => {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const noop = () => () => {};

/** Ditado em pt-BR (Web Speech API). Some sozinho no navegador que não tem. */
export function MicButton({ onText, className = "" }: { onText: (t: string) => void; className?: string }) {
  const supported = useSyncExternalStore(noop, () => !!ctor(), () => false);
  const [on, setOn] = useState(false);
  const rec = useRef<Rec | null>(null);
  if (!supported) return null;

  const toggle = () => {
    if (on) return rec.current?.stop();
    const Ctor = ctor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "pt-BR";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      let t = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript;
      if (t.trim()) onText(t.trim());
    };
    r.onend = r.onerror = () => setOn(false);
    rec.current = r;
    r.start();
    setOn(true);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? "Parar ditado" : "Ditar pelo microfone"}
      className={`flex size-12 shrink-0 items-center justify-center rounded-full border ${on ? "animate-pulse border-[#F04848] bg-[#F04848]/25 text-white" : "border-stone-700 bg-stone-900 text-stone-200"} ${className}`}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" />
      </svg>
    </button>
  );
}

/** Junta o ditado ao que já foi escrito. */
export const appendText = (prev: string, t: string) => (prev.trim() ? `${prev.trimEnd()} ${t}` : t);
