import { Controller, Post, Body } from '@nestjs/common';
import { AuthService } from './auth.service';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('signup')
  signup(@Body() dto: SignupDto) {
    return this.authService.signup(dto);
  }

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('forgot-password')
forgotPassword(@Body() body: { email: string }) {
  return this.authService.forgotPassword(body.email);
}

@Post('reset-password')
resetPassword(@Body() body: { email: string; code: string; newPassword: string }) {
  return this.authService.resetPassword(body.email, body.code, body.newPassword);
}

@Post('google')
googleAuth(@Body() body: { email: string; name: string; googleId: string }) {
  return this.authService.googleAuth(body);
}
}