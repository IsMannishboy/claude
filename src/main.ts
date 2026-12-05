import 'reflect-metadata';
import express from 'express';
import payload from 'payload';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { sessionMiddleware } from './redis/session';
import config from './payload/payload.config';

async function bootstrap() {
  const server = express();
  server.set('trust proxy', 1); // behind nginx

  // Payload (CMS + admin UI at /admin, REST/GraphQL at /api)
  await payload.init({
    secret: process.env.PAYLOAD_SECRET!,
    express: server,
    config,
  });

  // Nest app shares the same express instance
  const app = await NestFactory.create(AppModule, new ExpressAdapter(server));
  app.use(sessionMiddleware());
  app.setGlobalPrefix('v1', { exclude: ['health'] }); // /api is reserved by Payload
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}

bootstrap();
