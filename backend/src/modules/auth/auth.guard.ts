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
import { IS_PUBLIC_KEY } from './auth.controller';
import { type AuthTokenPayload, verifyJwt } from './crypto.util';

const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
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
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException(
        'Sesi tidak valid. Silakan login kembali.',
      );
    }

    const token = authHeader.slice(7).trim();
    const payload = verifyJwt(token);
    if (!payload) {
      throw new UnauthorizedException(
        'Token kedaluwarsa atau tidak valid. Silakan login kembali.',
      );
    }

    req.user = payload;

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredRoles && requiredRoles.length > 0) {
      const userRole = (payload.role || 'USER').toUpperCase();
      if (!requiredRoles.includes(userRole)) {
        throw new ForbiddenException(
          'Anda tidak memiliki hak akses untuk melakukan tindakan ini.',
        );
      }
    }

    return true;
  }
}
