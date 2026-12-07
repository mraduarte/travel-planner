const DAY_MS = 24 * 60 * 60 * 1000;

function toUtc(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

/** Dias de calendário entre duas datas, contando as duas pontas (viagem de 10 a 12 = 3 dias). */
export function inclusiveDays(start: string, end: string): number {
  return Math.round((toUtc(end) - toUtc(start)) / DAY_MS) + 1;
}

/** Noites entre chegada e saída (chega dia 10, sai dia 12 = 2 noites). */
export function nightsBetween(arrival: string, departure: string): number {
  return Math.round((toUtc(departure) - toUtc(arrival)) / DAY_MS);
}

export function cityNights(city: {
  arrivalDate: string | null;
  departureDate: string | null;
  plannedNights: number | null;
}): number | null {
  if (city.arrivalDate && city.departureDate)
    return nightsBetween(city.arrivalDate, city.departureDate);
  return city.plannedNights;
}

/**
 * Dias da viagem, do dado mais confiável ao menos confiável:
 * datas da viagem, dias informados, soma das noites das cidades (+1 do dia de volta).
 */
export function tripDays(
  trip: { startDate: string | null; endDate: string | null; plannedDays: number | null },
  cityNightsList: (number | null)[],
): number | null {
  if (trip.startDate && trip.endDate) return inclusiveDays(trip.startDate, trip.endDate);
  if (trip.plannedDays) return trip.plannedDays;
  const known = cityNightsList.filter((n): n is number => n !== null);
  if (known.length === 0) return null;
  const total = known.reduce((sum, n) => sum + n, 0);
  return total > 0 ? total + 1 : null;
}
