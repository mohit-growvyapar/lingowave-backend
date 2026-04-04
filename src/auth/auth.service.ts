import { Injectable, ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';
import * as bcrypt from 'bcrypt';
import { MailService } from './mail.service';


@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
      private mailService: MailService,
  ) {}

  async signup(dto: SignupDto) {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) throw new ConflictException('Email already registered');

    const hashed = await bcrypt.hash(dto.password, 10);
    const user = await this.usersService.create({
      email: dto.email,
      password: hashed,
      name: dto.name,
    });

    const token = this.jwtService.sign({ sub: user.id, email: user.email });
    return { token, user: { id: user.id, email: user.email, name: user.name } };
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const match = await bcrypt.compare(dto.password, user.password);
    if (!match) throw new UnauthorizedException('Invalid credentials');

    const token = this.jwtService.sign({ sub: user.id, email: user.email });
    return { token, user: { id: user.id, email: user.email, name: user.name } };
  }

  async forgotPassword(email: string) {
  const user = await this.usersService.findByEmail(email);
  if (!user) return { message: 'If this email exists, a code has been sent.' };

  const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit code
  const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  await this.usersService.update(user.id, {
    resetCode: code,
    resetCodeExpiry: expiry,
  });

  await this.mailService.sendResetCode(email, code);
  return { message: 'If this email exists, a code has been sent.' };
}

async resetPassword(email: string, code: string, newPassword: string) {
  const user = await this.usersService.findByEmail(email);
  if (!user || user.resetCode !== code) {
    throw new UnauthorizedException('Invalid or expired code');
  }

  if (!user.resetCodeExpiry || new Date() > user.resetCodeExpiry) {
    throw new UnauthorizedException('Code has expired');
  }

  const hashed = await bcrypt.hash(newPassword, 10);
  await this.usersService.update(user.id, {
  password: hashed,
  resetCode: undefined,
  resetCodeExpiry: undefined,
});

  return { message: 'Password reset successful' };
}

async googleAuth(googleUser: { email: string; name: string; googleId: string }) {
  // Check if user exists
  let user = await this.usersService.findByEmail(googleUser.email);

  if (!user) {
    // Create new user without password
    user = await this.usersService.create({
      email: googleUser.email,
      name: googleUser.name,
      password: await bcrypt.hash(googleUser.googleId, 10),
    });
  }

  const token = this.jwtService.sign({ sub: user.id, email: user.email });
  return { token, user: { id: user.id, email: user.email, name: user.name } };
}

}