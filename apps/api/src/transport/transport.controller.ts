import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import {
  type CreateCustomLegData,
  createCustomLegSchema,
  type CreateTransportOptionData,
  createTransportOptionSchema,
  idParamSchema,
  type PayActivityData,
  payActivitySchema,
  type TransportLeg,
  type UpdateLegData,
  updateLegSchema,
  type UpdateTransportOptionData,
  updateTransportOptionSchema,
} from '@travel/contracts';
import { CurrentUser } from '../auth/decorators.js';
import { TransportService } from './transport.service.js';

const id = { schema: idParamSchema };

/** Todas as rotas devolvem a lista completa de trechos, já sincronizada. */
@Controller('trips/:tripId/transport')
export class TransportController {
  constructor(private readonly transport: TransportService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
  ): Promise<TransportLeg[]> {
    return this.transport.list(userId, tripId);
  }

  @Post('legs')
  createLeg(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: createCustomLegSchema }) body: CreateCustomLegData,
  ): Promise<TransportLeg[]> {
    return this.transport.createLeg(userId, tripId, body);
  }

  @Patch('legs/:legId')
  updateLeg(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('legId', id) legId: string,
    @Body({ schema: updateLegSchema }) body: UpdateLegData,
  ): Promise<TransportLeg[]> {
    return this.transport.updateLeg(userId, tripId, legId, body);
  }

  @Delete('legs/:legId')
  removeLeg(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('legId', id) legId: string,
  ): Promise<TransportLeg[]> {
    return this.transport.removeLeg(userId, tripId, legId);
  }

  @Post('legs/:legId/options')
  createOption(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('legId', id) legId: string,
    @Body({ schema: createTransportOptionSchema }) body: CreateTransportOptionData,
  ): Promise<TransportLeg[]> {
    return this.transport.createOption(userId, tripId, legId, body);
  }

  @Patch('legs/:legId/options/:optionId')
  updateOption(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('legId', id) legId: string,
    @Param('optionId', id) optionId: string,
    @Body({ schema: updateTransportOptionSchema }) body: UpdateTransportOptionData,
  ): Promise<TransportLeg[]> {
    return this.transport.updateOption(userId, tripId, legId, optionId, body);
  }

  @Delete('legs/:legId/options/:optionId')
  removeOption(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('legId', id) legId: string,
    @Param('optionId', id) optionId: string,
  ): Promise<TransportLeg[]> {
    return this.transport.removeOption(userId, tripId, legId, optionId);
  }

  @Put('legs/:legId/options/:optionId/payment')
  pay(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('legId', id) legId: string,
    @Param('optionId', id) optionId: string,
    @Body({ schema: payActivitySchema }) body: PayActivityData,
  ): Promise<TransportLeg[]> {
    return this.transport.pay(userId, tripId, legId, optionId, body);
  }

  @Delete('legs/:legId/options/:optionId/payment')
  unpay(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('legId', id) legId: string,
    @Param('optionId', id) optionId: string,
  ): Promise<TransportLeg[]> {
    return this.transport.unpay(userId, tripId, legId, optionId);
  }
}
