import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { RouteMap } from '@/components/brand/route-map';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-fjord lg:flex lg:flex-col lg:p-12">
        <Logo inverted />
        <div className="relative -mx-12 my-6 min-h-0 flex-1">
          <RouteMap className="absolute inset-0 h-full w-full" />
        </div>
        <div className="relative max-w-md">
          <h1
            className="text-[44px] font-semibold leading-[1.02] text-paper"
            style={{ fontVariationSettings: "'wdth' 80" }}
          >
            Planeje a viagem do jeito que ela acontece.
          </h1>
          <p className="mt-4 max-w-sm text-[17px] leading-relaxed text-paper/75">
            Destinos, roteiro, transportes e orçamento ligados entre si: mudou um, o resto
            acompanha.
          </p>
        </div>
      </aside>
      <main className="flex flex-col px-6 py-10 sm:px-10">
        <Logo className="lg:hidden" />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          {children}
        </div>
      </main>
    </div>
  );
}
