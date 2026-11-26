import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { type NextFunction, type Request, type Response } from 'express';
import { AppModule } from './app.module';
import { resolveTrustProxySetting } from './common/proxy-config.util';
import { assertJwtSecretConfigured } from './modules/auth/crypto.util';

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
    next();
  });
  app.useBodyParser('json', { limit: '20mb' });
  app.useBodyParser('urlencoded', { limit: '20mb', extended: true });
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

  const port = Number(process.env.PORT || process.env.npm_config_port || 3001);
  await app.listen(port, '0.0.0.0');
  console.log(`Backend NestJS berjalan di: http://localhost:${port}/api`);
}
void bootstrap();
