import { z } from 'zod';

export const countryReferenceSchema = z.object({
  code: z.string(),
  name: z.string(),
  flag: z.string(),
  currencies: z.array(
    z.object({ code: z.string(), name: z.string(), symbol: z.string().nullable() }),
  ),
  languages: z.array(z.string()),
  region: z.string(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
});
export type CountryReference = z.infer<typeof countryReferenceSchema>;
