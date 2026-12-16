import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { type NextFunction, type Request, type Response } from 'express';
import { AppModule } from './app.module';
import { resolveTrustProxySetting } from './common/proxy-config.util';
import { assertJwtSecretConfigured } from './modules/auth/crypto.util';
import { assertDefaultCredentialsRotated } from './modules/auth/default-credentials.util';
import { PrismaService } from './prisma.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  assertJwtSecretConfigured();
  const trustProxyHops = resolveTrustProxySetting(process.env.TRUST_PROXY);
  if (trustProxyHops !== false) {
    app.set('trust proxy', trustProxyHops);
  }
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=()',
    );
    next();
  });
  app.useBodyParser('json', { limit: '5mb' });
  app.useBodyParser('urlencoded', { limit: '5mb', extended: true });
  const allowedOrigins = (
    process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });
  app.setGlobalPrefix('api');

  await app.init();
  if (process.env.NODE_ENV === 'production') {
    await assertDefaultCredentialsRotated(app.get(PrismaService).pegawai);
  }

  const port = Number(process.env.PORT || process.env.npm_config_port || 3001);
  await app.listen(port, '0.0.0.0');
  console.log(`Backend NestJS berjalan di: http://localhost:${port}/api`);
}
void bootstrap();
