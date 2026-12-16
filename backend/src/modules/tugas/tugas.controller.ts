import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { toAuditActor } from '../../common/db-entities';
import { type AuthenticatedRequest, Roles } from '../auth/auth.guard';
import { TugasService } from './tugas.service';

const USER_ALLOWED_TASK_UPDATE_KEYS = new Set([
  'fileLaporanUrl',
  'fileLaporanNama',
  'catatanLaporan',
  'tanggalLaporan',
]);

export const matchesTaskParticipant = (
  participant: { id?: string; nama?: string } | undefined,
  userSub?: string,
  userNama?: string,
): boolean => {
  if (!participant) return false;
  const entryId =
    typeof participant.id === 'string' ? participant.id.trim() : '';
  if (entryId) {
    return Boolean(userSub && entryId === userSub);
  }
  const entryNama =
    typeof participant.nama === 'string' ? participant.nama.trim() : '';
  return Boolean(userNama && entryNama && entryNama === userNama);
};

@Controller('tugas')
export class TugasController {
  constructor(private readonly tugasService: TugasService) {}

  @Get()
  getTugas(@Req() req: AuthenticatedRequest) {
    return this.tugasService.findAll(req.user?.role, req.user?.sub);
  }

  @Get(':id')
  async getTugasById(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const found = await this.tugasService.findOne(
      id,
      req.user?.role,
      req.user?.sub,
    );
    if (!found) {
      throw new NotFoundException('Data surat tugas tidak ditemukan.');
    }
    return found;
  }

  @Roles('SUPER_ADMIN', 'ADMIN')
  @Post()
  createTugas(
    @Body() body: Record<string, unknown>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tugasService.create(
      body,
      req.user?.role,
      toAuditActor(req.user),
    );
  }

  @Roles('SUPER_ADMIN', 'ADMIN')
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body('status') status: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    if (typeof status !== 'string' || !status.trim()) {
      throw new BadRequestException('Field status wajib diisi.');
    }
    return this.tugasService.update(
      id,
      { status: status.trim() },
      req.user?.role,
      req.user?.sub,
      toAuditActor(req.user),
    );
  }

  @Patch(':id')
  async updateTugas(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: AuthenticatedRequest,
  ) {
    const userRole = (req.user?.role || '').toUpperCase();
    const isPrivileged =
      userRole === 'SUPER_ADMIN' || userRole === 'ADMIN';

    if (!isPrivileged) {
      const existing = await this.tugasService.findOne(id);
      if (!existing) {
        throw new NotFoundException('Data surat tugas tidak ditemukan.');
      }

      const assignedList = Array.isArray(existing.pegawaiDitugaskan)
        ? (existing.pegawaiDitugaskan as Array<{ id?: string; nama?: string }>)
        : [];
      const pengaju = existing.pengaju as
        { id?: string; nama?: string } | undefined;
      const userSub = req.user?.sub?.trim();
      const userNama = req.user?.nama?.trim();
      const isAssigned =
        assignedList.some((p) =>
          matchesTaskParticipant(p, userSub, userNama),
        ) || matchesTaskParticipant(pengaju, userSub, userNama);

      if (!isAssigned) {
        throw new ForbiddenException(
          'Anda tidak terdaftar sebagai pelaksana pada surat tugas ini.',
        );
      }

      const safeBody: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(body || {})) {
        if (USER_ALLOWED_TASK_UPDATE_KEYS.has(key)) {
          safeBody[key] = val;
        }
      }
      if (Object.keys(safeBody).length === 0) {
        throw new ForbiddenException(
          'Pegawai hanya dapat memperbarui berkas laporan pelaksanaan tugas.',
        );
      }
      return this.tugasService.update(
        id,
        safeBody,
        userRole,
        req.user?.sub,
        toAuditActor(req.user),
      );
    }

    return this.tugasService.update(
      id,
      body,
      userRole,
      req.user?.sub,
      toAuditActor(req.user),
    );
  }

  @Roles('SUPER_ADMIN', 'ADMIN')
  @Delete(':id')
  deleteTugas(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.tugasService.delete(
      id,
      req.user?.role,
      toAuditActor(req.user),
    );
  }
}
