import { useState } from 'react';
import { cn } from '@/lib/cn';

const palettes = [
  { bg: '#123B3A', line: '#F7F8F4', route: '#F2B33D' },
  { bg: '#2E4A3A', line: '#F7F8F4', route: '#F2B33D' },
  { bg: '#3B3355', line: '#F7F8F4', route: '#F2B33D' },
  { bg: '#5A3B26', line: '#F7F8F4', route: '#F7F8F4' },
  { bg: '#1F4E6B', line: '#F7F8F4', route: '#F2B33D' },
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Capa da viagem: a foto escolhida ou, sem foto, uma arte gerada a partir do id
 * (curvas de nível e uma rota), sempre igual para a mesma viagem.
 */
export function TripCover({
  seed,
  imageUrl,
  className,
  variant = 'card',
}: {
  seed: string;
  imageUrl?: string | null;
  className?: string;
  /** banner é bem mais largo que alto: a arte é redesenhada nessa proporção para não ampliar a rota. */
  variant?: 'card' | 'banner';
}) {
  const [failed, setFailed] = useState(false);
  if (imageUrl && !failed) {
    return (
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn('h-full w-full object-cover', className)}
      />
    );
  }
  const h = hash(seed);
  const W = variant === 'banner' ? 1080 : 360;
  const k = W / 360;
  const palette = palettes[h % palettes.length]!;
  // No banner o título fica embaixo: a rota corre na metade de cima.
  const y1 = variant === 'banner' ? 18 + (h % 16) : 30 + (h % 40);
  const y2 = variant === 'banner' ? 36 + ((h >> 3) % 20) : 90 + ((h >> 3) % 50);
  const x1 = 90 + ((h >> 6) % 80);
  const x2 = 220 + ((h >> 9) % 70);
  const route = `M${30 * k} ${y2 + 30} C ${(x1 - 40) * k} ${y2}, ${x1 * k} ${y1 + 50}, ${(x1 + 30) * k} ${y1 + 40} S ${x2 * k} ${y1 - 10}, ${W - 30 * k} ${y1 + 5}`;
  return (
    <svg
      viewBox={`0 0 ${W} 180`}
      preserveAspectRatio="xMidYMid slice"
      className={cn('h-full w-full', className)}
      aria-hidden
    >
      <rect width={W} height="180" fill={palette.bg} />
      <g fill="none" stroke={palette.line} strokeOpacity="0.14" strokeWidth="1.2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={i}
            d={`M-10 ${20 + i * 30 + ((h >> i) % 12)} C ${90 * k} ${i * 30 - 10}, ${200 * k} ${60 + i * 28}, ${W + 10} ${10 + i * 30}`}
          />
        ))}
      </g>
      <path
        d={route}
        fill="none"
        stroke={palette.route}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="0.1 7"
      />
      <circle cx={30 * k} cy={y2 + 30} r="5" fill={palette.line} />
      <circle cx={W - 30 * k} cy={y1 + 5} r="6" fill={palette.route} />
    </svg>
  );
}
