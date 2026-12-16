import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  isPrivilegedPegawaiReader,
  toAuditActor,
  toDirectoryPegawai,
} from '../../common/db-entities';
import { type PegawaiEntity } from '../../prisma.service';
import { type AuthenticatedRequest, Roles } from '../auth/auth.guard';
import { PegawaiService } from './pegawai.service';

@Controller('pegawai')
export class PegawaiController {
  constructor(private readonly pegawaiService: PegawaiService) {}

  @Get()
  async getPegawai(@Req() req: AuthenticatedRequest) {
    const list = await this.pegawaiService.findAll();
    if (isPrivilegedPegawaiReader(req.user?.role)) {
      return list;
    }
    const viewerId = req.user?.sub;
    return list.map((pegawai) =>
      viewerId && pegawai.id === viewerId
        ? pegawai
        : toDirectoryPegawai(pegawai),
    );
  }

  @Get(':id')
  getPegawaiById(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    if (!isPrivilegedPegawaiReader(req.user?.role) && req.user?.sub !== id) {
      throw new ForbiddenException(
        'Anda hanya dapat mengakses detail profil akun Anda sendiri.',
      );
    }
    return this.pegawaiService.findOne(id);
  }

  @Roles('SUPER_ADMIN')
  @Post()
  createPegawai(
    @Body() body: Partial<PegawaiEntity>,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.pegawaiService.create(body, toAuditActor(req.user));
  }

  @Roles('SUPER_ADMIN')
  @Post('bulk')
  createPegawaiBulk(
    @Body() body: { items?: Partial<PegawaiEntity>[] },
    @Req() req: AuthenticatedRequest,
  ) {
    return this.pegawaiService.createBulk(
      Array.isArray(body?.items) ? body.items : [],
      toAuditActor(req.user),
    );
  }

  @Patch(':id')
  updatePegawai(
    @Param('id') id: string,
    @Body() body: Partial<PegawaiEntity>,
    @Req() req: AuthenticatedRequest,
  ) {
    const userRole = (req.user?.role || 'USER').toUpperCase();
    if (userRole === 'SUPER_ADMIN') {
      return this.pegawaiService.update(
        id,
        body,
        toAuditActor(req.user),
      );
    }

    if (req.user?.sub !== id) {
      throw new ForbiddenException(
        'Anda hanya dapat mengubah profil akun Anda sendiri.',
      );
    }

    // Non-SuperAdmin hanya boleh memperbarui biodata profil pribadi (perubahan username/password wajib via /auth/change-credentials)
    const safeProfileBody: Partial<PegawaiEntity> = {};
    if (body.nama !== undefined) safeProfileBody.nama = body.nama;
    if (body.pangkat !== undefined) safeProfileBody.pangkat = body.pangkat;
    if (body.golongan !== undefined) safeProfileBody.golongan = body.golongan;

    return this.pegawaiService.update(
      id,
      safeProfileBody,
      toAuditActor(req.user),
    );
  }

  @Roles('SUPER_ADMIN')
  @Delete(':id')
  deletePegawai(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.pegawaiService.delete(id, toAuditActor(req.user));
  }
}
