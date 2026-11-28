import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../config/configuration';
import { DomainException } from '../../common/exceptions/domain.exception';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  private get apiUrl(): string {
    return this.config.get('EMAIL_API_URL', { infer: true }).trim();
  }

  async send(message: MailMessage): Promise<void> {
    const url = this.apiUrl;
    if (!url) {
      this.logger.warn(
        `[DEV MAIL] to=${message.to} subject="${message.subject}" (email API not configured; not sent)`,
      );
      if (process.env.NODE_ENV !== 'production') {
        this.logger.debug(
          message.html
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim(),
        );
      }
      return;
    }

    const token = this.config.get('EMAIL_API_TOKEN', { infer: true }).trim();
    const timeoutMs = this.config.get('EMAIL_TIMEOUT_MS', { infer: true });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          to: message.to,
          subject: message.subject,
          html: message.html,
          text:
            message.text ??
            message.html
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim(),
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new DomainException(
          'EMAIL_DELIVERY_FAILED',
          `Email provider responded with status ${response.status}`,
          HttpStatus.BAD_GATEWAY,
        );
      }
    } catch (error) {
      if (error instanceof DomainException) throw error;
      const reason = error instanceof Error ? error.message : 'unknown error';
      throw new DomainException(
        'EMAIL_DELIVERY_FAILED',
        `Email delivery failed: ${reason}`,
        HttpStatus.BAD_GATEWAY,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
