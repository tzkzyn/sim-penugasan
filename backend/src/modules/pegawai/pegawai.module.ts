import { Module } from '@nestjs/common';
import { TugasModule } from '../tugas/tugas.module';
import { PegawaiController } from './pegawai.controller';
import { PegawaiService } from './pegawai.service';

@Module({
  imports: [TugasModule],
  controllers: [PegawaiController],
  providers: [PegawaiService],
  exports: [PegawaiService],
})
export class PegawaiModule {}
