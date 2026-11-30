import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthGuard } from './modules/auth/auth.guard';
import { AuthModule } from './modules/auth/auth.module';
import { CutiModule } from './modules/cuti/cuti.module';
import { NotifikasiModule } from './modules/notifikasi/notifikasi.module';
import { PegawaiModule } from './modules/pegawai/pegawai.module';
import { PokjaModule } from './modules/pokja/pokja.module';
import { TemplatesModule } from './modules/templates/templates.module';
import { TugasModule } from './modules/tugas/tugas.module';

@Module({
  imports: [
    TugasModule,
    PegawaiModule,
    TemplatesModule,
    CutiModule,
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
