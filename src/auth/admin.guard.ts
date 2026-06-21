import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Protects admin-only endpoints (e.g. content seeding) with a shared secret
 * passed in the `x-admin-secret` header. Fails closed: if ADMIN_SECRET is not
 * configured, every request is rejected.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = this.configService.get<string>('ADMIN_SECRET');
    if (!secret) {
      throw new UnauthorizedException('Admin access is not configured');
    }

    const req = context.switchToHttp().getRequest();
    const provided = req.headers['x-admin-secret'];
    if (provided !== secret) {
      throw new UnauthorizedException('Invalid admin secret');
    }
    return true;
  }
}
