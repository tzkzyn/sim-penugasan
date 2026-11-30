import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { type AuthenticatedRequest, Roles } from '../auth/auth.guard';
import { CutiService } from './cuti.service';

@Controller('cuti')
export class CutiController {
  constructor(private readonly cutiService: CutiService) {}

  @Get()
  getCuti(@Req() req: AuthenticatedRequest) {
    return this.cutiService.findAllForCaller(req.user);
  }

  @Get(':id')
  getCutiById(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.cutiService.findOneForCaller(id, req.user);
  }

  @Post()
  async createCuti(
    @Body() body: Record<string, unknown>,
    @Req() req: AuthenticatedRequest,
  ) {
    const userRole = (req.user?.role || 'USER').toUpperCase();
    const isAdminOrSuper = userRole === 'SUPER_ADMIN' || userRole === 'ADMIN';
    const sanitizedBody = { ...body };
    if (!isAdminOrSuper) {
      delete sanitizedBody.id;
    }

    const callerPeg = !isAdminOrSuper
      ? await this.cutiService.resolveCallerPegawai(req.user?.sub)
      : null;

    // Setiap pengajuan cuti/izin baru wajib berstatus awal MENUNGGU dan sesuai identitas pengaju
    return this.cutiService.create({
      ...sanitizedBody,
      nip: !isAdminOrSuper
        ? callerPeg?.nip || (typeof body.nip === 'string' ? body.nip : '')
        : body.nip,
      nama: !isAdminOrSuper
        ? callerPeg?.nama || req.user?.nama || body.nama
        : (body.nama ?? req.user?.nama),
      jabatan: !isAdminOrSuper
        ? callerPeg?.jabatan ||
          (typeof body.jabatan === 'string' ? body.jabatan : undefined)
        : body.jabatan,
      unitKerja: !isAdminOrSuper
        ? callerPeg?.unitKerja || req.user?.unitKerja || body.unitKerja
        : (body.unitKerja ?? req.user?.unitKerja),
      status: 'MENUNGGU',
      disetujuiOleh: undefined,
      disetujuiPada: undefined,
      catatanPenolakan: undefined,
    });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'APPROVAL')
  @Patch(':id')
  updateCuti(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.cutiService.update(id, body);
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'APPROVAL')
  @Delete(':id')
  deleteCuti(@Param('id') id: string) {
    return this.cutiService.delete(id);
  }
}
