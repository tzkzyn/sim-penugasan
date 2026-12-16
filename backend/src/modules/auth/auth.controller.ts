import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { type CookieOptions, type Request, type Response } from 'express';
import { type AuthenticatedRequest } from './auth.guard';
import { AuthService } from './auth.service';
import { verifyJwt } from './crypto.util';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

const AUTH_COOKIE_NAME = 'sim_penugasan_token';
const getAuthCookieOptions = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/api',
  maxAge: 8 * 60 * 60 * 1000,
});

const extractAuthTokenFromRequest = (req: Request): string | null => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    if (part.slice(0, eqIdx).trim() === AUTH_COOKIE_NAME) {
      const rawVal = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return null;
};

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Get('captcha')
  captcha() {
    return this.authService.createCaptcha();
  }

  @Public()
  @Post('login')
  async login(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body()
    body: {
      identifier?: string;
      username?: string;
      email?: string;
      password?: string;
      captchaId?: string;
      captchaAnswer?: string;
    },
  ) {
    if (!this.authService.verifyCaptcha(body.captchaId, body.captchaAnswer)) {
      throw new UnauthorizedException(
        'Kode CAPTCHA tidak valid atau sudah kedaluwarsa. Silakan coba lagi.',
      );
    }
    const identifier = body.identifier || body.username || body.email || '';
    const clientIp = (req.ip || req.socket?.remoteAddress || 'unknown').trim();
    const result = await this.authService.login(
      identifier,
      body.password || '',
      clientIp,
    );
    const { token, ...payload } = result;
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    return payload;
  }

  @Get('me')
  async me(@Req() req: AuthenticatedRequest) {
    const userId = req.user?.sub;
    if (!userId) {
      throw new UnauthorizedException('Sesi tidak valid.');
    }
    return { user: await this.authService.getSessionUser(userId) };
  }

  @Post('change-credentials')
  async changeCredentials(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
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
    const { token, ...payload } = await this.authService.changeCredentials(
      userId,
      body,
    );
    if (token) {
      res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    }
    return payload;
  }

  @Public()
  @Post('logout')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = extractAuthTokenFromRequest(req);
    if (token) {
      const payload = verifyJwt(token);
      if (payload?.sub) {
        await this.authService.revokeSession?.(payload.sub);
      }
    }
    const { maxAge: _ignored, ...clearOptions } = getAuthCookieOptions();
    void _ignored;
    res.clearCookie(AUTH_COOKIE_NAME, clearOptions);
    return { success: true, message: 'Logout berhasil.' };
  }
}
