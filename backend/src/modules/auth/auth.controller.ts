import {
  Body,
  Controller,
  Post,
  Req,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { type Request } from 'express';
import { type AuthenticatedRequest } from './auth.guard';
import { AuthService } from './auth.service';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(
    @Req() req: Request,
    @Body()
    body: {
      identifier?: string;
      username?: string;
      email?: string;
      password?: string;
    },
  ) {
    const identifier = body.identifier || body.username || body.email || '';
    const clientIp = (req.ip || req.socket?.remoteAddress || 'unknown').trim();
    return this.authService.login(identifier, body.password || '', clientIp);
  }

  @Post('change-credentials')
  changeCredentials(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      username?: string;
      currentPassword?: string;
      newPassword?: string;
    },
  ) {
    const userId = req.user?.sub;
    if (!userId) {
      throw new UnauthorizedException('Sesi tidak valid.');
    }
    return this.authService.changeCredentials(userId, body);
  }
}
