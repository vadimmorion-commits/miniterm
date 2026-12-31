/** Starting values for the providers. Everything is editable on the card, so a changed API needs no code change.
 *  Facts come from the official docs where the research could confirm them; what it could not confirm says so in `note`. */
export type Risk = 'low' | 'mid' | 'high';
export type Train = 'yes' | 'no' | '?';
export type Fmt = 'openai' | 'google';

export interface Preset {
  id: string;
  name: string;
  baseUrl: string;
  header: string;     // header that carries the key
  scheme: string;     // text before the key in that header ("Bearer ")
  checkPath: string;  // cheap request that proves the key works (nothing is spent)
  modelsPath: string; // request that lists the models this key may use
  fmt: Fmt;
  env: string;        // usual environment variable name
  risk: Risk;         // how risky it is to hold a second account/key (editable)
  train: Train;       // does the free tier train on prompts
  note: string;
  keyless?: boolean;  // works without a key (a "no key" entry is added; a key may still raise limits or unlock paid models)
  client?: boolean;   // the free models are served only to the vendor's own client, not to plain HTTP calls
  pref?: string[];    // approved free models, first = the main one (the API list alone cannot tell free from paid)
  guard?: string;     // regex of ids that are safe to call (free); other ids may cost money and are refused
  limits?: string;    // free-tier limits seen in practice
  agentCmd?: string;  // command to start the agent for this provider ({model} is replaced)
}

export const PRESETS: Preset[] = [
  {
    id: 'google', name: 'Google AI Studio (Gemini)', baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    header: 'x-goog-api-key', scheme: '', checkPath: '/models?pageSize=1', modelsPath: '/models?pageSize=1000', fmt: 'google', env: 'GEMINI_API_KEY',
    risk: 'low', train: 'yes',
    pref: ['gemini-3.1-flash-lite'], limits: 'Цифры бесплатного тарифа для текстовых моделей не подтверждены; сверяйте в AI Studio (Rate limits).',
    note: 'Бесплатный тариф: Google использует ваши запросы для улучшения продуктов, их могут читать люди-рецензенты. Про несколько аккаунтов правила явно не говорят.',
  },
  {
    id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/key', modelsPath: '/models', fmt: 'openai', env: 'OPENROUTER_API_KEY',
    risk: 'low', train: '?',
    pref: ['baidu/ernie-5.5-flash-preview:free'], guard: ':free$', limits: ':free модели: 20 запросов в минуту, 50 в день; после покупки кредитов от 10 USD 1000 в день. Без ключа не работает.',
    note: 'Модели с :free: 20 запросов в минуту, 50 в день (1000 в день после покупки от 10 кредитов). В условиях для компаний запрещены несколько аккаунтов «для обхода лимитов», в обычных не оговорено.',
  },
  {
    id: 'zai', name: 'Z.ai (GLM)', baseUrl: 'https://api.z.ai/api/paas/v4',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'ZAI_API_KEY',
    risk: 'mid', train: '?',
    pref: ['glm-4.7-flash', 'glm-4.5-flash'], limits: 'Бесплатны только glm-4.7-flash и glm-4.5-flash (проверено); модели 5.x платные (ошибка 1113).',
    note: 'Путь списка моделей не подтверждён. Для обычных пользователей обучение на данных разрешено, для бизнес-API нет. В политике кодинг-плана: «account sharing запрещён».',
  },
  {
    id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'GROQ_API_KEY',
    risk: 'mid', train: 'no',
    pref: ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'], limits: 'На каждую из трёх моделей: 30 запросов в минуту, 1000 в день, 8 тыс. токенов в минуту. Агент с контекстом больше 8 тыс. токенов не влезает.',
    note: 'Заявляют, что не обучаются на данных и не хранят их. Правила про несколько аккаунтов и лимиты бесплатного тарифа не проверены.',
  },
  {
    id: 'mistral', name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'MISTRAL_API_KEY',
    risk: 'mid', train: '?',
    note: 'В бесплатном режиме API не работает: ключ создаётся, но запросы получают 402, пока не включена оплата (предоплата). Правила не проверены.',
  },
  {
    id: 'xai', name: 'xAI (Grok)', baseUrl: 'https://api.x.ai/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'XAI_API_KEY',
    risk: 'low', train: '?',
    note: 'Путь проверки и бесплатные лимиты не подтверждены. Явного запрета на несколько аккаунтов не найдено.',
  },
  {
    id: 'nvidia', name: 'NVIDIA (build.nvidia.com)', baseUrl: 'https://integrate.api.nvidia.com/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'NVIDIA_API_KEY',
    risk: 'low', train: '?',
    pref: ['nvidia/nemotron-3.5-bolt-e4b', 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning'], limits: 'Пробный доступ; часть моделей каталога отвечает 404 или 410 (проверяйте ▶).',
    note: 'Адрес и формат взяты из общих знаний, исследование их не проверяло. Ключи начинаются с nvapi-. Правила про аккаунты не проверены.',
  },
  {
    id: 'cerebras', name: 'Cerebras', baseUrl: 'https://api.cerebras.ai/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'CEREBRAS_API_KEY',
    risk: 'low', train: '?',
    note: 'Адрес проверен: сервис отвечает, без ключа 401/403. Есть бесплатный тариф с дневными лимитами, точные цифры и правила про несколько аккаунтов не проверены.',
  },
  {
    id: 'sambanova', name: 'SambaNova Cloud', baseUrl: 'https://api.sambanova.ai/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'SAMBANOVA_API_KEY',
    risk: 'low', train: '?',
    note: 'Адрес проверен: список моделей отдаётся и без ключа. Бесплатный уровень с лимитами запросов; точные лимиты и правила про аккаунты не проверены.',
  },
  {
    id: 'huggingface', name: 'Hugging Face (Inference Providers)', baseUrl: 'https://router.huggingface.co/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'HF_TOKEN',
    risk: 'mid', train: '?',
    note: 'Адрес проверен. Токен (hf_…) даёт небольшой ежемесячный бесплатный кредит, дальше нужна оплата. Модели идут через сторонних провайдеров, их условия разные.',
  },
  {
    id: 'cohere', name: 'Cohere (trial)', baseUrl: 'https://api.cohere.com/compatibility/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'COHERE_API_KEY',
    risk: 'mid', train: '?',
    note: 'Адрес проверен (совместимый с OpenAI режим). Пробный ключ бесплатный, но с месячным лимитом вызовов и только для некоммерческого использования; про второй аккаунт правила не проверены.',
  },
  {
    id: 'kilo', name: 'Kilo Code (gateway)', baseUrl: 'https://ai-gateway.kilo.ai/api/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'KILO_API_KEY',
    risk: 'low', train: 'yes', keyless: true, pref: ['kilo-auto/free'], limits: 'Без ключа около 200 запросов в час с одного IP. С ключом лимит на аккаунт, цифр нет. Два аккаунта дают две корзины.',
    note: 'Работает без ключа. Бесплатные превью-модели могут записывать запросы: только публичное содержимое.',
  },
  {
    id: 'opencode', name: 'OpenCode Zen', baseUrl: 'https://opencode.ai/zen/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'OPENCODE_API_KEY',
    risk: 'low', train: 'yes', keyless: true, client: true, pref: ['big-pickle'], agentCmd: 'opencode --standalone',
    limits: 'Бесплатные модели отдаются только клиенту opencode, около 40 запросов в день на машину, сброс в 00:00 UTC. Ключ нужен для платных моделей.',
    note: 'Запускайте клиент opencode: прямой запрос по HTTP бесплатные модели не получает (ответ «Free usage limit reached»). Бесплатные модели могут записывать запросы.',
  },
  {
    id: 'routeway', name: 'Routeway', baseUrl: 'https://api.routeway.ai/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'ROUTEWAY_API_KEY',
    risk: 'low', train: '?', guard: ':free$', pref: ['gemma-4-26b-a4b-it-moonlight:free', 'deepseek-v4.1-flash:free'],
    limits: 'Модели :free: 5 запросов в минуту и 200 в день на ключ, общий лимит. Ответ иногда идёт до 100 секунд.',
    note: 'Вызывайте только модели с :free. Адрес и список проверены; прежняя minimax-m3.1-flash:free снята.',
  },
  {
    id: 'crowllm', name: 'CrowLLM', baseUrl: 'https://crowllm.com/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'CROWLLM_API_KEY',
    risk: 'mid', train: '?', guard: '^glm-[0-9.]+[a-z]*-flash:free$', pref: ['glm-5.3-flash:free', 'glm-4.7-flash:free'],
    limits: 'Цифр лимита нет. Суффикс :free не доказывает бесплатность: разрешена только модель из списка.',
    note: 'Разрешены только модели GLM. Идентификаторы сменились: теперь glm-5.3-flash:free без префикса caw/ (проверено ответом 200). Остальные модели платные или падают с 500.',
  },
  {
    id: 'bazaarlink', name: 'BazaarLink', baseUrl: 'https://bazaarlink.ai/api/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'BAZAARLINK_API_KEY',
    risk: 'low', train: '?', guard: ':free$', pref: ['qwen/qwen3.7-flash:free', 'nvidia/nemotron-3.5-lightning-free:free', 'auto:free'],
    limits: '20 запросов в минуту. Бесплатны только id с суффиксом :free.',
    note: 'Без суффикса :free модель платная. Только публичное содержимое: запросы могут логироваться.',
  },
  {
    id: 'blazeapi', name: 'BlazeAPI', baseUrl: 'https://api.blazeapi.org/paid/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'BLAZEAPI_API_KEY',
    risk: 'mid', train: '?', guard: '^free/', pref: ['free/glm-5.3-flash', 'free/deepseek-v4-flash', 'free/kimi-k3', 'free/qwen3.8-27b'],
    limits: 'Цифр лимита нет. Бесплатные модели вызываются только как free/<id>, иначе 402 (баланс 0).',
    note: 'Бесплатные модели дописывают в ответ невидимые символы. Политики данных не найдено: только публичное содержимое.',
  },
  {
    id: 'cloudcode', name: 'CloudCode', baseUrl: 'https://api.cloudcode.one/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'CLOUDCODE_API_KEY',
    risk: 'mid', train: '?', guard: '^glm-4\\.6v-flash$', pref: ['glm-4.6v-flash'],
    limits: '10 запросов в минуту, бюджет ключа 0: работает только glm-4.6v-flash, медленно.',
    note: 'Практически запасной вариант.',
  },
  {
    id: 'requesty', name: 'Requesty', baseUrl: 'https://router.requesty.ai/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'REQUESTY_API_KEY',
    risk: 'mid', train: '?', pref: ['google/gemma-4-31b-it'],
    limits: 'Бесплатные модели: 200 запросов в день на организацию, общий лимит. Под нагрузкой часто 429.',
    note: 'Нужен аккаунт, режима без ключа нет.',
  },
  {
    id: 'agnes', name: 'Agnes', baseUrl: 'https://apihub.agnes-ai.com/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'AGNES_API_KEY',
    risk: 'mid', train: '?', pref: ['agnes-3.0-flash'],
    limits: 'По агрегатору около 30 запросов в минуту, суточного лимита не найдено.',
    note: 'Основная модель agnes-3.0-flash (проверено ответом 200). Через CrowLLM та же модель платная: не путать.',
  },
  {
    id: 'zro', name: 'zro (moonmath)', baseUrl: 'https://zro.moonmath.ai/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'ZRO_API_KEY',
    risk: 'mid', train: '?', pref: ['deepseek-v4.1-flash', 'glm-5.3-flash'],
    limits: 'Около 280 тыс. токенов в день, потом 402 на всех моделях; два параллельных запроса на ключ.',
    note: 'Запасной вариант, не основной.',
  },
  {
    id: 'cline', name: 'Cline (api.cline.bot)', baseUrl: 'https://api.cline.bot/api/v1',
    header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'CLINE_API_KEY',
    risk: 'mid', train: '?', guard: ':free$',
    limits: 'По документации бесплатные модели только в расширении и CLI; через API баланс 0, часть :free отвечает 402, 404 или 500.',
    note: 'Через API бесплатные модели нестабильны: список моделей нужно проверять кнопкой ▶.',
  },
];
