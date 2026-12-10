import Validator from '../../src/shared/validator';

describe('Validator', () => {
  describe('sendSms', () => {
    it('должен валидировать корректный номер и контент', () => {
      const result = Validator.sendSms({ phone: '+79991234567', content: 'Привет' });
      expect(result.success).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('должен принимать номер без префикса +', () => {
      const result = Validator.sendSms({ phone: '79991234567', content: 'Привет' });
      expect(result.success).toBe(true);
    });

    it('должен принимать номер с пробелами и дефисами', () => {
      const result = Validator.sendSms({ phone: '+7 999-123-45-67', content: 'Привет' });
      expect(result.success).toBe(true);
    });

    it('должен принимать номер со скобками', () => {
      const result = Validator.sendSms({ phone: '+7 (999) 123-45-67', content: 'Привет' });
      expect(result.success).toBe(true);
    });

    it('должен отклонять неверный формат номера в templateSms', () => {
      const result = Validator.templateSms({
        phone: 'abc',
        templateKey: 'welcome',
        params: { name: 'Алиса' },
      });
      expect(result.success).toBe(false);
      expect(result.errors).toContainEqual(expect.objectContaining({ field: 'phone' }));
    });

    it('должен отклонять отсутствующий номер', () => {
      const result = Validator.sendSms({ content: 'Привет' });
      expect(result.success).toBe(false);
      expect(result.errors).toContainEqual(expect.objectContaining({ field: 'phone' }));
    });

    it('должен отклонять неверный формат номера', () => {
      const result = Validator.sendSms({ phone: 'abc', content: 'Привет' });
      expect(result.success).toBe(false);
      expect(result.errors).toContainEqual(expect.objectContaining({ field: 'phone' }));
    });

    it('должен отклонять слишком короткий номер', () => {
      const result = Validator.sendSms({ phone: '+123', content: 'Привет' });
      expect(result.success).toBe(false);
    });

    it('должен отклонять слишком длинный номер', () => {
      const result = Validator.sendSms({ phone: '+1234567890123456', content: 'Привет' });
      expect(result.success).toBe(false);
    });

    it('должен отклонять отсутствующий контент', () => {
      const result = Validator.sendSms({ phone: '+79991234567' });
      expect(result.success).toBe(false);
      expect(result.errors).toContainEqual(expect.objectContaining({ field: 'content' }));
    });

    it('должен отклонять контент длиннее 1000 символов', () => {
      const result = Validator.sendSms({
        phone: '+79991234567',
        content: 'a'.repeat(1001),
      });
      expect(result.success).toBe(false);
      expect(result.errors).toContainEqual(expect.objectContaining({ field: 'content' }));
    });

    it('должен принимать контент ровно 1000 символов', () => {
      const result = Validator.sendSms({
        phone: '+79991234567',
        content: 'a'.repeat(1000),
      });
      expect(result.success).toBe(true);
    });

    it('должен отклонять номер не строкой', () => {
      const result = Validator.sendSms({ phone: 123, content: 'Привет' });
      expect(result.success).toBe(false);
    });

    it('должен отклонять контент не строкой', () => {
      const result = Validator.sendSms({ phone: '+79991234567', content: 123 });
      expect(result.success).toBe(false);
    });
  });

  describe('templateSms', () => {
    it('должен валидировать корректный запрос по шаблону', () => {
      const result = Validator.templateSms({
        phone: '+79991234567',
        templateKey: 'welcome',
        params: { name: 'Алиса' },
      });
      expect(result.success).toBe(true);
    });

    it('должен отклонять отсутствующий номер', () => {
      const result = Validator.templateSms({
        templateKey: 'welcome',
        params: { name: 'Алиса' },
      });
      expect(result.success).toBe(false);
    });

    it('должен отклонять отсутствующий templateKey', () => {
      const result = Validator.templateSms({
        phone: '+79991234567',
        params: { name: 'Алиса' },
      });
      expect(result.success).toBe(false);
    });

    it('должен отклонять отсутствующие params', () => {
      const result = Validator.templateSms({
        phone: '+79991234567',
        templateKey: 'welcome',
      });
      expect(result.success).toBe(false);
    });

    it('должен отклонять params как массив', () => {
      const result = Validator.templateSms({
        phone: '+79991234567',
        templateKey: 'welcome',
        params: ['name'],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('template', () => {
    it('должен валидировать корректные данные шаблона', () => {
      const result = Validator.template({
        key: 'welcome_msg',
        body: 'Привет {name}, добро пожаловать!',
      });
      expect(result.success).toBe(true);
    });

    it('должен отклонять отсутствующий key', () => {
      const result = Validator.template({ body: 'Привет' });
      expect(result.success).toBe(false);
    });

    it('должен отклонять некорректный key с спецсимволами', () => {
      const result = Validator.template({ key: 'hello world!', body: 'Тест' });
      expect(result.success).toBe(false);
    });

    it('должен принимать key с подчёркиваниями и дефисами', () => {
      const result = Validator.template({ key: 'hello-world_v2', body: 'Тест' });
      expect(result.success).toBe(true);
    });

    it('должен отклонять отсутствующий body', () => {
      const result = Validator.template({ key: 'test' });
      expect(result.success).toBe(false);
    });

    it('должен отклонять body длиннее 1000 символов', () => {
      const result = Validator.template({
        key: 'test',
        body: 'a'.repeat(1001),
      });
      expect(result.success).toBe(false);
    });

    it('должен принимать флаг active', () => {
      const result = Validator.template({
        key: 'test',
        body: 'Привет',
        active: false,
      });
      expect(result.success).toBe(true);
    });
  });
});
