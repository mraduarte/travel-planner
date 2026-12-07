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
  type BudgetItem,
  type BudgetSummary,
  type CreateBudgetItemData,
  createBudgetItemSchema,
  type CreateExpenseData,
  createExpenseSchema,
  type Expense,
  idParamSchema,
  monthSchema,
  type Savings,
  type SavingsEntryData,
  savingsEntrySchema,
  type UpdateBudgetItemData,
  updateBudgetItemSchema,
  type UpdateExpenseData,
  updateExpenseSchema,
  type UpdateSavingsGoalData,
  updateSavingsGoalSchema,
} from '@travel/contracts';
import { CurrentUser } from '../auth/decorators.js';
import { BudgetItemsService } from './budget-items.service.js';
import { BudgetService } from './budget.service.js';
import { ExpensesService } from './expenses.service.js';
import { SavingsService } from './savings.service.js';

const id = { schema: idParamSchema };

@Controller('trips/:tripId')
export class FinanceController {
  constructor(
    private readonly budget: BudgetService,
    private readonly items: BudgetItemsService,
    private readonly expenses: ExpensesService,
    private readonly savings: SavingsService,
  ) {}

  @Get('budget')
  summary(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
  ): Promise<BudgetSummary> {
    return this.budget.summary(userId, tripId);
  }

  @Get('budget-items')
  listItems(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
  ): Promise<BudgetItem[]> {
    return this.items.list(userId, tripId);
  }

  @Post('budget-items')
  createItem(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: createBudgetItemSchema }) body: CreateBudgetItemData,
  ): Promise<BudgetItem> {
    return this.items.create(userId, tripId, body);
  }

  @Patch('budget-items/:itemId')
  updateItem(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('itemId', id) itemId: string,
    @Body({ schema: updateBudgetItemSchema }) body: UpdateBudgetItemData,
  ): Promise<BudgetItem> {
    return this.items.update(userId, tripId, itemId, body);
  }

  @Delete('budget-items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeItem(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('itemId', id) itemId: string,
  ): Promise<void> {
    return this.items.remove(userId, tripId, itemId);
  }

  @Get('expenses')
  listExpenses(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
  ): Promise<Expense[]> {
    return this.expenses.list(userId, tripId);
  }

  @Post('expenses')
  createExpense(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: createExpenseSchema }) body: CreateExpenseData,
  ): Promise<Expense> {
    return this.expenses.create(userId, tripId, body);
  }

  @Patch('expenses/:expenseId')
  updateExpense(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('expenseId', id) expenseId: string,
    @Body({ schema: updateExpenseSchema }) body: UpdateExpenseData,
  ): Promise<Expense> {
    return this.expenses.update(userId, tripId, expenseId, body);
  }

  @Delete('expenses/:expenseId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeExpense(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('expenseId', id) expenseId: string,
  ): Promise<void> {
    return this.expenses.remove(userId, tripId, expenseId);
  }

  @Get('savings')
  getSavings(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
  ): Promise<Savings> {
    return this.savings.get(userId, tripId);
  }

  @Put('savings')
  updateGoal(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: updateSavingsGoalSchema }) body: UpdateSavingsGoalData,
  ): Promise<Savings> {
    return this.savings.updateGoal(userId, tripId, body);
  }

  @Put('savings/entries/:month')
  setEntry(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('month', { schema: monthSchema }) month: string,
    @Body({ schema: savingsEntrySchema }) body: SavingsEntryData,
  ): Promise<Savings> {
    return this.savings.setEntry(userId, tripId, month, body);
  }

  @Delete('savings/entries/:month')
  removeEntry(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('month', { schema: monthSchema }) month: string,
  ): Promise<Savings> {
    return this.savings.removeEntry(userId, tripId, month);
  }
}
