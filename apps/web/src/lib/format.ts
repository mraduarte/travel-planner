const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const dateFormatYear = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function parse(date: string) {
  return new Date(`${date}T00:00:00Z`);
}

const clean = (s: string) => s.replace(/\./g, '').replace(/ de /g, ' ');

/** "10 mai – 18 mai 2027", "10 mai 2027" ou null. */
export function formatDateRange(start: string | null, end: string | null): string | null {
  if (!start && !end) return null;
  if (start && !end) return `A partir de ${clean(dateFormatYear.format(parse(start)))}`;
  if (!start && end) return `Até ${clean(dateFormatYear.format(parse(end)))}`;
  const a = parse(start!);
  const b = parse(end!);
  const sameYear = a.getUTCFullYear() === b.getUTCFullYear();
  return `${clean((sameYear ? dateFormat : dateFormatYear).format(a))} a ${clean(dateFormatYear.format(b))}`;
}

export function formatDate(date: string): string {
  return clean(dateFormatYear.format(parse(date)));
}

export function formatMoney(amount: string | number | null, currency: string): string | null {
  if (amount === null || amount === '') return null;
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(Number(amount));
  } catch {
    return `${currency} ${amount}`;
  }
}

export function formatDistance(meters: number | null): string | null {
  if (meters === null) return null;
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days < 1) return 'hoje';
  if (days === 1) return 'ontem';
  if (days < 30) return `há ${days} dias`;
  return formatDate(iso.slice(0, 10));
}
