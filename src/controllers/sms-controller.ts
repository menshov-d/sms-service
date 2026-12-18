import { NextFunction, Request, Response } from 'express';
import TemplateService from '../services/template-service';
import { sendSms, calculateSmsCount } from '../services/sms-service';
import { getQueueService } from '../shared/queue-service';
import Validator from '../shared/validator';

const templateService = new TemplateService();

/** Отправить SMS напрямую. POST /sms/direct */
export const sendDirect = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const validation = Validator.sendSms(req.body);
  if (!validation.success) {
    res.status(400).json({ errors: validation.errors });
    return;
  }

  try {
    const { phone, content } = req.body;
    const result = await sendSms(phone, content);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

/** Отправить SMS по шаблону. POST /sms/template */
export const sendByTemplate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const validation = Validator.templateSms(req.body);
  if (!validation.success) {
    res.status(400).json({ errors: validation.errors });
    return;
  }

  try {
    const { phone, templateKey, params } = req.body;
    const result = await templateService.render(templateKey, params);
    if (!result.success) {
      res.status(400).json({
        error: 'Не все параметры шаблона подставлены',
        missingParams: result.missingParams,
      });
      return;
    }

    const sendResult = await sendSms(phone, result.content!);
    res.json(sendResult);
  } catch (err) {
    next(err);
  }
};

/** Отправить SMS в очередь. POST /sms/queue */
export const sendToQueue = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const validation = Validator.sendSms(req.body);
  if (!validation.success) {
    res.status(400).json({ errors: validation.errors });
    return;
  }

  try {
    const { phone, content } = req.body;
    const queue = getQueueService();
    const messageId = crypto.randomUUID();

    await queue.enqueue({
      id: messageId,
      phone,
      content,
      retryCount: 0,
      createdAt: Date.now(),
    });

    res.json({
      queued: true,
      success: true,
      messageId,
      smscount: calculateSmsCount(content),
    });
  } catch (err) {
    next(err);
  }
};
