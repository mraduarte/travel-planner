import { Controller, Get, Header } from '@nestjs/common';
import type { CountryReference } from '@travel/contracts';
import { CountryReferenceService } from './country-reference.service.js';

@Controller('reference')
export class ReferenceController {
  constructor(private readonly countries: CountryReferenceService) {}

  @Get('countries')
  @Header('Cache-Control', 'private, max-age=86400')
  listCountries(): CountryReference[] {
    return this.countries.list();
  }
}
