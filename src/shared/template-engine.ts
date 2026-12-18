import { TemplateEngineResult } from '../types';

/**
 * Движок подстановки параметров в шаблоны.
 * Формат шаблона: "Уважаемый {name}, ваша дата: {date}"
 */
class TemplateEngine {
  /**
   * Подставляет параметры в тело шаблона.
   * Возвращает результат с указанием, какие параметры отсутствуют.
   */
  static render(body: string, params: Record<string, string>): TemplateEngineResult {
    const missingParams: string[] = [];
    let content = body;
    // Ищем все плейсхолдеры вида {key}
    const placeholderRegex = /\{([^}]+)\}/g;
    let match: RegExpExecArray | null;
    while ((match = placeholderRegex.exec(body)) !== null) {
      const key = match[1];
      if (params[key] === undefined || params[key] === null) {
        missingParams.push(key);
      } else {
        content = content.replace(`{${key}}`, params[key]);
      }
    }
    if (missingParams.length > 0) {
      return {
        success: false,
        missingParams,
      };
    }
    return {
      success: true,
      content,
    };
  }

  /**
   * Извлекает список всех параметров из шаблона.
   */
  static extractParameters(body: string): string[] {
    const params = new Set<string>();
    const regex = /\{([^}]+)\}/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(body)) !== null) {
      params.add(match[1]);
    }
    return Array.from(params);
  }
}

export default TemplateEngine;
