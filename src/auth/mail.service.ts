import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private transporter;

  constructor(private configService: ConfigService) {
    this.transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: this.configService.get('MAIL_USER'),
        pass: this.configService.get('MAIL_PASS'),
      },
    });
  }

  async sendResetCode(email: string, code: string) {
    await this.transporter.sendMail({
      from: `"LingoWave" <${this.configService.get('MAIL_USER')}>`,
      to: email,
      subject: 'LingoWave - Password Reset Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 400px; margin: auto;">
          <h2 style="color: #6C3EF4;">LingoWave 🌊</h2>
          <p>Your password reset code is:</p>
          <h1 style="letter-spacing: 8px; color: #6C3EF4;">${code}</h1>
          <p>This code expires in <b>15 minutes</b>.</p>
          <p>If you didn't request this, ignore this email.</p>
        </div>
      `,
    });
  }
}