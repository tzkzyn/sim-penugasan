import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AppService } from './app.service';
import {
  type AuthenticatedRequest,
  Roles,
} from './modules/auth/auth.guard';
import { PrismaService } from './prisma.service';

const AUDIT_EVENT_ACTIONS = new Set([
  'EXPORT_DATA',
  'DOWNLOAD_FILE',
  'DOWNLOAD_TEMPLATE',
]);

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Roles('SUPER_ADMIN')
  @Get('audit-log')
  getAuditLogs(@Query('limit') limit?: string) {
    return this.prisma.auditLog.findMany(Number(limit || 100));
  }

  @Roles('SUPER_ADMIN', 'ADMIN')
  @Post('audit-log/event')
  async recordAuditEvent(
    @Body() body: { action?: unknown; detail?: unknown },
    @Req() req: AuthenticatedRequest,
  ) {
    const action =
      typeof body?.action === 'string'
        ? body.action.trim().toUpperCase()
        : '';
    if (!AUDIT_EVENT_ACTIONS.has(action)) {
      throw new BadRequestException('Aksi audit tidak valid.');
    }
    const detail =
      typeof body?.detail === 'string'
        ? body.detail.trim().slice(0, 500)
        : undefined;
    await this.prisma.auditLog.record({
      actorId: req.user?.sub,
      actorNama: req.user?.nama,
      actorRole: req.user?.role,
      action,
      targetType: 'EXPORT',
      detail,
      ipAddress: (req.ip || req.socket?.remoteAddress || 'unknown').trim(),
    });
    return { success: true };
  }
}
