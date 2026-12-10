/** OpenAPI 3.0 спецификация SMS Gateway. */
export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'SMS Gateway API',
    version: '2.0.0',
    description: 'SMS-шлюз: прямая отправка, отправка по шаблонам и через очередь.',
  },
  servers: [{ url: '/api' }],
  tags: [
    { name: 'Templates', description: 'Управление шаблонами SMS' },
    { name: 'SMS', description: 'Отправка SMS' },
  ],
  paths: {
    '/templates': {
      get: {
        tags: ['Templates'],
        summary: 'Получить все активные шаблоны',
        responses: {
          '200': { description: 'Список шаблонов' },
        },
      },
      post: {
        tags: ['Templates'],
        summary: 'Создать шаблон',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/TemplateInput' },
            },
          },
        },
        responses: {
          '201': { description: 'Шаблон создан' },
          '400': { description: 'Ошибка валидации' },
          '409': { description: 'Шаблон с таким ключом уже существует' },
        },
      },
    },
    '/templates/{key}': {
      parameters: [
        {
          name: 'key',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      get: {
        tags: ['Templates'],
        summary: 'Получить шаблон по ключу',
        responses: {
          '200': { description: 'Шаблон найден' },
          '404': { description: 'Шаблон не найден' },
        },
      },
      put: {
        tags: ['Templates'],
        summary: 'Обновить шаблон',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/TemplateUpdate' },
            },
          },
        },
        responses: {
          '200': { description: 'Шаблон обновлён' },
          '404': { description: 'Шаблон не найден' },
        },
      },
      delete: {
        tags: ['Templates'],
        summary: 'Удалить шаблон',
        responses: {
          '200': { description: 'Шаблон удалён' },
          '404': { description: 'Шаблон не найден' },
        },
      },
    },
    '/sms/direct': {
      post: {
        tags: ['SMS'],
        summary: 'Отправить SMS напрямую',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SendSmsInput' },
            },
          },
        },
        responses: {
          '200': { description: 'Результат отправки' },
          '400': { description: 'Ошибка валидации' },
        },
      },
    },
    '/sms/template': {
      post: {
        tags: ['SMS'],
        summary: 'Отправить SMS по шаблону',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/TemplateSmsInput' },
            },
          },
        },
        responses: {
          '200': { description: 'Результат отправки' },
          '400': { description: 'Ошибка валидации или не подставлены параметры' },
          '404': { description: 'Шаблон не найден' },
        },
      },
    },
    '/sms/queue': {
      post: {
        tags: ['SMS'],
        summary: 'Отправить SMS в очередь',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SendSmsInput' },
            },
          },
        },
        responses: {
          '200': { description: 'Сообщение помещено в очередь' },
          '400': { description: 'Ошибка валидации' },
        },
      },
    },
  },
  components: {
    schemas: {
      TemplateInput: {
        type: 'object',
        required: ['key', 'body'],
        properties: {
          key: { type: 'string', example: 'welcome' },
          body: { type: 'string', example: 'Hello {name}, your code is {code}' },
          active: { type: 'boolean', default: true },
        },
      },
      TemplateUpdate: {
        type: 'object',
        properties: {
          body: { type: 'string' },
          active: { type: 'boolean' },
        },
      },
      SendSmsInput: {
        type: 'object',
        required: ['phone', 'content'],
        properties: {
          phone: { type: 'string', example: '+79991234567' },
          content: { type: 'string', example: 'Hello from SMS Gateway' },
        },
      },
      TemplateSmsInput: {
        type: 'object',
        required: ['phone', 'templateKey', 'params'],
        properties: {
          phone: { type: 'string', example: '+79991234567' },
          templateKey: { type: 'string', example: 'welcome' },
          params: {
            type: 'object',
            additionalProperties: { type: 'string' },
            example: { name: 'Alice', code: '1234' },
          },
        },
      },
    },
  },
};
