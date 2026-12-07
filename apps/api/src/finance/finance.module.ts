import { Module } from '@nestjs/common';
import { IntegrationsModule } from '../integrations/integrations.module.js';
import { TripsModule } from '../trips/trips.module.js';
import { BudgetItemsService } from './budget-items.service.js';
import { BudgetService } from './budget.service.js';
import { ExpensesService } from './expenses.service.js';
import { FinanceController } from './finance.controller.js';
import { SavingsService } from './savings.service.js';

@Module({
  imports: [TripsModule, IntegrationsModule],
  controllers: [FinanceController],
  providers: [BudgetService, BudgetItemsService, ExpensesService, SavingsService],
  exports: [ExpensesService],
})
export class FinanceModule {}
