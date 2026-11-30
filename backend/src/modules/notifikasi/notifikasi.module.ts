import { Module } from '@nestjs/common';
import { TugasModule } from '../tugas/tugas.module';
import { NotifikasiController } from './notifikasi.controller';
import { NotifikasiService } from './notifikasi.service';

@Module({
  imports: [TugasModule],
  controllers: [NotifikasiController],
  providers: [NotifikasiService],
  exports: [NotifikasiService],
})
export class NotifikasiModule {}
