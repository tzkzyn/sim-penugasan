import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Request } from 'express';
import { PrismaService } from '../../prisma.service';
import { IS_PUBLIC_KEY } from './auth.controller';
import { type AuthTokenPayload, verifyJwt } from './crypto.util';

const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

const extractCookieValue = (
  cookieHeader: string | undefined,
  cookieName: string,
): string | null => {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === cookieName) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return null;
};

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    // Izinkan health check root (/api)
    if (req.path === '/api' || req.path === '/') {
      return true;
    }

    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : null;
    const cookieToken = extractCookieValue(
      req.headers.cookie,
      'sim_penugasan_token',
    );
    const token = bearerToken || cookieToken;
    if (!token) {
      throw new UnauthorizedException(
        'Sesi tidak valid. Silakan login kembali.',
      );
    }
    const payload = verifyJwt(token);
    if (!payload) {
      throw new UnauthorizedException(
        'Token kedaluwarsa atau tidak valid. Silakan login kembali.',
      );
    }

    let liveRole = (payload.role || 'PEGAWAI').toUpperCase();
    let liveNama = payload.nama;
    let liveVersion = payload.tokenVersion ?? 1;

    const livePegawai = await this.prisma.pegawai.findUnique({
      where: { id: payload.sub },
    });
    if (!livePegawai) {
      throw new UnauthorizedException(
        'Akun tidak ditemukan atau sesi telah dicabut. Silakan login kembali.',
      );
    }
    liveRole = String(livePegawai.role || '').trim().toUpperCase();
    if (liveRole !== 'ADMIN' && liveRole !== 'SUPER_ADMIN') {
      throw new UnauthorizedException(
        'Akses login akun ini telah dicabut. Silakan hubungi Super Admin.',
      );
    }
    liveVersion = livePegawai.tokenVersion ?? 1;
    const tokenVersion = payload.tokenVersion ?? 1;
    if (tokenVersion !== liveVersion) {
      throw new UnauthorizedException(
        'Sesi Anda telah berakhir karena kata sandi atau hak akses diubah. Silakan login kembali.',
      );
    }
    liveNama = livePegawai.nama;

    req.user = {
      ...payload,
      role: liveRole,
      nama: liveNama,
      tokenVersion: liveVersion,
    };

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredRoles && requiredRoles.length > 0) {
      if (!requiredRoles.includes(liveRole)) {
        throw new ForbiddenException(
          'Anda tidak memiliki hak akses untuk melakukan tindakan ini.',
        );
      }
    }

    return true;
  }
}
