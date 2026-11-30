import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { type NotifikasiEntity } from '../../prisma.service';
import { type AuthenticatedRequest } from '../auth/auth.guard';
import { NotifikasiService } from './notifikasi.service';

const normalizeCallerRole = (rawRole?: string): string => {
  const upper = (rawRole || 'USER').trim().toUpperCase();
  return upper === 'PEGAWAI' ? 'USER' : upper;
};

const resolveAllowedTargetRole = (
  req: AuthenticatedRequest,
  requestedRole?: string,
): string => {
  const userRole = normalizeCallerRole(req.user?.role);
  if (userRole === 'SUPER_ADMIN' && requestedRole?.trim()) {
    return normalizeCallerRole(requestedRole);
  }
  return userRole;
};

@Controller('notifikasi')
export class NotifikasiController {
  constructor(private readonly notifikasiService: NotifikasiService) {}

  @Get()
  getNotifikasi(
    @Req() req: AuthenticatedRequest,
    @Query('role') role?: string,
  ) {
    return this.notifikasiService.findAll(resolveAllowedTargetRole(req, role));
  }

  @Post()
  createNotifikasi(
    @Req() req: AuthenticatedRequest,
    @Body() body: Partial<NotifikasiEntity>,
  ) {
    const targetRole = resolveAllowedTargetRole(req, body.targetRole);
    return this.notifikasiService.create({ ...body, targetRole });
  }

  @Patch('mark-all-read')
  markAllRead(@Req() req: AuthenticatedRequest, @Query('role') role?: string) {
    return this.notifikasiService.markAllRead(
      resolveAllowedTargetRole(req, role),
    );
  }

  @Patch(':id')
  updateNotifikasi(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { unread?: boolean },
  ) {
    const userRole = normalizeCallerRole(req.user?.role);
    return this.notifikasiService.updateReadStatus(
      id,
      body.unread,
      userRole === 'SUPER_ADMIN' ? undefined : userRole,
    );
  }

  @Delete(':id')
  deleteNotifikasi(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const userRole = normalizeCallerRole(req.user?.role);
    return this.notifikasiService.delete(
      id,
      userRole === 'SUPER_ADMIN' ? undefined : userRole,
    );
  }

  @Delete()
  clearAll(@Req() req: AuthenticatedRequest, @Query('role') role?: string) {
    return this.notifikasiService.clearAll(resolveAllowedTargetRole(req, role));
  }
}
