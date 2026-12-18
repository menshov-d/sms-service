/**
 * Mock SMPP session for testing.
 * Simulates SMPP protocol behavior without real connections.
 */
export class MockSmppSession {
  private handlers: Record<string, Array<(...args: any[]) => void>> = {};
  private bindResolve?: (pdu: any) => void;
  private submitResolve?: (pdu: any) => void;
  private shouldFailBind = false;
  private shouldFailSubmit = false;
  private messageId = 'mock-msg-id-123';
  private connectDelay = 0;
  private bindDelay = 0;
  private submitDelay = 0;

  on(event: string, handler: (...args: any[]) => void): void {
    if (!this.handlers[event]) {
      this.handlers[event] = [];
    }
    this.handlers[event].push(handler);
  }

  emit(event: string, ...args: any[]): void {
    const handlers = this.handlers[event] || [];
    handlers.forEach((h) => h(...args));
  }

  simulateConnect(): void {
    this.emit('connect');
  }

  simulateError(err: Error): void {
    this.emit('error', err);
  }

  simulateClose(): void {
    this.emit('close');
  }

  bind_transceiver(params: any, callback: (pdu: any) => void): void {
    if (this.shouldFailBind) {
      callback({ command_status: -1 });
      return;
    }

    if (this.bindDelay > 0) {
      setTimeout(() => {
        callback({ command_status: 0 });
      }, this.bindDelay);
    } else {
      callback({ command_status: 0 });
    }
  }

  submit_sm(params: any, callback: (pdu: any) => void): void {
    if (this.shouldFailSubmit) {
      callback({ command_status: -1 });
      return;
    }

    if (this.submitDelay > 0) {
      setTimeout(() => {
        callback({ command_status: 0, message_id: this.messageId });
      }, this.submitDelay);
    } else {
      callback({ command_status: 0, message_id: this.messageId });
    }
  }

  close(): void {
    this.emit('close');
  }

  // Fluent-сеттеры для настройки теста
  withFailBind(): this {
    this.shouldFailBind = true;
    return this;
  }

  withFailSubmit(): this {
    this.shouldFailSubmit = true;
    return this;
  }

  withMessageId(id: string): this {
    this.messageId = id;
    return this;
  }

  withBindDelay(ms: number): this {
    this.bindDelay = ms;
    return this;
  }

  withSubmitDelay(ms: number): this {
    this.submitDelay = ms;
    return this;
  }
}

/**
 * Создаёт мокаемую SMPP-сессию для тестов.
 * Возвращает сессию для дальнейшей настройки.
 */
export function createMockSession(): MockSmppSession {
  return new MockSmppSession();
}
