import { cn } from '@/lib/cn';

interface RouteMapProps {
  className?: string;
  /** Tons para fundo escuro (painel de login) ou claro (estado vazio). */
  tone?: 'dark' | 'light';
  animate?: boolean;
}

const contours = [
  'M-320 120 C 80 60, 160 150, 260 90 S 420 40, 820 110',
  'M-320 170 C 90 110, 170 200, 270 140 S 430 90, 820 160',
  'M-320 220 C 100 160, 180 250, 280 190 S 440 140, 820 210',
  'M-320 300 C 70 260, 190 340, 300 280 S 450 240, 820 300',
  'M-320 350 C 80 310, 200 390, 310 330 S 460 290, 820 350',
  'M-320 400 C 90 360, 210 440, 320 380 S 470 340, 820 400',
];

const stops = [
  { x: 70, y: 390, r: 7 },
  { x: 190, y: 262, r: 5 },
  { x: 318, y: 238, r: 5 },
  { x: 430, y: 96, r: 8 },
];

/**
 * Curvas de nível com uma rota tracejada ligando as paradas.
 * A rota é desenhada uma única vez ao carregar (respeita prefers-reduced-motion).
 */
export function RouteMap({ className, tone = 'dark', animate = true }: RouteMapProps) {
  const dark = tone === 'dark';
  return (
    <svg
      viewBox="0 0 500 480"
      className={cn('h-auto w-full', dark && 'overflow-visible', className)}
      aria-hidden
    >
      <g
        fill="none"
        stroke={dark ? '#F7F8F4' : '#123B3A'}
        strokeOpacity={dark ? 0.13 : 0.12}
        strokeWidth="1.2"
      >
        {contours.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path
        d="M70 390 C 120 330, 150 290, 190 262 S 270 260, 318 238 S 400 170, 430 96"
        fill="none"
        stroke={dark ? '#F2B33D' : '#1D5A57'}
        strokeWidth="3"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1"
        style={
          animate ? { animation: 'draw-route 1.6s cubic-bezier(.65,0,.35,1) both 0.2s' } : undefined
        }
      />
      <path
        d="M70 390 C 120 330, 150 290, 190 262 S 270 260, 318 238 S 400 170, 430 96"
        fill="none"
        stroke={dark ? '#123B3A' : '#F7F8F4'}
        strokeWidth="3.4"
        strokeDasharray="2 9"
      />
      {stops.map((stop, index) => (
        <g key={stop.x}>
          <circle
            cx={stop.x}
            cy={stop.y}
            r={stop.r + 5}
            fill={dark ? '#F7F8F4' : '#123B3A'}
            fillOpacity={0.12}
          />
          <circle
            cx={stop.x}
            cy={stop.y}
            r={stop.r}
            fill={index === stops.length - 1 ? '#F2B33D' : dark ? '#F7F8F4' : '#123B3A'}
          />
        </g>
      ))}
    </svg>
  );
}
