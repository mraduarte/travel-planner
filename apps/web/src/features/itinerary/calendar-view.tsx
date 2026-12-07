import { type Activity, addDays, daysBetween, type ItineraryDay } from '@travel/contracts';
import { CalendarOff } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/cn';

const monthName = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const monthTitle = (d: Date) => {
  const text = monthName.format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
};
const WEEKDAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

/** Meses (AAAA-MM-01) cobertos pelos dias do roteiro. */
function monthsOf(first: string, last: string): string[] {
  const months: string[] = [];
  let cursor = `${first.slice(0, 7)}-01`;
  while (cursor <= last) {
    months.push(cursor);
    const [y, m] = cursor.split('-').map(Number);
    cursor = m === 12 ? `${y! + 1}-01-01` : `${y}-${String(m! + 1).padStart(2, '0')}-01`;
  }
  return months;
}

interface CalendarViewProps {
  days: ItineraryDay[];
  activities: Activity[];
  onOpenDay: (index: number) => void;
}

export function CalendarView({ days, activities, onOpenDay }: CalendarViewProps) {
  const start = days[0]?.date;
  if (!start) {
    return (
      <EmptyState icon={CalendarOff} title="Calendário precisa de datas">
        Defina a data de início da viagem para ver o roteiro no calendário. A lista e o dia a dia
        funcionam sem datas.
      </EmptyState>
    );
  }
  const last = days.at(-1)!.date!;
  const byDay = new Map<number, Activity[]>();
  for (const a of activities) {
    if (a.dayIndex === null || a.status === 'CANCELLED') continue;
    byDay.set(a.dayIndex, [...(byDay.get(a.dayIndex) ?? []), a]);
  }

  return (
    <div className="space-y-8">
      {monthsOf(start, last).map((month) => {
        const first = new Date(`${month}T00:00:00Z`);
        const offset = (first.getUTCDay() + 6) % 7; // semana começando na segunda
        const [y, m] = month.split('-').map(Number);
        const length = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
        const cells = Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, i) => {
          const n = i - offset;
          return n >= 0 && n < length ? addDays(month, n) : null;
        });
        return (
          <section key={month} aria-label={monthTitle(first)}>
            <h3 className="mb-3 text-lg font-semibold">{monthTitle(first)}</h3>
            <div
              className="grid grid-cols-7 overflow-hidden rounded-[var(--radius-panel)] border border-contour bg-contour [&>*]:bg-white"
              style={{ gap: 1 }}
            >
              {WEEKDAYS.map((w) => (
                <div
                  key={w}
                  className="!bg-paper-deep px-2 py-1.5 text-center text-[12px] font-semibold text-ink-soft"
                >
                  {w}
                </div>
              ))}
              {cells.map((date, i) => {
                if (!date) return <div key={`blank-${i}`} className="!bg-paper/60" />;
                const index = daysBetween(start, date);
                const inTrip = index >= 0 && index < days.length;
                const list = inTrip ? (byDay.get(index) ?? []) : [];
                const content = (
                  <>
                    <span
                      className={cn(
                        'text-[13px] tabular-nums',
                        inTrip ? 'font-semibold text-ink' : 'text-ink-soft/60',
                      )}
                    >
                      {Number(date.slice(8))}
                      {inTrip ? (
                        <span className="ml-1.5 font-normal text-ink-soft">dia {index + 1}</span>
                      ) : null}
                    </span>
                    <ul className="mt-1 space-y-0.5">
                      {list.slice(0, 3).map((a) => (
                        <li
                          key={a.id}
                          className="truncate rounded bg-fjord-100 px-1.5 py-0.5 text-[12px] text-fjord"
                        >
                          {a.startTime ? (
                            <span className="tabular-nums">{a.startTime} </span>
                          ) : null}
                          {a.name}
                        </li>
                      ))}
                      {list.length > 3 ? (
                        <li className="px-1.5 text-[12px] text-ink-soft">mais {list.length - 3}</li>
                      ) : null}
                    </ul>
                  </>
                );
                return inTrip ? (
                  <button
                    key={date}
                    type="button"
                    onClick={() => onOpenDay(index)}
                    className={cn(
                      'flex min-h-24 flex-col items-stretch justify-start p-1.5 text-left hover:!bg-fjord-100/40 sm:p-2',
                      days[index]?.outsideTrip && '!bg-trail/10',
                    )}
                    aria-label={`Abrir dia ${index + 1}`}
                  >
                    {content}
                  </button>
                ) : (
                  <div key={date} className="min-h-24 p-1.5 sm:p-2">
                    {content}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
