import smpp from 'smpp';
import { SmsResult } from '../types';
import { config } from '../config';
import { logger } from '../shared/logger';

/** Таймаут на одну операцию submit_sm (мс). */
const SUBMIT_TIMEOUT_MS = 15000;

/** Интервал keep-alive (enquire_link) для поддержания сессии (мс). */
const KEEPALIVE_INTERVAL_MS = 30000;

/** Символы GSM-7 basic charset (упрощённо: только ASCII). */
const GSM7_REGEX = /^[\x00-\x7F]*$/;

/**
 * Вычисляет количество SMS-сегментов.
 * GSM-7: 160 символов в одном сегменте, 153 — в многочастном.
 * UCS-2 (кириллица и др.): 70 символов, 67 — в многочастном.
 */
export function calculateSmsCount(content: string): number {
  const isGsm7 = GSM7_REGEX.test(content);
  const single = isGsm7 ? 160 : 70;
  const multi = isGsm7 ? 153 : 67;
  if (content.length <= single) return 1;
  return Math.ceil(content.length / multi);
}

/**
 * SMPP-клиент с переиспользованием одной transceiver-сессии.
 * Открывает соединение и bind по требованию, поддерживает сессию периодическим
 * enquire_link и восстанавливает её после ошибок/разрыва.
 */
class SmppClient {
  private session: smpp.Session | null = null;
  private connecting: Promise<smpp.Session> | null = null;
  private keepAliveTimer: NodeJS.Timeout | null = null;

  private createSession(): Promise<smpp.Session> {
    return new Promise<smpp.Session>((resolve, reject) => {
      const session = new smpp.Session({
        host: config.smppHost,
        port: config.smppPort,
      });

      const cleanup = (): void => {
        session.removeListener('error', onError);
        session.removeListener('close', onClose);
      };
      const onError = (err: Error): void => {
        cleanup();
        session.close();
        reject(err);
      };
      const onClose = (): void => {
        cleanup();
        reject(new Error('SMPP session closed before bind'));
      };

      session.once('error', onError);
      session.once('close', onClose);

      session.on('connect', () => {
        session.bind_transceiver(
          {
            system_id: config.login,
            password: config.password,
            addr_ton: 1,
            addr_npi: 1,
            source_ton: 5,
            source_npi: 0,
          },
          (pdu) => {
            if (pdu.command_status !== 0) {
              cleanup();
              session.close();
              reject(new Error(`Bind error: ${pdu.command_status}`));
              return;
            }
            cleanup();
            this.attachHandlers(session);
            resolve(session);
          }
        );
      });
    });
  }

  private attachHandlers(session: smpp.Session): void {
    session.on('close', () => this.handleSessionDown(session));
    session.on('error', (err: Error) => {
      logger.error('SMPP session error', { error: err.message });
      this.handleSessionDown(session);
    });
    session.on('deliver_sm', (pdu) => {
      logger.info('Deliver SM', {
        messageId: pdu.message_id,
        status: pdu.command_status,
      });
      // По спецификации SMPP ESME обязан подтвердить приём deliver_sm.
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (session as any).deliver_sm_resp?.({ message_id: pdu.message_id });
      } catch (err) {
        logger.warn('Не удалось отправить deliver_sm_resp', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    });

    this.startKeepAlive(session);
  }

  /** Периодический enquire_link, чтобы вовремя заметить «мёртвое» соединение. */
  private startKeepAlive(session: smpp.Session): void {
    this.stopKeepAlive();
    this.keepAliveTimer = setInterval(() => {
      try {
        session.enquire_link({}, (pdu) => {
          if (pdu.command_status !== 0) {
            logger.warn('enquire_link вернул ошибку, сбрасываю сессию', {
              status: pdu.command_status,
            });
            this.handleSessionDown(session);
            session.close();
          }
        });
      } catch (err) {
        logger.warn('Не удалось отправить enquire_link', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }, KEEPALIVE_INTERVAL_MS);
    // Не держим процесс живым из-за таймера.
    this.keepAliveTimer.unref?.();
  }

  private stopKeepAlive(): void {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  /** Сбросить состояние при разрыве/ошибке сессии. */
  private handleSessionDown(session: smpp.Session): void {
    if (this.session === session) {
      this.session = null;
      this.stopKeepAlive();
    }
  }

  private async getSession(): Promise<smpp.Session> {
    if (this.session) return this.session;
    if (!this.connecting) {
      this.connecting = this.createSession()
        .then((session) => {
          this.session = session;
          return session;
        })
        .finally(() => {
          this.connecting = null;
        });
    }
    return this.connecting;
  }

  /** Отправить SMS. Возвращает результат, не выбрасывая исключений. */
  async send(phone: string, content: string): Promise<SmsResult> {
    let session: smpp.Session;
    try {
      session = await this.getSession();
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }

    return new Promise<SmsResult>((resolve) => {
      let done = false;
      const finish = (result: SmsResult): void => {
        if (done) return;
        done = true;
        clearTimeout(timeoutId);
        resolve(result);
      };
      const timeoutId = setTimeout(
        () => finish({ success: false, error: 'Timeout: submit_sm' }),
        SUBMIT_TIMEOUT_MS
      );

      try {
        session.submit_sm(
          {
            source_addr_ton: 5,
            source_addr_npi: 0,
            dest_addr_ton: 1,
            dest_addr_npi: 1,
            registered_delivery: 1,
            source_addr: config.alphaname,
            destination_addr: phone,
            short_message: content,
          },
          (pdu) => {
            if (pdu.command_status === 0) {
              finish({
                success: true,
                messageId: pdu.message_id,
                smscount: calculateSmsCount(content),
              });
            } else {
              finish({
                success: false,
                error: `Submit error: ${pdu.command_status}`,
              });
            }
          }
        );
      } catch (err) {
        // Сбрасываем сессию при ошибке отправки, чтобы восстановить соединение.
        this.handleSessionDown(session);
        finish({
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    });
  }

  /** Закрыть сессию. */
  async close(): Promise<void> {
    this.stopKeepAlive();
    if (this.session) {
      const session = this.session;
      this.session = null;
      session.close();
    }
  }
}

const smppClient = new SmppClient();

/** Отправить SMS через SMPP. */
export function sendSms(phone: string, content: string): Promise<SmsResult> {
  return smppClient.send(phone, content);
}

/** Псевдоним для обратной совместимости. */
export function sendSmsDirect(phone: string, content: string): Promise<SmsResult> {
  return smppClient.send(phone, content);
}

/** Закрыть SMPP-соединение (при остановке приложения). */
export function closeSmppClient(): Promise<void> {
  return smppClient.close();
}
