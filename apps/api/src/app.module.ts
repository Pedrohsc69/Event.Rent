import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/environment';
import { ClientsModule } from './modules/clients/clients.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { EventsModule } from './modules/events/events.module';
import { HealthModule } from './modules/health/health.module';
import { HandoffsModule } from './modules/handoffs/handoffs.module';
import { IdentityModule } from './modules/identity/identity.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { KitsModule } from './modules/kits/kits.module';
import { QuotesModule } from './modules/quotes/quotes.module';
import { ReservationsModule } from './modules/reservations/reservations.module';
import { OperationsModule } from './modules/operations/operations.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    PrismaModule,
    HealthModule,
    IdentityModule,
    ClientsModule,
    InventoryModule,
    EventsModule,
    KitsModule,
    QuotesModule,
    ReservationsModule,
    HandoffsModule,
    OperationsModule,
    DashboardModule,
  ],
})
export class AppModule {}
