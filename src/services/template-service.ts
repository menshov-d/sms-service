import { EntityRepository, serialize, EntityDTO } from '@mikro-orm/core';
import { getDb } from '../shared/db';
import { Template } from '../entities/Template';
import { TemplateParameter } from '../entities/TemplateParameter';
import { TemplateEngineResult } from '../types';
import TemplateEngine from '../shared/template-engine';
import { ConflictError, NotFoundError } from '../shared/errors';

export interface CreateTemplateInput {
  key: string;
  body: string;
  active?: boolean;
}

export interface UpdateTemplateInput {
  body?: string;
  active?: boolean;
}

/**
 * Сервис работы с шаблонами SMS.
 * CRUD для шаблонов + подстановка параметров.
 */
class TemplateService {
  private get repo(): EntityRepository<Template> {
    return getDb().getRepository(Template);
  }

  /** Получить все активные шаблоны. */
  async getAll(): Promise<EntityDTO<Template>[]> {
    const templates = await this.repo.find({ active: true });
    return serialize(templates);
  }

  /** Получить шаблон по ключу. */
  async getByKey(key: string): Promise<EntityDTO<Template> | null> {
    const template = await this.repo.findOne({ key });
    return template ? serialize(template) : null;
  }

  /** Создать новый шаблон с параметрами. */
  async create(data: CreateTemplateInput): Promise<EntityDTO<Template>> {
    const em = getDb();
    const existing = await em.getRepository(Template).findOne({ key: data.key });
    if (existing) {
      throw new ConflictError(`Шаблон с ключом '${data.key}' уже существует`);
    }

    const template = new Template({
      key: data.key,
      body: data.body,
      active: data.active ?? true,
    });
    em.persist(template);

    // Создаём параметры как отдельные записи.
    for (const name of TemplateEngine.extractParameters(data.body)) {
      em.persist(new TemplateParameter({ name, templateKey: data.key }));
    }

    await em.flush();
    return serialize(template);
  }

  /** Обновить шаблон. */
  async update(key: string, data: UpdateTemplateInput): Promise<EntityDTO<Template> | null> {
    const em = getDb();
    const template = await em.getRepository(Template).findOne({ key });
    if (!template) return null;

    if (data.body !== undefined) {
      template.body = data.body;
      await em.nativeDelete(TemplateParameter, { templateKey: key });
      for (const name of TemplateEngine.extractParameters(data.body)) {
        em.persist(new TemplateParameter({ name, templateKey: key }));
      }
    }
    if (data.active !== undefined) {
      template.active = data.active;
    }

    await em.flush();
    return serialize(template);
  }

  /** Удалить шаблон. */
  async delete(key: string): Promise<boolean> {
    const em = getDb();
    await em.nativeDelete(TemplateParameter, { templateKey: key });
    const result = await em.nativeDelete(Template, { key });
    return result > 0;
  }

  /**
   * Подставить параметры в шаблон.
   * Бросает NotFoundError, если шаблон не найден.
   */
  async render(key: string, params: Record<string, string>): Promise<TemplateEngineResult> {
    const template = await this.repo.findOne({ key });
    if (!template) {
      throw new NotFoundError(`Шаблон не найден: ${key}`);
    }
    return TemplateEngine.render(template.body, params);
  }
}

export default TemplateService;
