import { Module } from '@nestjs/common';
import { CmsModule } from '../cms/cms.module';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module';
import { ConsentsService } from '../auth/consents.service';
import { JewelryModule } from '../jewelry/jewelry.module';
import { UploadsModule } from '../uploads/uploads.module';
import { AI_ENGINE_ADAPTER } from './adapters/ai-engine.adapter';
import { GeminiImageAiEngineAdapter } from './adapters/gemini-image-ai-engine.adapter';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { RenderLedgerService } from './render-ledger.service';

@Module({
  imports: [UploadsModule, CmsModule, JewelryModule, FeatureFlagsModule],
  controllers: [AiController],
  providers: [
    AiService,
    RenderLedgerService,
    ConsentsService,
    { provide: AI_ENGINE_ADAPTER, useClass: GeminiImageAiEngineAdapter },
  ],
  exports: [AiService, RenderLedgerService],
})
export class AiModule {}
