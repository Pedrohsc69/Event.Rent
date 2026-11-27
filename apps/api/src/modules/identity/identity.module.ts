import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { EmployeesController } from './employees.controller';
import { IdentityService } from './identity.service';
import { BusinessSessionGuard } from './session.guard';
import { SessionService } from './session.service';

const issuer = 'eventrent-api';
const audience = 'eventrent-workspace';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { algorithm: 'HS256', issuer, audience },
        verifyOptions: { algorithms: ['HS256'], issuer, audience },
      }),
    }),
  ],
  controllers: [AuthController, EmployeesController],
  providers: [IdentityService, SessionService, BusinessSessionGuard],
  exports: [SessionService, BusinessSessionGuard],
})
export class IdentityModule {}
