import { ValidationError, ValidationResult } from '../types';

/**
 * Простой валидатор на основе схем.
 * Каждая схема — функция, принимающая данные и возвращающая результат валидации.
 */
class Validator {
  private static readonly PHONE_REGEX = /^\+?[0-9]{7,15}$/;

  /** Убирает разделители из номера телефона (пробелы, скобки, дефисы). */
  static normalizePhone(phone: string): string {
    return phone.replace(/[\s()\-]/g, '');
  }

  /** Проверка номера телефона. Возвращает ошибку или null. */
  private static validatePhone(value: unknown): ValidationError | null {
    if (value === undefined || value === null || value === '') {
      return { field: 'phone', message: 'Поле phone обязательно' };
    }
    if (typeof value !== 'string') {
      return { field: 'phone', message: 'phone должен быть строкой' };
    }
    if (!Validator.PHONE_REGEX.test(Validator.normalizePhone(value))) {
      return { field: 'phone', message: 'Неправильный формат номера телефона' };
    }
    return null;
  }

  /** Валидация входящего запроса на отправку SMS. */
  static sendSms(data: Record<string, unknown>): ValidationResult {
    const errors: ValidationError[] = [];

    const phoneError = this.validatePhone(data.phone);
    if (phoneError) errors.push(phoneError);

    if (data.content === undefined || data.content === null || data.content === '') {
      errors.push({ field: 'content', message: 'Поле content обязательно' });
    } else if (typeof data.content !== 'string') {
      errors.push({ field: 'content', message: 'content должен быть строкой' });
    } else if (data.content.length > 1000) {
      errors.push({
        field: 'content',
        message: 'content не должен превышать 1000 символов',
      });
    }

    return { success: errors.length === 0, errors };
  }

  /** Валидация отправки SMS по шаблону. */
  static templateSms(data: Record<string, unknown>): ValidationResult {
    const errors: ValidationError[] = [];

    const phoneError = this.validatePhone(data.phone);
    if (phoneError) errors.push(phoneError);

    if (data.templateKey === undefined || data.templateKey === null || data.templateKey === '') {
      errors.push({ field: 'templateKey', message: 'Поле templateKey обязательно' });
    } else if (typeof data.templateKey !== 'string') {
      errors.push({ field: 'templateKey', message: 'templateKey должен быть строкой' });
    }

    if (data.params === undefined || data.params === null) {
      errors.push({ field: 'params', message: 'Поле params обязательно' });
    } else if (typeof data.params !== 'object' || Array.isArray(data.params)) {
      errors.push({ field: 'params', message: 'params должен быть объектом' });
    }

    return { success: errors.length === 0, errors };
  }

  /** Валидация шаблона при создании/обновлении. */
  static template(data: Record<string, unknown>): ValidationResult {
    const errors: ValidationError[] = [];

    if (data.key === undefined || data.key === null || data.key === '') {
      errors.push({ field: 'key', message: 'Поле key обязательно' });
    } else if (typeof data.key !== 'string') {
      errors.push({ field: 'key', message: 'key должен быть строкой' });
    } else if (!/^[a-zA-Z0-9_-]+$/.test(data.key)) {
      errors.push({
        field: 'key',
        message: 'key может содержать только буквы, цифры, дефис и подчёркивание',
      });
    }

    if (data.body === undefined || data.body === null || data.body === '') {
      errors.push({ field: 'body', message: 'Поле body обязательно' });
    } else if (typeof data.body !== 'string') {
      errors.push({ field: 'body', message: 'body должен быть строкой' });
    } else if (data.body.length > 1000) {
      errors.push({ field: 'body', message: 'body не должен превышать 1000 символов' });
    }

    return { success: errors.length === 0, errors };
  }
}

export default Validator;
