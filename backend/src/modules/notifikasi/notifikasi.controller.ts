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
import { type NotifikasiEntity } from '../../prisma.service';
import { type AuthenticatedRequest, Roles } from '../auth/auth.guard';
import { NotifikasiService } from './notifikasi.service';

const normalizeCallerRole = (rawRole?: string): string => {
  const upper = (rawRole || 'USER').trim().toUpperCase();
  return upper === 'PEGAWAI' ? 'USER' : upper;
};

const resolveCallerRole = (req: AuthenticatedRequest): string =>
  normalizeCallerRole(req.user?.role);

@Controller('notifikasi')
export class NotifikasiController {
  constructor(private readonly notifikasiService: NotifikasiService) {}

  @Get()
  getNotifikasi(@Req() req: AuthenticatedRequest) {
    return this.notifikasiService.findAll(resolveCallerRole(req), req.user?.sub);
  }

  @Roles('SUPER_ADMIN', 'ADMIN')
  @Post()
  createNotifikasi(
    @Req() req: AuthenticatedRequest,
    @Body() body: Partial<NotifikasiEntity>,
  ) {
    const targetRole = resolveCallerRole(req);
    return this.notifikasiService.create({ ...body, targetRole });
  }

  @Patch('mark-all-read')
  markAllRead(@Req() req: AuthenticatedRequest) {
    return this.notifikasiService.markAllRead(resolveCallerRole(req), req.user?.sub);
  }

  @Patch(':id')
  updateNotifikasi(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { unread?: boolean },
  ) {
    const userRole = resolveCallerRole(req);
    return this.notifikasiService.updateReadStatus(id, body.unread, userRole, req.user?.sub);
  }

  @Delete(':id')
  deleteNotifikasi(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const userRole = resolveCallerRole(req);
    return this.notifikasiService.delete(id, userRole, req.user?.sub);
  }

  @Delete()
  clearAll(@Req() req: AuthenticatedRequest) {
    return this.notifikasiService.clearAll(resolveCallerRole(req), req.user?.sub);
  }
}
