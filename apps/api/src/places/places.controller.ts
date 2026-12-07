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
  Query,
} from '@nestjs/common';
import {
  type CreatePlaceCategoryData,
  createPlaceCategorySchema,
  type CreatePlaceData,
  type CreatePlaceListData,
  createPlaceListSchema,
  createPlaceSchema,
  idParamSchema,
  type ListPlacesQueryData,
  listPlacesQuerySchema,
  type Place,
  type PlaceCategory,
  type PlaceList,
  type UpdatePlaceData,
  updatePlaceCategorySchema,
  updatePlaceListSchema,
  updatePlaceSchema,
} from '@travel/contracts';
import type { z } from 'zod';
import { CurrentUser } from '../auth/decorators.js';
import { CategoriesService } from './categories.service.js';
import { ListsService } from './lists.service.js';
import { PlacesService } from './places.service.js';

const id = { schema: idParamSchema };

@Controller('place-categories')
export class PlaceCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  list(@CurrentUser('id') userId: string): Promise<PlaceCategory[]> {
    return this.categories.list(userId);
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createPlaceCategorySchema }) body: CreatePlaceCategoryData,
  ): Promise<PlaceCategory> {
    return this.categories.create(userId, body);
  }

  @Patch(':categoryId')
  update(
    @CurrentUser('id') userId: string,
    @Param('categoryId', id) categoryId: string,
    @Body({ schema: updatePlaceCategorySchema }) body: z.output<typeof updatePlaceCategorySchema>,
  ): Promise<PlaceCategory> {
    return this.categories.update(userId, categoryId, body);
  }

  @Delete(':categoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser('id') userId: string,
    @Param('categoryId', id) categoryId: string,
  ): Promise<void> {
    return this.categories.remove(userId, categoryId);
  }
}

@Controller('trips/:tripId')
export class PlacesController {
  constructor(
    private readonly places: PlacesService,
    private readonly lists: ListsService,
  ) {}

  @Get('places')
  list(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Query({ schema: listPlacesQuerySchema }) query: ListPlacesQueryData,
  ): Promise<Place[]> {
    return this.places.list(userId, tripId, query);
  }

  @Post('places')
  create(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: createPlaceSchema }) body: CreatePlaceData,
  ): Promise<Place> {
    return this.places.create(userId, tripId, body);
  }

  @Patch('places/:placeId')
  update(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('placeId', id) placeId: string,
    @Body({ schema: updatePlaceSchema }) body: UpdatePlaceData,
  ): Promise<Place> {
    return this.places.update(userId, tripId, placeId, body);
  }

  @Delete('places/:placeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('placeId', id) placeId: string,
  ): Promise<void> {
    return this.places.remove(userId, tripId, placeId);
  }

  @Get('lists')
  listLists(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
  ): Promise<PlaceList[]> {
    return this.lists.list(userId, tripId);
  }

  @Post('lists')
  createList(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: createPlaceListSchema }) body: CreatePlaceListData,
  ): Promise<PlaceList> {
    return this.lists.create(userId, tripId, body);
  }

  @Patch('lists/:listId')
  updateList(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('listId', id) listId: string,
    @Body({ schema: updatePlaceListSchema }) body: z.output<typeof updatePlaceListSchema>,
  ): Promise<PlaceList> {
    return this.lists.update(userId, tripId, listId, body);
  }

  @Delete('lists/:listId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeList(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('listId', id) listId: string,
  ): Promise<void> {
    return this.lists.remove(userId, tripId, listId);
  }

  @Put('lists/:listId/places/:placeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  addToList(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('listId', id) listId: string,
    @Param('placeId', id) placeId: string,
  ): Promise<void> {
    return this.lists.addPlace(userId, tripId, listId, placeId);
  }

  @Delete('lists/:listId/places/:placeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeFromList(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('listId', id) listId: string,
    @Param('placeId', id) placeId: string,
  ): Promise<void> {
    return this.lists.removePlace(userId, tripId, listId, placeId);
  }
}
