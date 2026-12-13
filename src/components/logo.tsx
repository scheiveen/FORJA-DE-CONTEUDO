import { useId } from "react";

// Marca da FORJA: F geométrico com uma faísca de forja, sobre o gradiente azul.
// Mesmo desenho dos ícones do app (src/app/icon.svg e public/icons/*).

export function LogoMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  const id = useId(); // id único: o gradiente de um logo escondido (display:none) não pinta os outros
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3D78FF" />
          <stop offset="1" stopColor="#2257E8" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="128" fill={`url(#${id})`} />
      <LogoGlyph />
    </svg>
  );
}

export function LogoGlyph() {
  return (
    <g fill="#fff">
      <rect x="148" y="128" width="64" height="256" rx="12" />
      <rect x="148" y="128" width="176" height="60" rx="12" />
      <rect x="148" y="226" width="136" height="56" rx="12" />
      <path d="M372 84l9 19 19 9-19 9-9 19-9-19-19-9 19-9z" />
    </g>
  );
}
