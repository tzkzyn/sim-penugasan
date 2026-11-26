import { Module } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { TugasController } from './tugas.controller';
import { TugasService } from './tugas.service';

@Module({
  controllers: [TugasController],
  providers: [TugasService, PrismaService],
  exports: [TugasService, PrismaService],
})
export class TugasModule {}
