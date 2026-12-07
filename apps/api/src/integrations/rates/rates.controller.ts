import { Controller, Get, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { type ExchangeRates, type RatesQuery, ratesQuerySchema } from '@travel/contracts';
import { RatesService } from './rates.service.js';

@Controller('rates')
export class RatesController {
  constructor(private readonly rates: RatesService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  latest(@Query({ schema: ratesQuerySchema }) query: RatesQuery): Promise<ExchangeRates> {
    return this.rates.latest(query.base);
  }
}
