import { Module } from '@nestjs/common';
import { TugasModule } from '../tugas/tugas.module';
import { PokjaController } from './pokja.controller';
import { PokjaService } from './pokja.service';

@Module({
  imports: [TugasModule],
  controllers: [PokjaController],
  providers: [PokjaService],
  exports: [PokjaService],
})
export class PokjaModule {}
