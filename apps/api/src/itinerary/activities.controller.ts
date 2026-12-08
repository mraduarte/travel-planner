import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  type Activity,
  type CreateActivityData,
  createActivitySchema,
  idParamSchema,
  type ApplyPlanData,
  applyPlanSchema,
  type MoveActivitiesInput,
  type PayActivityData,
  payActivitySchema,
  moveActivitiesSchema,
  type UpdateActivityData,
  updateActivitySchema,
} from '@travel/contracts';
import { CurrentUser } from '../auth/decorators.js';
import { ActivitiesService } from './activities.service.js';

const id = { schema: idParamSchema };

@Controller('trips/:tripId/activities')
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
  ): Promise<Activity[]> {
    return this.activities.list(userId, tripId);
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: createActivitySchema }) body: CreateActivityData,
  ): Promise<Activity> {
    return this.activities.create(userId, tripId, body);
  }

  /** Reordena um dia inteiro; atividades vindas de outro dia mudam para este. */
  @Put('order')
  move(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: moveActivitiesSchema }) body: MoveActivitiesInput,
  ): Promise<Activity[]> {
    return this.activities.move(userId, tripId, body.dayIndex, body.ids);
  }

  /** Aplica o roteiro montado automaticamente (depois da prévia na tela). */
  @Put('plan')
  applyPlan(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: applyPlanSchema }) body: ApplyPlanData,
  ): Promise<Activity[]> {
    return this.activities.applyPlan(userId, tripId, body);
  }

  @Patch(':activityId')
  update(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('activityId', id) activityId: string,
    @Body({ schema: updateActivitySchema }) body: UpdateActivityData,
  ): Promise<Activity> {
    return this.activities.update(userId, tripId, activityId, body);
  }

  @Post(':activityId/duplicate')
  duplicate(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('activityId', id) activityId: string,
  ): Promise<Activity> {
    return this.activities.duplicate(userId, tripId, activityId);
  }

  /** Marca como paga e lança a despesa. Repetir não duplica. */
  @Put(':activityId/payment')
  pay(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('activityId', id) activityId: string,
    @Body({ schema: payActivitySchema }) body: PayActivityData,
  ): Promise<Activity> {
    return this.activities.pay(userId, tripId, activityId, body);
  }

  @Delete(':activityId/payment')
  unpay(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('activityId', id) activityId: string,
  ): Promise<Activity> {
    return this.activities.unpay(userId, tripId, activityId);
  }

  @Delete(':activityId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('activityId', id) activityId: string,
  ): Promise<void> {
    return this.activities.remove(userId, tripId, activityId);
  }
}
