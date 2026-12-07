import {
  boolean,
  char,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 80 }).notNull(),
  /** Sempre gravado em minúsculas (normalizado pelo schema Zod). */
  email: varchar('email', { length: 254 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  defaultCurrency: char('default_currency', { length: 3 }).notNull().default('BRL'),
  locale: varchar('locale', { length: 10 }).notNull().default('pt-BR'),
  ...timestamps,
});

/**
 * Refresh tokens opacos. Só o hash SHA-256 é guardado.
 * Cada login abre uma família; cada refresh gira o token dentro da família.
 * Reuso de um token já girado revoga a família inteira.
 */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    replacedById: uuid('replaced_by_id'),
    userAgent: varchar('user_agent', { length: 512 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('refresh_tokens_family_idx').on(table.familyId),
    index('refresh_tokens_user_idx').on(table.userId),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type RefreshTokenRow = typeof refreshTokens.$inferSelect;

/* ───────────── Fase 1: viagens, destinos e lugares ───────────── */

export const tripStatus = pgEnum('trip_status', [
  'PLANNING',
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETED',
]);
export const travelStyle = pgEnum('travel_style', ['ECONOMIC', 'INTERMEDIATE', 'COMFORT']);
export const priceSource = pgEnum('price_source', ['API_QUOTE', 'ESTIMATE', 'MANUAL', 'CONFIRMED']);

export const trips = pgTable(
  'trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    coverImageUrl: text('cover_image_url'),
    startDate: date('start_date'),
    endDate: date('end_date'),
    plannedDays: integer('planned_days'),
    travelers: integer('travelers').notNull().default(1),
    budgetAmount: numeric('budget_amount', { precision: 12, scale: 2 }),
    currency: char('currency', { length: 3 }).notNull().default('BRL'),
    travelStyle: travelStyle('travel_style'),
    status: tripStatus('status').notNull().default('PLANNING'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('trips_user_idx').on(table.userId)],
);

/** País dentro de uma viagem. Dados do país (nome, moeda, idioma) vêm da referência ISO, não do banco. */
export const tripCountries = pgTable(
  'trip_countries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    countryCode: char('country_code', { length: 2 }).notNull(),
    position: varchar('position', { length: 64 }).notNull(),
    arrivalDate: date('arrival_date'),
    departureDate: date('departure_date'),
    plannedDays: integer('planned_days'),
    budgetAmount: numeric('budget_amount', { precision: 12, scale: 2 }),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    unique('trip_countries_trip_country_uq').on(table.tripId, table.countryCode),
    index('trip_countries_trip_idx').on(table.tripId),
  ],
);

export const tripCities = pgTable(
  'trip_cities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripCountryId: uuid('trip_country_id')
      .notNull()
      .references(() => tripCountries.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    providerRef: varchar('provider_ref', { length: 120 }),
    position: varchar('position', { length: 64 }).notNull(),
    arrivalDate: date('arrival_date'),
    departureDate: date('departure_date'),
    plannedNights: integer('planned_nights'),
    budgetAmount: numeric('budget_amount', { precision: 12, scale: 2 }),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('trip_cities_country_idx').on(table.tripCountryId)],
);

/** Categorias de lugares: as padrão (slug preenchido) são criadas para cada usuário no primeiro uso. */
export const placeCategories = pgTable(
  'place_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    slug: varchar('slug', { length: 40 }),
    name: varchar('name', { length: 60 }).notNull(),
    color: char('color', { length: 7 }).notNull(),
    icon: varchar('icon', { length: 40 }).notNull().default('map-pin'),
    ...timestamps,
  },
  (table) => [
    unique('place_categories_user_slug_uq').on(table.userId, table.slug),
    index('place_categories_user_idx').on(table.userId),
  ],
);

export const places = pgTable(
  'places',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    cityId: uuid('city_id').references(() => tripCities.id, { onDelete: 'set null' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => placeCategories.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 200 }).notNull(),
    description: text('description'),
    address: varchar('address', { length: 400 }),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    providerRef: varchar('provider_ref', { length: 120 }),
    website: text('website'),
    bookingUrl: text('booking_url'),
    photoUrl: text('photo_url'),
    openingHours: varchar('opening_hours', { length: 400 }),
    rating: numeric('rating', { precision: 2, scale: 1 }),
    priceLevel: smallint('price_level'),
    entryPrice: numeric('entry_price', { precision: 12, scale: 2 }),
    entryCurrency: char('entry_currency', { length: 3 }),
    entryPriceSource: priceSource('entry_price_source'),
    visitMinutes: integer('visit_minutes'),
    isFavorite: boolean('is_favorite').notNull().default(false),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('places_trip_idx').on(table.tripId),
    index('places_city_idx').on(table.cityId),
    index('places_category_idx').on(table.categoryId),
  ],
);

export const placeLists = pgTable(
  'place_lists',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 80 }).notNull(),
    color: char('color', { length: 7 }).notNull().default('#1D5A57'),
    ...timestamps,
  },
  (table) => [index('place_lists_trip_idx').on(table.tripId)],
);

export const placeListItems = pgTable(
  'place_list_items',
  {
    listId: uuid('list_id')
      .notNull()
      .references(() => placeLists.id, { onDelete: 'cascade' }),
    placeId: uuid('place_id')
      .notNull()
      .references(() => places.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.listId, table.placeId] })],
);

/** Respostas de fornecedores externos, para economizar cota e funcionar quando eles caem. */
export const providerCache = pgTable(
  'provider_cache',
  {
    key: varchar('key', { length: 255 }).primaryKey(),
    provider: varchar('provider', { length: 40 }).notNull(),
    payload: jsonb('payload').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('provider_cache_expires_idx').on(table.expiresAt)],
);

export type TripRow = typeof trips.$inferSelect;
export type TripCountryRow = typeof tripCountries.$inferSelect;
export type TripCityRow = typeof tripCities.$inferSelect;
export type PlaceCategoryRow = typeof placeCategories.$inferSelect;
export type PlaceRow = typeof places.$inferSelect;
export type PlaceListRow = typeof placeLists.$inferSelect;

/* ───────────── Fase 2: roteiro ───────────── */

export const activityStatus = pgEnum('activity_status', [
  'WANT_TO_VISIT',
  'NEEDS_PLANNING',
  'PLANNED',
  'BOOKED',
  'VISITED',
  'CANCELLED',
]);

/**
 * Atividade do roteiro. `day_index` guarda o dia pela posição (0 = primeiro dia), não pela data:
 * se as datas da viagem mudarem, as atividades acompanham sem se perder. null = sem data definida.
 */
export const activities = pgTable(
  'activities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    placeId: uuid('place_id').references(() => places.id, { onDelete: 'set null' }),
    cityId: uuid('city_id').references(() => tripCities.id, { onDelete: 'set null' }),
    categoryId: uuid('category_id').references(() => placeCategories.id, { onDelete: 'set null' }),
    dayIndex: smallint('day_index'),
    position: varchar('position', { length: 64 }).notNull(),
    name: varchar('name', { length: 200 }).notNull(),
    address: varchar('address', { length: 400 }),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    startTime: char('start_time', { length: 5 }),
    endTime: char('end_time', { length: 5 }),
    durationMinutes: integer('duration_minutes'),
    price: numeric('price', { precision: 12, scale: 2 }),
    currency: char('currency', { length: 3 }),
    priceSource: priceSource('price_source'),
    officialUrl: text('official_url'),
    photoUrl: text('photo_url'),
    requiresBooking: boolean('requires_booking').notNull().default(false),
    status: activityStatus('status').notNull().default('PLANNED'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('activities_trip_day_idx').on(table.tripId, table.dayIndex),
    index('activities_place_idx').on(table.placeId),
  ],
);

export type ActivityRow = typeof activities.$inferSelect;

/* ───────────── Fase 3: financeiro ───────────── */

export const costCategory = pgEnum('cost_category', [
  'ACCOMMODATION',
  'TRANSPORT',
  'FOOD',
  'ACTIVITIES',
  'SHOPPING',
  'DOCUMENTS',
  'OTHER',
]);
export const budgetUnit = pgEnum('budget_unit', ['TOTAL', 'PER_NIGHT', 'PER_PERSON']);
export const conversionSource = pgEnum('conversion_source', [
  'MANUAL',
  'API_QUOTE',
  'SAME_CURRENCY',
]);

/** Custos previstos que não são atividades: hospedagem, seguro, passagens, alimentação diária. */
export const budgetItems = pgTable(
  'budget_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    cityId: uuid('city_id').references(() => tripCities.id, { onDelete: 'set null' }),
    description: varchar('description', { length: 200 }).notNull(),
    category: costCategory('category').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    unit: budgetUnit('unit').notNull().default('TOTAL'),
    priceSource: priceSource('price_source').notNull().default('ESTIMATE'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('budget_items_trip_idx').on(table.tripId)],
);
export type BudgetItemRow = typeof budgetItems.$inferSelect;

/**
 * Gastos reais. A conversão para a moeda da viagem é gravada no momento do lançamento
 * (valor informado, cotação do dia ou mesma moeda) para o histórico não mudar com o câmbio.
 */
export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    cityId: uuid('city_id').references(() => tripCities.id, { onDelete: 'set null' }),
    activityId: uuid('activity_id').references(() => activities.id, { onDelete: 'set null' }),
    transportOptionId: uuid('transport_option_id').references(() => transportOptions.id, {
      onDelete: 'set null',
    }),
    description: varchar('description', { length: 200 }).notNull(),
    category: costCategory('category').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    date: date('date').notNull(),
    amountInTripCurrency: numeric('amount_in_trip_currency', { precision: 12, scale: 2 }),
    conversionSource: conversionSource('conversion_source'),
    rate: doublePrecision('rate'),
    rateDate: date('rate_date'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('expenses_trip_date_idx').on(table.tripId, table.date)],
);
export type ExpenseRow = typeof expenses.$inferSelect;

/** Cofrinho: um por viagem. */
export const savingsGoals = pgTable('savings_goals', {
  tripId: uuid('trip_id')
    .primaryKey()
    .references(() => trips.id, { onDelete: 'cascade' }),
  targetAmount: numeric('target_amount', { precision: 12, scale: 2 }),
  currency: char('currency', { length: 3 }).notNull().default('BRL'),
  targetDate: date('target_date'),
  ...timestamps,
});

/** Total guardado em cada mês (o usuário atualiza uma vez por mês). */
export const savingsEntries = pgTable(
  'savings_entries',
  {
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    month: char('month', { length: 7 }).notNull(),
    balance: numeric('balance', { precision: 12, scale: 2 }).notNull(),
    note: varchar('note', { length: 300 }),
    ...timestamps,
  },
  (table) => [primaryKey({ columns: [table.tripId, table.month] })],
);

/* ───────────── Fase 4: transportes ───────────── */

export const transportMode = pgEnum('transport_mode', [
  'TRAIN',
  'BUS',
  'FLIGHT',
  'CAR',
  'FERRY',
  'OTHER',
]);
export const priceUnit = pgEnum('price_unit', ['PER_PERSON', 'TOTAL']);
export const legKind = pgEnum('leg_kind', ['AUTO', 'START', 'END']);

/**
 * Trecho entre dois pontos. AUTO liga cidades consecutivas e é recriado quando a ordem muda;
 * START/END são ida e volta livres. Os nomes ficam gravados para o trecho continuar legível
 * mesmo se a cidade for removida.
 */
export const transportLegs = pgTable(
  'transport_legs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    kind: legKind('kind').notNull(),
    fromCityId: uuid('from_city_id').references(() => tripCities.id, { onDelete: 'set null' }),
    toCityId: uuid('to_city_id').references(() => tripCities.id, { onDelete: 'set null' }),
    fromName: varchar('from_name', { length: 120 }).notNull(),
    toName: varchar('to_name', { length: 120 }).notNull(),
    date: date('date'),
    selectedOptionId: uuid('selected_option_id'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('transport_legs_trip_idx').on(table.tripId),
    // Um único trecho automático por par de cidades: evita duplicar se duas telas sincronizarem juntas.
    uniqueIndex('transport_legs_auto_pair_idx')
      .on(table.tripId, table.fromCityId, table.toCityId)
      .where(sql`${table.kind} = 'AUTO'`),
  ],
);
export type TransportLegRow = typeof transportLegs.$inferSelect;

export const transportOptions = pgTable(
  'transport_options',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    legId: uuid('leg_id')
      .notNull()
      .references(() => transportLegs.id, { onDelete: 'cascade' }),
    mode: transportMode('mode').notNull(),
    company: varchar('company', { length: 120 }),
    departureTime: char('departure_time', { length: 5 }),
    arrivalTime: char('arrival_time', { length: 5 }),
    durationMinutes: integer('duration_minutes'),
    price: numeric('price', { precision: 12, scale: 2 }),
    currency: char('currency', { length: 3 }),
    priceSource: priceSource('price_source').notNull().default('MANUAL'),
    priceUnit: priceUnit('price_unit').notNull().default('PER_PERSON'),
    bookingUrl: text('booking_url'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('transport_options_leg_idx').on(table.legId)],
);
export type TransportOptionRow = typeof transportOptions.$inferSelect;
