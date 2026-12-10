import TemplateEngine from '../../src/shared/template-engine';

describe('TemplateEngine', () => {
  describe('render', () => {
    it('должен подставлять все параметры', () => {
      const result = TemplateEngine.render('Привет {name}, ваш код: {code}', {
        name: 'Алиса',
        code: '1234',
      });
      expect(result.success).toBe(true);
      expect(result.content).toBe('Привет Алиса, ваш код: 1234');
    });

    it('должен возвращать отсутствующие параметры, если некоторые отсутствуют', () => {
      const result = TemplateEngine.render('Привет {name}, ваш код: {code}', { name: 'Алиса' });
      expect(result.success).toBe(false);
      expect(result.missingParams).toContain('code');
    });

    it('должен возвращать отсутствующие параметры, если все отсутствуют', () => {
      const result = TemplateEngine.render('Привет {name}', { other: 'value' });
      expect(result.success).toBe(false);
      expect(result.missingParams).toContain('name');
    });

    it('должен обрабатывать null-значения параметров как отсутствующие', () => {
      const result = TemplateEngine.render('Привет {name}', { name: null as unknown as string });
      expect(result.success).toBe(false);
      expect(result.missingParams).toContain('name');
    });

    it('должен обрабатывать пустое тело без плейсхолдеров', () => {
      const result = TemplateEngine.render('Привет мир', {});
      expect(result.success).toBe(true);
      expect(result.content).toBe('Привет мир');
    });

    it('должен обрабатывать дублирующиеся плейсхолдеры', () => {
      const result = TemplateEngine.render('{x} + {x} = {result}', { x: '2', result: '4' });
      expect(result.success).toBe(true);
      expect(result.content).toBe('2 + 2 = 4');
    });

    it('должен обрабатывать пустой объект параметров', () => {
      const result = TemplateEngine.render('Без параметров', {});
      expect(result.success).toBe(true);
      expect(result.content).toBe('Без параметров');
    });
  });

  describe('extractParameters', () => {
    it('должен извлекать все уникальные параметры', () => {
      const params = TemplateEngine.extractParameters('Привет {name}, ваш код: {code}');
      expect(params).toEqual(expect.arrayContaining(['name', 'code']));
      expect(params).toHaveLength(2);
    });

    it('должен возвращать только уникальные параметры', () => {
      const params = TemplateEngine.extractParameters('{x} + {x} = {result}');
      expect(params).toEqual(expect.arrayContaining(['x', 'result']));
      expect(params).toHaveLength(2);
    });

    it('должен возвращать пустой массив для тела без плейсхолдеров', () => {
      const params = TemplateEngine.extractParameters('Привет мир');
      expect(params).toEqual([]);
    });

    it('должен обрабатывать пустую строку', () => {
      const params = TemplateEngine.extractParameters('');
      expect(params).toEqual([]);
    });
  });
});
