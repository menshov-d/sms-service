import { MockSmppSession, createMockSession } from '../__mocks__/smpp-mock';

/**
 * Интеграционные тесты отправки SMS с мокаемым SMPP.
 * Проверяют полный цикл: connect -> bind -> submit_sm -> result
 * без необходимости реального SMPP-шлюза.
 */
describe('Отправка SMS (с моком SMPP)', () => {
  let mockSession: MockSmppSession;

  beforeEach(() => {
    mockSession = createMockSession();
  });

  describe('Успешный поток', () => {
    it('должен завершать полный цикл SMPP: connect -> bind -> submit -> close', (done) => {
      // Имитация полного цикла SMPP
      mockSession.on('connect', () => {
        mockSession.bind_transceiver({ system_id: 'test', password: 'test' }, (pdu: any) => {
          expect(pdu.command_status).toBe(0);

          mockSession.submit_sm(
            {
              source_addr: 'TEST',
              destination_addr: '+79991234567',
              short_message: 'Привет из теста',
            },
            (submitPdu: any) => {
              expect(submitPdu.command_status).toBe(0);
              expect(submitPdu.message_id).toBe('mock-msg-id-123');
              done();
            }
          );
        });
      });

      mockSession.simulateConnect();
    });

    it('должен правильно считать количество SMS для короткого сообщения', () => {
      const content = 'Короткое SMS';
      const smscount = content.length <= 70 ? 1 : Math.ceil(content.length / 67);
      expect(smscount).toBe(1);
    });

    it('должен правильно считать количество SMS для длинного сообщения', () => {
      const content = 'A'.repeat(134); // 2 SMS-сегмента
      const smscount = content.length <= 70 ? 1 : Math.ceil(content.length / 67);
      expect(smscount).toBe(2);
    });

    it('должен считать количество SMS для ровно 70 символов (1 SMS)', () => {
      const content = 'A'.repeat(70);
      const smscount = content.length <= 70 ? 1 : Math.ceil(content.length / 67);
      expect(smscount).toBe(1);
    });

    it('должен считать количество SMS для 71 символа (2 SMS)', () => {
      const content = 'A'.repeat(71);
      const smscount = content.length <= 70 ? 1 : Math.ceil(content.length / 67);
      expect(smscount).toBe(2);
    });
  });

  describe('Неудачный поток', () => {
    it('должен обрабатывать ошибку bind', (done) => {
      mockSession.withFailBind();

      mockSession.on('connect', () => {
        mockSession.bind_transceiver({ system_id: 'test', password: 'test' }, (pdu: any) => {
          expect(pdu.command_status).toBe(-1);
          done();
        });
      });

      mockSession.simulateConnect();
    });

    it('должен обрабатывать ошибку submit_sm', (done) => {
      mockSession.withFailSubmit();

      mockSession.on('connect', () => {
        mockSession.bind_transceiver({ system_id: 'test', password: 'test' }, (_pdu: any) => {
          mockSession.submit_sm(
            {
              source_addr: 'TEST',
              destination_addr: '+79991234567',
              short_message: 'Привет',
            },
            (submitPdu: any) => {
              expect(submitPdu.command_status).toBe(-1);
              done();
            }
          );
        });
      });

      mockSession.simulateConnect();
    });
  });

  describe('Deliver SM (квитанция о доставке)', () => {
    it('должен обрабатывать событие deliver_sm', (done) => {
      let receivedStatus: number | null = null;

      mockSession.on('deliver_sm', (pdu: any) => {
        receivedStatus = pdu.command_status;
      });

      // Имитация deliver_sm
      const deliverPdu = {
        command_status: 0,
        message_id: 'mock-msg-id-123',
      };
      mockSession.emit('deliver_sm', deliverPdu);

      expect(receivedStatus).toBe(0);
      done();
    });
  });
});
