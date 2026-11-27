import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { CategoriesService } from './categories.service';
import { EquipmentService } from './equipment.service';
import {
  CategoriesController,
  EquipmentController,
} from './inventory.controller';

@Module({
  imports: [IdentityModule],
  controllers: [CategoriesController, EquipmentController],
  providers: [CategoriesService, EquipmentService],
})
export class InventoryModule {}
