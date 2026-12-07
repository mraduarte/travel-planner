import { Global, Module } from '@nestjs/common';
import { CountryReferenceService } from './country-reference.service.js';
import { ReferenceController } from './reference.controller.js';

@Global()
@Module({
  controllers: [ReferenceController],
  providers: [CountryReferenceService],
  exports: [CountryReferenceService],
})
export class ReferenceModule {}
