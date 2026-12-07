import { Map } from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { Logo } from '@/components/brand/logo';
import { cn } from '@/lib/cn';
import { UserMenu } from './user-menu';

const navigation = [{ to: '/viagens', label: 'Viagens', icon: Map }];

function NavItems({ orientation }: { orientation: 'vertical' | 'horizontal' }) {
  return (
    <nav aria-label="Principal">
      <ul className={cn(orientation === 'vertical' ? 'space-y-1' : 'flex gap-1')}>
        {navigation.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-[15px] font-medium transition-colors',
                  isActive
                    ? 'bg-fjord-100 text-fjord'
                    : 'text-ink-soft hover:bg-paper-deep hover:text-ink',
                )
              }
            >
              <Icon className="size-[18px]" aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function AppLayout() {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[256px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-contour bg-paper px-4 py-5 md:flex">
        <Logo className="px-2" />
        <div className="mt-8 flex-1">
          <NavItems orientation="vertical" />
        </div>
        <UserMenu />
      </aside>

      <header className="sticky top-0 z-30 border-b border-contour bg-paper/95 backdrop-blur md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Logo />
          <UserMenu compact />
        </div>
        <div className="px-3 pb-2">
          <NavItems orientation="horizontal" />
        </div>
      </header>

      <main className="min-w-0 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
        <Outlet />
      </main>
    </div>
  );
}
