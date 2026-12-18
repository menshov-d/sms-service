import { NextFunction, Request, Response } from 'express';
import TemplateService from '../services/template-service';
import Validator from '../shared/validator';

const templateService = new TemplateService();

/** Получить все активные шаблоны. */
export const getAll = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.json(await templateService.getAll());
  } catch (err) {
    next(err);
  }
};

/** Получить шаблон по ключу. */
export const getByKey = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const template = await templateService.getByKey(req.params.key);
    if (!template) {
      res.status(404).json({ error: `Template not found: ${req.params.key}` });
      return;
    }
    res.json(template);
  } catch (err) {
    next(err);
  }
};

/** Создать новый шаблон. */
export const create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const validation = Validator.template(req.body);
  if (!validation.success) {
    res.status(400).json({ errors: validation.errors });
    return;
  }

  try {
    const { key, body, active } = req.body;
    const template = await templateService.create({ key, body, active });
    res.status(201).json(template);
  } catch (err) {
    next(err);
  }
};

/** Обновить шаблон. */
export const update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const validation = Validator.template(req.body);
  if (!validation.success) {
    res.status(400).json({ errors: validation.errors });
    return;
  }

  try {
    const template = await templateService.update(req.params.key, req.body);
    if (!template) {
      res.status(404).json({ error: `Template not found: ${req.params.key}` });
      return;
    }
    res.json(template);
  } catch (err) {
    next(err);
  }
};

/** Удалить шаблон. */
export const remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const deleted = await templateService.delete(req.params.key);
    if (!deleted) {
      res.status(404).json({ error: `Template not found: ${req.params.key}` });
      return;
    }
    res.status(200).json({ deleted: true });
  } catch (err) {
    next(err);
  }
};
