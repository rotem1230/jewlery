import { Module } from '@nestjs/common';
import { CmsModule } from '../cms/cms.module';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module';
import { PromotionsModule } from '../promotions/promotions.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { UploadsModule } from '../uploads/uploads.module';
import { AtelierController } from './atelier.controller';
import { AtelierService } from './atelier.service';
import { JewelryModule } from '../jewelry/jewelry.module';

@Module({
  imports: [CmsModule, FeatureFlagsModule, PromotionsModule, SubscriptionsModule, UploadsModule, JewelryModule],
  controllers: [AtelierController],
  providers: [AtelierService],
  exports: [AtelierService],
})
export class AtelierModule {}
