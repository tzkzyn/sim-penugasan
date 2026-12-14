import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthGuard } from './modules/auth/auth.guard';
import { AuthModule } from './modules/auth/auth.module';
import { NotifikasiModule } from './modules/notifikasi/notifikasi.module';
import { PegawaiModule } from './modules/pegawai/pegawai.module';
import { PokjaModule } from './modules/pokja/pokja.module';
import { TugasModule } from './modules/tugas/tugas.module';

@Module({
  imports: [
    TugasModule,
    PegawaiModule,
    PokjaModule,
    NotifikasiModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}
