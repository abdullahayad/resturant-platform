import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module';
import { TableGameController } from './table-game.controller';
import { TableGameService } from './table-game.service';

@Module({
  imports: [CustomersModule, FeatureFlagsModule],
  controllers: [TableGameController],
  providers: [TableGameService],
  exports: [TableGameService],
})
export class TableGameModule {}
