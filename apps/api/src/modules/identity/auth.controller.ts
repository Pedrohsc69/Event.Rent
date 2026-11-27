import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ChangePasswordDto, LoginDto, RegisterDto } from './identity.dto';
import { IdentityService } from './identity.service';
import { sessionCredentials } from './session.guard';
import { SessionService, publicSession } from './session.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly identity: IdentityService,
    private readonly sessions: SessionService,
  ) {}

  @Post('register')
  register(@Body() input: RegisterDto) {
    return this.identity.register(input);
  }

  @Post('login')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  login(@Body() input: LoginDto) {
    return this.sessions.login(input);
  }

  @Get('session')
  @Header('Cache-Control', 'no-store')
  async session(@Headers('authorization') authorization?: string) {
    const { access, refresh } = sessionCredentials(authorization);
    if (refresh) return this.sessions.refresh(refresh);
    if (!access) throw new UnauthorizedException();
    return publicSession(await this.sessions.readAccess(access));
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Headers('authorization') authorization?: string) {
    const { access, refresh } = sessionCredentials(authorization);
    return this.sessions.logout(access, refresh);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async changePassword(
    @Headers('authorization') authorization: string | undefined,
    @Body() input: ChangePasswordDto,
  ) {
    const { access } = sessionCredentials(authorization);
    if (!access) throw new UnauthorizedException();
    const session = await this.sessions.readAccess(access);
    await this.sessions.changePassword(session, input);
  }
}
