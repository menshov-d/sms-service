import { Router } from 'express';
import * as templateController from './controllers/template-controller';
import * as smsController from './controllers/sms-controller';
import { globalLimiter, smsLimiter } from './middleware/rate-limit';

const router = Router();

// Глобальный лимитер запросов
router.use(globalLimiter);

// ==================== Шаблоны ====================
router.get('/templates', templateController.getAll);
router.get('/templates/:key', templateController.getByKey);
router.post('/templates', templateController.create);
router.put('/templates/:key', templateController.update);
router.delete('/templates/:key', templateController.remove);

// ==================== SMS (строгий лимитер) ====================
router.post('/sms/direct', smsLimiter, smsController.sendDirect);
router.post('/sms/template', smsLimiter, smsController.sendByTemplate);
router.post('/sms/queue', smsLimiter, smsController.sendToQueue);

export default router;
