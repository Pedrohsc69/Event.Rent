import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  configureApp(app, config.getOrThrow<string>('FRONTEND_URL'));
  app.enableShutdownHooks();
  await app.listen(config.getOrThrow<number>('PORT'), '127.0.0.1');
}

void bootstrap();
