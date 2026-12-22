import { lang, t, type Lang } from './i18n';

/** Release history: the minor number (0.X.0) is a big change and is added here by hand; the last number grows by itself with every commit (.githooks/pre-commit).
 *  "Info" window: a short user guide and a release history. Content is kept per language here (the texts are long, so they do not go through the t() dictionaries). */
type Sec = { h: string; items: string[] };
type Rel = { v: string; date: string; items: string[] };
type Pack = { guide: Sec[]; rel: Rel[] };

const RU: Pack = {
  guide: [
    { h: 'Вкладки и панели', items: [
      'Новая вкладка — `Ctrl+T` или `+` над списком. Закрыть — `Ctrl+W` (всегда спрашивает, чтобы не оборвать агента).',
      'Разделить панель: `Ctrl+Shift+D` (вправо), `Ctrl+Shift+E` (вниз); между панелями — `Alt+стрелки`. Вкладки — `Ctrl+Tab`, `Ctrl+1..9`.',
      'Перетащить вкладку мышью — поменять порядок. Замок в ⚙ отключает перетаскивание, чтобы не переставить случайно.',
      'Группировка по проектам: вкладки одной папки встают рядом (кнопка в ⚙, по желанию — кнопка над списком вкладок).',
      'Вкладки, папки и экраны панелей запоминаются при перезапуске.',
    ] },
    { h: 'Агенты (claude, mlai, codex…)', items: [
      'MiniTerm запоминает, какой агент запущен в панели, и после перезапуска предлагает вернуть разговор (`--continue` / `--resume`).',
      'Режим — в ⚙: спрашивать / возвращать сами / не возвращать. Если оболочку убили извне, панель перезапускается и агент возвращается.',
      'На вкладке виден значок запущенного агента.',
    ] },
    { h: 'Перенос списка вкладок в другую копию', items: [
      '⚙ → «Система» → «Список вкладок»: «Экспорт» кладёт файл в «Загрузки», «Импорт…» добавляет вкладки из файла к текущим.',
      'Галочка «С агентами» решает, переносить ли информацию о запущенных агентах (тогда предложит вернуть разговоры).',
    ] },
    { h: 'Панели и поиск', items: [
      'Левая панель — `Ctrl+B`, проводник — `Ctrl+Shift+B`, инструменты справа — `Ctrl+Shift+J`. Между блоками (терминал, вкладки, проводник, инструменты) — `Ctrl+F6` / `Ctrl+Shift+F6`; в окнах Tab не уходит наружу, стрелки и Enter работают в меню и диалогах, Esc закрывает.',
      'Поиск по истории команд и избранное — `Ctrl+R` (Tab переключает вкладки, `Ctrl+D` — в избранное).',
      'В дереве проводника: клик — открыть, двойной клик — `cd` в папку или вставка пути.',
    ] },
    { h: 'Проводник', items: [
      'Сортировка как в Windows: по названию, типу и расширению папки идут первыми; по дате и размеру папки смешиваются с файлами. Первый клик по «Размер», «Создан», «Изменён» сортирует от большего и нового к меньшему — так последний скачанный файл сразу наверху.',
      'Поиск набором: просто печатайте начало названия в списке (работает и при неправильной раскладке); повтор той же буквы переходит к следующему названию на неё. Группировка, «Скрытые файлы и папки» (по умолчанию показаны) и «Размеры папок» (по умолчанию выключены, считаются в фоне) — в меню «Колонки».',
      'Два режима: дерево и таблица (кнопка в шапке панели). В таблице — колонки «Название» (всегда), «Расширение», «Тип», «Размер», «Создан», «Изменён»: правый клик по заголовку включает и убирает колонки; клик по заголовку — сортировка, список «Группировка» — по типу или расширению.',
      'Выделение: клик, `Ctrl`+клик, `Shift`+клик и `Shift`+стрелки, `Ctrl+A`. Операции над группой: `Ctrl+C` / `Ctrl+X` / `Ctrl+V`, `F2` — переименовать, `F7` или `Ctrl+Shift+N` — новая папка, `Del` — в корзину, `Shift+Del` — удалить насовсем (с подтверждением).',
      'Переходы: `Enter` — открыть, `Backspace` или `Alt+↑` — на уровень вверх, `Alt+←` / `Alt+→` — назад и вперёд; `F4`, `Ctrl+L` или `Alt+D` — строка пути, в неё можно вставить путь к папке или файлу и нажать `Enter`. `F3` или `Ctrl+F` — фильтр по названию.',
      'Клик по файлу показывает просмотр (при двух экранах — под каждой панелью) (текст, csv, Excel, изображения) под таблицей; границу можно тянуть, глаз скрывает просмотр. Двойной клик открывает файл программой Windows, как в обычном проводнике. Ширину панели рядом с терминалом тянут за край.',
      'Две панели: кнопка «две панели» в шапке; граница между ними тянется (доля в процентах). `Tab` — переключить панель, `F5` — копировать в другую панель, `F6` — переместить. Файлы можно перетащить мышью в папку, в другую панель или на быстрый переход (`Ctrl` — копировать).',
      'Быстрые переходы в шапке: Загрузки, Рабочий стол, Документы и ваши папки. Звезда закрепляет или открепляет текущую папку; правый клик по ярлычку — переименовать, сдвинуть, убрать. Что не влезло — в «⋯» вместе с недавними папками; там же «Вернуть системные папки». Удалённая папка пропадает из списка, папка на отключённом диске скрывается до его возвращения.',
      'Открытые папки помнятся, пока приложение запущено; после выхода — нет. Правый клик по файлу: открыть, вставить путь или `cd` в терминал, копировать путь.',
    ] },
    { h: 'Инструменты', items: [
      'JSON, сравнение JSON, Parquet, Unix-время, HTTP-клиент, просмотр баз данных (SQLite и PostgreSQL), внешние плагины из папки `plugins`.',
      'Ширину панели можно тянуть за левый край; кнопка «на всю рабочую область» разворачивает её поверх терминала.',
    ] },
    { h: 'Диктовка (голосовой ввод)', items: [
      'Кнопка микрофона в шапке (`Ctrl+Alt+D`, клавишу можно поменять): клик — запись, второй клик — текст вставится в терминал. Метка языка на кнопке (`Ctrl+Alt+L`) переключает UK / RU / EN / AUTO. Esc отменяет запись.',
      'Аккаунты Groq, OpenAI, Mistral, Cloudflare Workers AI, Azure AI Speech или свой сервер добавляются в ⚙ → «Диктовка»; можно несколько аккаунтов одного провайдера, они чередуются или подменяют друг друга при лимите. Ключи хранятся в диспетчере учётных данных Windows. Там же словарь, замены и проверка микрофона.',
      'Можно пользоваться и внешней программой распознавания речи (у неё своя горячая клавиша — MiniTerm ей не мешает) или локальной моделью, подключив её как «Свой сервер».',
    ] },
    { h: 'Настройки (⚙)', items: [
      'Окно настроек одного размера: слева разделы (Оформление, Праздники и питомцы, Терминал, Вкладки и панели, Диктовка, Система), сверху слева — поиск по всем настройкам (Esc очищает его).',
      '18 тем в пяти группах (базовые, пастельные тёмные и светлые, ретро NC / DOS, футуризм и киберпанк): цвета интерфейса и 16 цветов терминала. Кнопка «Копировать цвета PSReadLine» даёт строки для профиля PowerShell, чтобы цвет набираемой команды совпал с темой.',
      'Язык (по умолчанию как в Windows; меняется после перезапуска), 14 шрифтов терминала (им же набраны пути, имена файлов в проводнике, SQL-запросы и результаты, поиск по истории команд; всё остальное — шрифтом интерфейса; у части нет кириллицы — эти буквы берутся из JetBrains Mono), отдельный шрифт интерфейса из списка шрифтов с кириллицей и близкими размерами (Manrope, Inter, Roboto, Open Sans, Noto Sans, PT Sans, Fira Sans, Rubik, Golos Text, Onest, Nunito Sans, IBM Plex Sans, Source Sans 3, Segoe UI), размер, межстрочный интервал, курсор, плотность.',
      'Копирование: `Ctrl+C` при выделении, `Ctrl+Shift+C` всегда; можно включить копирование при выделении. Правая кнопка — своё меню.',
      '`Ctrl+=` / `Ctrl+-` / `Ctrl+0` — размер шрифта. «Сбросить раскладку» возвращает вкладки и панели по умолчанию.',
    ] },
    { h: 'Обновления', items: [
      '⚙ → «Проверить обновления» или зелёная кнопка в шапке. DEV-сборка не обновляется. Бейдж версии в шапке показывает DEV/PROD, версию и время сборки.',
    ] },
  ],
  rel: [
    { v: '0.7.29', date: '21.12.2026', items: [
      'Справка: новая вкладка «Плагины» — инструкция по каждому плагину; если плагина нет, инструкция всё равно видна с пометкой «не установлен» и кнопкой папки плагинов.',
      'Окно запоминает размер, положение и «развёрнуто» и открывается таким же.',
      'Провайдеры: перенос ключей и настроек на другой компьютер одним зашифрованным файлом (экспорт/импорт в меню плагина).',
    ] },
    { v: '0.7.28', date: '21.12.2026', items: [
      'Инструменты в узкой панели: лента вкладок листается колёсиком и жестом, у края видно затухание, выбранный инструмент всегда в зоне видимости.',
      'Агенты из пула провайдеров: метка «Пул провайдеров» в отдельной полосе над терминалом, кнопка «Сменить ключ» перезапускает агента с следующим ключом и продолжает беседу, ключи агента можно отмечать по одному, OpenCode запускается с выбранной ★ моделью.',
    ] },
    { v: '0.7.4', date: '18.12.2026', items: [
      'Оформление и праздники: однотонные рисунки по краям окна (снег, сердечки…), цвет берётся из темы, не мешают работе и не ловят клики. Наборы — файлы .js в папке плагинов; кнопка «Скачать наборы…» берёт их из каталога на GitHub; в списке «Показывать» выбирается одно: авто по праздникам, ничего, набор или питомец (кошка, собака, паучок гуляют у нижнего/верхнего края; в режиме «Грызёт косточку / Пьёт молоко / Сидит в паутине» занимаются своим делом); у набора режим статика / движение; плюс прозрачность, скорость, плотность и цвет (⚙ → Внешний вид).',
      'Настройки → Темы: «Фон терминала» (как в теме, чёрный, белый, цвета палитры темы или свой) и ползунок «Гамма фона» (затемнить / осветлить); MiniTerm отвечает программам на запрос цвета фона, поэтому в светлых темах Claude Code не рисует тёмные полосы (в нём /theme → auto). Диктовка: кнопка ▾ сворачивает настройки аккаунта (скрывает Account ID и ключ), галочка отключает аккаунт; исправлена ошибка языка у Cloudflare.',
      'Диктовка: новые провайдеры Cloudflare Workers AI (Whisper, 10 000 Neurons в день бесплатно; нужны Account ID и токен) и Azure AI Speech (Fast Transcription; имя ресурса и ключ) — запасные варианты; провайдер Google Gemini убран (нерабочий), его аккаунты удаляются при запуске.',
      'Дизайн из AI Studio: 18 тем (пастельные, Norton Commander, DOS, киберпанк) и 14 встроенных шрифтов терминала; кнопка «Копировать цвета PSReadLine».',
      'Проводник: режимы вида — «Подробно», «Список», «Значки» и «Крупные значки» (кнопка «Вид» на панели; у каждой из двух панелей свой режим); стрелки двигают по сетке, сортировка — в том же меню.',
      'Запуск: агенты на скрытых вкладках восстанавливаются по очереди, а не все сразу (окно больше не зависает); в углу панели видно «Запуск агента… N с», через 20 секунд без ответа — предупреждение с кнопками «Ждать» и «Перезапустить»; текст, вставленный во время запуска, учитывается в плашке. Отладочный лог по умолчанию выключен.',
      'Диктовка: модель аккаунта выбирается из списка (по умолчанию у Groq теперь точная whisper-large-v3, прежние аккаунты с turbo переключены один раз; «Другая модель…» — любое имя); кнопка сразу показывает «…», пока открывается микрофон; шрифт терминала применяется и в проводнике, SQL, JSON, HTTP; отдельный шрифт интерфейса.',
      'Инструмент «БД»: вместо цветных эмодзи (сохранить, запросы, ключ, замок, папка) — тонкие значки из общего набора.',
    ] },
    { v: '0.7.3', date: '17.12.2026', items: [
      'Проводник: панель инструментов в узкой панели больше не переносится на вторую строку и не налезает на заголовок таблицы.',
    ] },
    { v: '0.7.2', date: '17.12.2026', items: [
      'Обновление: после подмены приложение само запускает новую версию (раньше это делал фоновый помощник, который не всегда срабатывал). Все шаги пишутся в update.log.',
    ] },
    { v: '0.7.1', date: '17.12.2026', items: [
      'Журнал обновления update.log (в папке данных приложения): каждый шаг проверки, скачивания и подмены, а также работа фонового помощника — для разбора неудачных обновлений.',
      'Заметки об обновлении показываются на языке интерфейса.',
    ] },
    { v: '0.7.0', date: '16–17.12.2026', items: [
      'Обновление: подмена exe теперь делается сразу при нажатии «Обновить», так что новая версия запускается, даже если фоновый помощник не сработал.',
      'Диктовка: кнопка микрофона, провайдеры Groq / OpenAI / Mistral / Gemini / свой сервер, несколько аккаунтов с ротацией, словарь и замены, выбор и проверка микрофона, настраиваемые клавиши.',
      'Проводник: сортировка как в Windows, поиск набором с переключением по повторной букве, скрытые файлы и размеры папок (настройки в меню «Колонки»), исправлено наезжание панели инструментов на заголовки.',
      'Убрана кнопка клавиши в шапке (F8): вместо неё встроенная диктовка; внешнюю программу распознавания можно использовать как раньше, у неё своя клавиша.',
      'Справка: разделы сворачиваются, вверху мини-навигатор по разделам.',
    ] },
    { v: '0.6.0', date: '15–16.12.2026', items: [
      'Проводник: режим таблицы с колонками, сортировкой и группировкой; копирование, перенос, переименование, удаление в корзину, групповые операции, горячие клавиши как в Windows.',
      'Одна или две панели с регулируемой границей; просмотр текста, csv, Excel и изображений; перетаскивание файлов мышью; строка пути, куда можно вставить путь.',
      'Быстрые переходы (закреплённые папки) в шапке и цветные значки типов файлов.',
    ] },
    { v: '0.5.0', date: '12–14.12.2026', items: [
      'Вкладки: перетаскивание с замком, группировка по проектам, экспорт и импорт списка.',
      'Если оболочку убили извне (например, обновление PowerShell из Store), панель перезапускается, агент возвращается.',
      'Окно «Справка»: инструкция и история версий.',
    ] },
    { v: '0.4.0', date: '09–10.12.2026', items: [
      'Интерфейс на русском, украинском и английском; язык по умолчанию как в Windows, выбор в настройках.',
      'Базы данных: дерево со всеми базами PostgreSQL-сервера, импорт логинов из DBeaver, вкладки таблиц и SQL, сохранённые запросы, фильтры и сортировка столбцов, поиск по именам баз.',
    ] },
    { v: '0.3.0', date: '08.12.2026', items: [
      'Просмотр баз данных: SQLite и PostgreSQL, правка ячеек с подтверждением, выгрузка в CSV.',
      'Своё контекстное меню (копировать, вставить, выделить всё, очистить), копирование при выделении.',
      'Сворачиваемая панель вкладок, значки агентов на вкладках; исправление высоты окна при развороте.',
    ] },
    { v: '0.2.0', date: '07.12.2026', items: [
      'Возврат разговоров агентов после перезапуска, сохранение экранов панелей.',
      'Ввод-вывод терминала в отдельных потоках — приложение больше не зависает; диагностика зависаний.',
      'Исправления: Shift+Enter, прокрутка, мигание при смене вкладки; переключатель WebGL, кнопка «в конец», окно горячих клавиш.',
    ] },
    { v: '0.1.0', date: '24.11 – 01.12.2026', items: [
      'Первая версия на Tauri 2 и xterm.js: вкладки, панели, проводник, история команд и избранное.',
      'Инструменты: JSON, сравнение JSON, Parquet, Unix-время, HTTP.',
      'Три темы, встроенные шрифты, окно настроек, самообновление с GitHub, DEV и PROD копии.',
    ] },
  ],
};

const UK: Pack = {
  guide: [
    { h: 'Вкладки та панелі', items: [
      'Нова вкладка — `Ctrl+T` або `+` над списком. Закрити — `Ctrl+W` (завжди питає, щоб не обірвати агента).',
      'Розділити панель: `Ctrl+Shift+D` (праворуч), `Ctrl+Shift+E` (вниз); між панелями — `Alt+стрілки`. Вкладки — `Ctrl+Tab`, `Ctrl+1..9`.',
      'Перетягніть вкладку мишею, щоб змінити порядок. Замок у ⚙ вимикає перетягування, щоб не переставити випадково.',
      'Групування за проєктами: вкладки однієї теки стають поруч (кнопка в ⚙, за бажанням — кнопка над списком вкладок).',
      'Вкладки, теки та екрани панелей запам’ятовуються після перезапуску.',
    ] },
    { h: 'Агенти (claude, mlai, codex…)', items: [
      'MiniTerm запам’ятовує, який агент запущений у панелі, і після перезапуску пропонує повернути розмову (`--continue` / `--resume`).',
      'Режим — у ⚙: питати / повертати самі / не повертати. Якщо оболонку вбито ззовні, панель перезапускається і агент повертається.',
      'На вкладці видно значок запущеного агента.',
    ] },
    { h: 'Перенесення списку вкладок в іншу копію', items: [
      '⚙ → «Система» → «Список вкладок»: «Експорт» кладе файл у «Завантаження», «Імпорт…» додає вкладки з файлу до поточних.',
      'Галочка «З агентами» вирішує, чи переносити інформацію про запущених агентів (тоді запропонує повернути розмови).',
    ] },
    { h: 'Панелі та пошук', items: [
      'Ліва панель — `Ctrl+B`, провідник — `Ctrl+Shift+B`, інструменти праворуч — `Ctrl+Shift+J`. Між блоками (термінал, вкладки, провідник, інструменти) — `Ctrl+F6` / `Ctrl+Shift+F6`; у вікнах Tab не виходить назовні, стрілки та Enter працюють у меню й діалогах, Esc закриває.',
      'Пошук в історії команд і обране — `Ctrl+R` (Tab перемикає вкладки, `Ctrl+D` — в обране).',
      'У дереві провідника: клік — відкрити, подвійний клік — `cd` у теку або вставлення шляху.',
    ] },
    { h: 'Провідник', items: [
      'Сортування як у Windows: за назвою, типом і розширенням папки йдуть першими; за датою і розміром папки змішуються з файлами. Перший клік по «Розмір», «Створено», «Змінено» сортує від більшого й новішого до меншого — так останній завантажений файл одразу вгорі.',
      'Пошук набором: просто друкуйте початок назви в списку (працює і при неправильній розкладці); повтор тієї ж літери переходить до наступної назви на неї. Групування, «Приховані файли та папки» (за замовчуванням показані) і «Розміри папок» (за замовчуванням вимкнені, рахуються у фоні) — в меню «Колонки».',
      'Два режими: дерево і таблиця (кнопка в шапці панелі). У таблиці — колонки «Назва» (завжди), «Розширення», «Тип», «Розмір», «Створено», «Змінено»: правий клік по заголовку вмикає й вимикає колонки; клік по заголовку — сортування, список «Групування» — за типом або розширенням.',
      'Виділення: клік, `Ctrl`+клік, `Shift`+клік і `Shift`+стрілки, `Ctrl+A`. Операції над групою: `Ctrl+C` / `Ctrl+X` / `Ctrl+V`, `F2` — перейменувати, `F7` або `Ctrl+Shift+N` — нова тека, `Del` — у кошик, `Shift+Del` — видалити назавжди (з підтвердженням).',
      'Переходи: `Enter` — відкрити, `Backspace` або `Alt+↑` — на рівень вгору, `Alt+←` / `Alt+→` — назад і вперед; `F4`, `Ctrl+L` або `Alt+D` — рядок шляху, у нього можна вставити шлях до теки чи файлу й натиснути `Enter`. `F3` або `Ctrl+F` — фільтр за назвою.',
      'Клік по файлу показує перегляд (при двох екранах — під кожною панеллю) (текст, csv, Excel, зображення) під таблицею; межу можна тягнути, око ховає перегляд. Подвійний клік відкриває файл програмою Windows, як у звичайному провіднику. Ширину панелі поруч із терміналом тягнуть за край.',
      'Дві панелі: кнопка «дві панелі» в шапці; межа між ними тягнеться (частка у відсотках). `Tab` — перемкнути панель, `F5` — копіювати в іншу панель, `F6` — перемістити. Файли можна перетягнути мишею в теку, в іншу панель або на швидкий перехід (`Ctrl` — копіювати).',
      'Швидкі переходи в шапці: Завантаження, Робочий стіл, Документи та ваші теки. Зірка закріплює або відкріплює поточну теку; правий клік по ярлику — перейменувати, посунути, прибрати. Що не вмістилося — у «⋯» разом із недавніми теками; там само «Повернути системні теки». Видалена тека зникає зі списку, тека на відключеному диску ховається до його повернення.',
      'Відкриті теки пам’ятаються, поки застосунок запущений; після виходу — ні. Правий клік по файлу: відкрити, вставити шлях або `cd` у термінал, копіювати шлях.',
    ] },
    { h: 'Інструменти', items: [
      'JSON, порівняння JSON, Parquet, Unix-час, HTTP-клієнт, перегляд баз даних (SQLite і PostgreSQL), зовнішні плагіни з теки `plugins`.',
      'Ширину панелі можна тягнути за лівий край; кнопка «на всю робочу область» розгортає її поверх терміналу.',
    ] },
    { h: 'Диктування (голосовий ввід)', items: [
      'Кнопка мікрофона в шапці (`Ctrl+Alt+D`, клавішу можна змінити): клік — запис, другий клік — текст вставиться в термінал. Мітка мови на кнопці (`Ctrl+Alt+L`) перемикає UK / RU / EN / AUTO. Esc скасовує запис.',
      'Акаунти Groq, OpenAI, Mistral, Cloudflare Workers AI, Azure AI Speech або власний сервер додаються в ⚙ → «Диктування»; можна кілька акаунтів одного провайдера, вони чергуються або підміняють один одного при ліміті. Ключі зберігаються в диспетчері облікових даних Windows. Там само словник, заміни та перевірка мікрофона.',
      'Можна користуватися і зовнішньою програмою розпізнавання мовлення (вона має власну гарячу клавішу — MiniTerm їй не заважає) або локальною моделлю, підключивши її як «Власний сервер».',
    ] },
    { h: 'Налаштування (⚙)', items: [
      'Вікно налаштувань завжди одного розміру: ліворуч розділи (Оформлення, Свята й улюбленці, Термінал, Вкладки й панелі, Диктування, Система), угорі — пошук по всіх налаштуваннях (Esc очищає його).',
      '18 тем у п\'яти групах (базові, пастельні темні й світлі, ретро NC / DOS, футуризм і кіберпанк): кольори інтерфейсу та 16 кольорів терміналу. Кнопка «Копіювати кольори PSReadLine» дає рядки для профілю PowerShell, щоб колір команди збігся з темою.',
      'Мова (за замовчуванням як у Windows; змінюється після перезапуску), 14 шрифтів терміналу (ним же набрані шляхи, імена файлів у провіднику, SQL-запити й результати, пошук по історії команд; усе інше — шрифтом інтерфейсу; у частини немає кирилиці — ці літери беруться з JetBrains Mono), окремий шрифт інтерфейсу зі списку шрифтів з кирилицею та близькими розмірами (Manrope, Inter, Roboto, Open Sans, Noto Sans, PT Sans, Fira Sans, Rubik, Golos Text, Onest, Nunito Sans, IBM Plex Sans, Source Sans 3, Segoe UI), розмір, міжрядковий інтервал, курсор, щільність.',
      'Копіювання: `Ctrl+C` при виділенні, `Ctrl+Shift+C` завжди; можна ввімкнути копіювання при виділенні. Права кнопка — власне меню.',
      '`Ctrl+=` / `Ctrl+-` / `Ctrl+0` — розмір шрифту. «Скинути розкладку» повертає вкладки й панелі за замовчуванням.',
    ] },
    { h: 'Оновлення', items: [
      '⚙ → «Перевірити оновлення» або зелена кнопка в шапці. DEV-збірка не оновлюється. Бейдж версії в шапці показує DEV/PROD, версію і час збірки.',
    ] },
  ],
  rel: [
    { v: '0.7.29', date: '21.12.2026', items: [
      'Довідка: нова вкладка «Плагіни» — інструкція до кожного плагіна; якщо плагіна немає, інструкція все одно видна з позначкою «не встановлено» і кнопкою теки плагінів.',
      'Вікно запам’ятовує розмір, положення і «розгорнуто» та відкривається таким самим.',
      'Провайдери: перенесення ключів і налаштувань на інший комп’ютер одним зашифрованим файлом (експорт/імпорт у меню плагіна).',
    ] },
    { v: '0.7.28', date: '21.12.2026', items: [
      'Інструменти у вузькій панелі: стрічка вкладок гортається коліщатком і жестом, біля краю видно згасання, обраний інструмент завжди в зоні видимості.',
      'Агенти з пулу провайдерів: мітка «Пул провайдерів» в окремій смузі над терміналом, кнопка «Змінити ключ» перезапускає агента з наступним ключем і продовжує розмову, ключі агента можна позначати по одному, OpenCode запускається з обраною ★ моделлю.',
    ] },
    { v: '0.7.4', date: '18.12.2026', items: [
      'Оформлення та свята: одноколірні малюнки по краях вікна (сніг, сердечка…), колір береться з теми, не заважають роботі й не ловлять кліки. Набори — файли .js у теці плагінів; кнопка «Завантажити набори…» бере їх із каталогу на GitHub; у списку «Показувати» обирається одне: авто за святами, нічого, набір або улюбленець (кішка, собака, павучок ходять уздовж краю вікна); набір — статика / рух; плюс прозорість, швидкість, щільність і колір (⚙ → Зовнішній вигляд).',
      'Налаштування → Теми: «Фон термінала» (як у темі, чорний, білий, кольори палітри теми або свій) і повзунок «Гамма фону» (затемнити / освітлити); MiniTerm відповідає програмам на запит кольору фону, тому у світлих темах Claude Code не малює темні смуги (у ньому /theme → auto). Диктування: кнопка ▾ згортає налаштування акаунта (ховає Account ID і ключ), прапорець вимикає акаунт; виправлено помилку мови у Cloudflare.',
      'Диктування: нові провайдери Cloudflare Workers AI (Whisper, 10 000 Neurons на день безкоштовно; потрібні Account ID і токен) та Azure AI Speech (Fast Transcription; ім’я ресурсу і ключ) — запасні варіанти; провайдер Google Gemini прибрано (неробочий), його акаунти видаляються при запуску.',
      'Дизайн з AI Studio: 18 тем (пастельні, Norton Commander, DOS, кіберпанк) і 14 вбудованих шрифтів терміналу; кнопка «Копіювати кольори PSReadLine».',
      'Провідник: режими вигляду — «Докладно», «Список», «Значки» та «Великі значки» (кнопка «Вигляд» на панелі; у кожної з двох панелей свій режим); стрілки рухаються по сітці, сортування — у тому ж меню.',
      'Запуск: агенти на прихованих вкладках відновлюються по черзі, а не всі разом (вікно більше не зависає); у куті панелі видно «Запуск агента… N с», через 20 секунд без відповіді — попередження з кнопками «Чекати» і «Перезапустити»; текст, вставлений під час запуску, враховується в плашці. Журнал налагодження за замовчуванням вимкнено.',
      'Диктування: модель акаунта обирається зі списку (за замовчуванням у Groq тепер точна whisper-large-v3, колишні акаунти з turbo переключено один раз; «Інша модель…» — будь-яка назва); кнопка одразу показує «…», поки відкривається мікрофон; шрифт терміналу застосовується й у провіднику, SQL, JSON, HTTP; окремий шрифт інтерфейсу.',
      'Інструмент «БД»: замість кольорових емодзі (зберегти, запити, ключ, замок, тека) — тонкі значки зі спільного набору.',
    ] },
    { v: '0.7.3', date: '17.12.2026', items: [
      'Провідник: панель інструментів у вузькій панелі більше не переноситься на другий рядок і не налазить на заголовок таблиці.',
    ] },
    { v: '0.7.2', date: '17.12.2026', items: [
      'Оновлення: після підміни застосунок сам запускає нову версію (раніше це робив фоновий помічник, який не завжди спрацьовував). Усі кроки пишуться в update.log.',
    ] },
    { v: '0.7.1', date: '17.12.2026', items: [
      'Журнал оновлення update.log (у папці даних застосунку): кожен крок перевірки, завантаження та підміни, а також робота фонового помічника — для розбору невдалих оновлень.',
      'Нотатки про оновлення показуються мовою інтерфейсу.',
    ] },
    { v: '0.7.0', date: '16–17.12.2026', items: [
      'Оновлення: підміна exe тепер робиться одразу після натискання «Оновити», тож нова версія запускається, навіть якщо фоновий помічник не спрацював.',
      'Диктування: кнопка мікрофона, провайдери Groq / OpenAI / Mistral / Gemini / власний сервер, кілька акаунтів з ротацією, словник і заміни, вибір і перевірка мікрофона, клавіші, що налаштовуються.',
      'Провідник: сортування як у Windows, пошук набором з перемиканням по повторній літері, приховані файли та розміри папок (налаштування в меню «Колонки»), виправлено накладання панелі інструментів на заголовки.',
      'Прибрано кнопку клавіші в шапці (F8): замість неї вбудоване диктування; зовнішню програму розпізнавання можна використовувати як раніше, вона має власну клавішу.',
      'Довідка: розділи згортаються, угорі міні-навігатор по розділах.',
    ] },
    { v: '0.6.0', date: '15–16.12.2026', items: [
      'Провідник: режим таблиці з колонками, сортуванням і групуванням; копіювання, перенесення, перейменування, видалення в кошик, групові операції, гарячі клавіші як у Windows.',
      'Одна або дві панелі з регульованою межею; перегляд тексту, csv, Excel і зображень; перетягування файлів мишею; рядок шляху, куди можна вставити шлях.',
      'Швидкі переходи (закріплені теки) в шапці та кольорові значки типів файлів.',
    ] },
    { v: '0.5.0', date: '12–14.12.2026', items: [
      'Вкладки: перетягування із замком, групування за проєктами, експорт та імпорт списку.',
      'Якщо оболонку вбито ззовні (наприклад, оновлення PowerShell зі Store), панель перезапускається, агент повертається.',
      'Вікно «Довідка»: інструкція та історія версій.',
    ] },
    { v: '0.4.0', date: '09–10.12.2026', items: [
      'Інтерфейс російською, українською та англійською; мова за замовчуванням як у Windows, вибір у налаштуваннях.',
      'Бази даних: дерево з усіма базами PostgreSQL-сервера, імпорт логінів із DBeaver, вкладки таблиць і SQL, збережені запити, фільтри та сортування стовпців, пошук за іменами баз.',
    ] },
    { v: '0.3.0', date: '08.12.2026', items: [
      'Перегляд баз даних: SQLite і PostgreSQL, редагування комірок із підтвердженням, вивантаження в CSV.',
      'Власне контекстне меню (копіювати, вставити, виділити все, очистити), копіювання при виділенні.',
      'Панель вкладок, що згортається, значки агентів на вкладках; виправлення висоти вікна при розгортанні.',
    ] },
    { v: '0.2.0', date: '07.12.2026', items: [
      'Повернення розмов агентів після перезапуску, збереження екранів панелей.',
      'Введення-виведення терміналу в окремих потоках — застосунок більше не зависає; діагностика зависань.',
      'Виправлення: Shift+Enter, прокрутка, блимання при зміні вкладки; перемикач WebGL, кнопка «в кінець», вікно гарячих клавіш.',
    ] },
    { v: '0.1.0', date: '24.11 – 01.12.2026', items: [
      'Перша версія на Tauri 2 та xterm.js: вкладки, панелі, провідник, історія команд і обране.',
      'Інструменти: JSON, порівняння JSON, Parquet, Unix-час, HTTP.',
      'Три теми, вбудовані шрифти, вікно налаштувань, самооновлення з GitHub, DEV і PROD копії.',
    ] },
  ],
};

const EN: Pack = {
  guide: [
    { h: 'Tabs and panes', items: [
      'New tab: `Ctrl+T` or `+` above the list. Close: `Ctrl+W` (always asks, so a running agent is not cut off).',
      'Split a pane: `Ctrl+Shift+D` (right), `Ctrl+Shift+E` (down); move between panes with `Alt+arrows`. Tabs: `Ctrl+Tab`, `Ctrl+1..9`.',
      'Drag a tab with the mouse to reorder. The lock in ⚙ turns dragging off so nothing is moved by accident.',
      'Group by project: tabs of the same folder end up together (button in ⚙, optionally a button above the tab list).',
      'Tabs, folders and pane screens are remembered across restarts.',
    ] },
    { h: 'Agents (claude, mlai, codex…)', items: [
      'MiniTerm remembers which agent runs in a pane and offers to bring the conversation back after a restart (`--continue` / `--resume`).',
      'Mode is in ⚙: ask / restore automatically / do not restore. If the shell is killed from outside, the pane restarts and the agent comes back.',
      'A tab shows the badge of the running agent.',
    ] },
    { h: 'Moving the tab list to another copy', items: [
      '⚙ → "System" → "Tab list": "Export" puts a file in Downloads, "Import…" adds the tabs from a file to the current ones.',
      '"With agents" decides whether the running-agent info is carried over (you are then offered to restore conversations).',
    ] },
    { h: 'Panels and search', items: [
      'Left panel: `Ctrl+B`, explorer: `Ctrl+Shift+B`, tools on the right: `Ctrl+Shift+J`. Between blocks (terminal, tabs, explorer, tools): `Ctrl+F6` / `Ctrl+Shift+F6`; in windows Tab stays inside, arrows and Enter work in menus and dialogs, Esc closes.',
      'Command history search and favourites: `Ctrl+R` (Tab switches tabs, `Ctrl+D` adds to favourites).',
      'Explorer tree: click to open, double-click to `cd` into a folder or insert a path.',
    ] },
    { h: 'Explorer', items: [
      'Windows-style sorting: by name, type and extension the folders come first; by date and size folders mix in with files. The first click on "Size", "Created", "Modified" sorts from largest / newest, so the latest download is at the top.',
      'Type-ahead: just type the start of a name in the list (works with the wrong keyboard layout too); repeating the same letter jumps to the next name with it. Grouping, "Hidden files and folders" (shown by default) and "Folder sizes" (off by default, computed in the background) are in the "Columns" menu.',
      'Two modes: tree and table (button in the panel header). The table has "Name" (always), "Extension", "Type", "Size", "Created" and "Modified" columns: right-click the header to show or hide columns; click a header to sort; the "Grouping" list groups by type or extension.',
      'Selection: click, `Ctrl`+click, `Shift`+click and `Shift`+arrows, `Ctrl+A`. Group operations: `Ctrl+C` / `Ctrl+X` / `Ctrl+V`, `F2` rename, `F7` or `Ctrl+Shift+N` new folder, `Del` to the Recycle Bin, `Shift+Del` delete permanently (asks first).',
      'Navigation: `Enter` open, `Backspace` or `Alt+↑` up one level, `Alt+←` / `Alt+→` back and forward; `F4`, `Ctrl+L` or `Alt+D` focus the path field, where you can paste a folder or file path and press `Enter`. `F3` or `Ctrl+F` filters by name.',
      'Clicking a file shows a preview (in two-screen mode under each panel) (text, csv, Excel, images) under the table; drag the border, the eye hides the preview. Double-click opens the file with the Windows program, like the regular Explorer. Drag the edge to resize the panel next to the terminal.',
      'Two panels: the "two panels" button in the header; drag the border between them (percentage split). `Tab` switches panels, `F5` copies to the other panel, `F6` moves. Drag files with the mouse into a folder, the other panel or a quick link (`Ctrl` copies).',
      'Quick links in the header: Downloads, Desktop, Documents and your own folders. The star pins or unpins the current folder; right-click a chip to rename, move or remove it. What does not fit goes into "⋯" together with recent folders, and "Restore system folders" is there too. A deleted folder drops out of the list; a folder on a disconnected drive is hidden until the drive returns.',
      'Open folders are remembered while the app runs, not after exit. Right-click a file: open, insert the path or `cd` into the terminal, copy the path.',
    ] },
    { h: 'Tools', items: [
      'JSON, JSON diff, Parquet, Unix time, HTTP client, database viewer (SQLite and PostgreSQL), external plugins from the `plugins` folder.',
      'Drag the left edge to resize the panel; the "full work area" button expands it over the terminal.',
    ] },
    { h: 'Dictation (voice input)', items: [
      'Microphone button in the header (`Ctrl+Alt+D`, the key can be changed): click to record, click again to insert the text into the terminal. The language tag on the button (`Ctrl+Alt+L`) switches UK / RU / EN / AUTO. Esc cancels the recording.',
      'Add Groq, OpenAI, Mistral, Cloudflare Workers AI, Azure AI Speech or your own server accounts in ⚙ → "Dictation"; several accounts of one provider rotate or cover for each other on a limit. Keys are kept in the Windows Credential Manager. Vocabulary, replacements and a microphone test are there too.',
      'You can also use an external speech-recognition program (it has its own hotkey, MiniTerm does not interfere) or a local model connected as "Own server".',
    ] },
    { h: 'Settings (⚙)', items: [
      'The settings window keeps one size: sections on the left (Appearance, Holidays and pets, Terminal, Tabs and panes, Dictation, System) and a search box over all settings (Esc clears it).',
      '18 themes in five groups (core, pastel dark and light, retro NC / DOS, futurism and cyberpunk): interface colours and the 16 terminal colours. The "Copy PSReadLine colours" button gives lines for your PowerShell profile so the command colours match the theme.',
      'Language (follows Windows by default; applies after a restart), 14 terminal fonts (also used for paths, file names in the explorer, SQL queries and results and the command history search; everything else uses the interface font; some have no Cyrillic — those letters come from JetBrains Mono), a separate interface font from a list of fonts with Cyrillic and similar metrics (Manrope, Inter, Roboto, Open Sans, Noto Sans, PT Sans, Fira Sans, Rubik, Golos Text, Onest, Nunito Sans, IBM Plex Sans, Source Sans 3, Segoe UI), size, line height, cursor, density.',
      'Copy: `Ctrl+C` with a selection, `Ctrl+Shift+C` always; copy-on-select is optional. Right click opens its own menu.',
      '`Ctrl+=` / `Ctrl+-` / `Ctrl+0` change the font size. "Reset layout" restores the default tabs and panes.',
    ] },
    { h: 'Updates', items: [
      '⚙ → "Check for updates" or the green button in the header. A DEV build does not update. The version badge in the header shows DEV/PROD, the version and the build time.',
    ] },
  ],
  rel: [
    { v: '0.7.29', date: '2026-12-21', items: [
      'Help: a new "Plugins" tab with a guide for every plugin; a missing plugin still shows its guide marked "not installed" with a plugins-folder button.',
      'The window remembers its size, position and maximized state and opens the same way.',
      'Providers: keys and settings move to another computer in one encrypted file (export/import in the plugin menu).',
    ] },
    { v: '0.7.28', date: '2026-12-21', items: [
      'Tools in a narrow panel: the tab strip scrolls with the wheel or a swipe, fades show hidden tabs at the edges, the chosen tool is always scrolled into view.',
      'Agents from the provider pool: the "Provider pool" label sits in its own strip above the terminal, a "Switch key" button restarts the agent with the next key and continues the chat, the agent\'s keys can be ticked one by one, OpenCode starts with the ★ model.',
    ] },
    { v: '0.7.4', date: '2026-12-18', items: [
      'Decorations and holidays: single-colour drawings along the window edges (snow, hearts…), coloured from the theme, never in the way and click-through. Packs are .js files in the plugins folder; the “Download packs…” button fetches them from the GitHub catalogue; pick one thing in the «Show» list: auto by holidays, nothing, a pack or a pet (cat, dog, spider walk along the window edge; a special mode makes them gnaw a bone, drink milk or catch flies in a web); a pack can be static or moving; plus opacity, speed, density and colour (⚙ → Appearance).',
      'Settings → Themes: «Terminal background» (as in theme, black, white, theme palette colours or your own) and a «Background gamma» slider (darken / lighten); MiniTerm answers programs’ background-colour query, so Claude Code no longer paints dark bars in light themes (set /theme → auto there). Dictation: the ▾ button collapses an account’s settings (hides the Account ID and key), the checkbox disables an account; fixed the Cloudflare language error.',
      'Dictation: new providers Cloudflare Workers AI (Whisper, 10,000 Neurons a day free; needs an Account ID and a token) and Azure AI Speech (Fast Transcription; resource name and key) — fallbacks; the Google Gemini provider was removed (not working), its accounts are dropped on start.',
      'AI Studio design: 18 themes (pastel, Norton Commander, DOS, cyberpunk) and 14 bundled terminal fonts; a "Copy PSReadLine colours" button.',
      'Explorer: view modes — Details, List, Icons and Large icons (the "View" button on the panel; each of the two panels has its own mode); arrow keys move across the grid, sorting is in the same menu.',
      'Startup: agents on hidden tabs are restored one after another instead of all at once (the window no longer freezes); a corner badge shows "Starting agent… N s", and after 20 s without a response it warns with Wait / Restart buttons; text pasted while it starts is counted in the badge. The debug log is off by default.',
      'Dictation: the account model is picked from a list (Groq now defaults to the more accurate whisper-large-v3; older accounts on turbo were switched once; "Other model…" accepts any name); the button shows "…" at once while the microphone opens; the terminal font is also used in the explorer, SQL, JSON, HTTP; a separate interface font.',
      'DB tool: thin icons from the shared set instead of colour emoji (save, queries, key, lock, folder).',
    ] },
    { v: '0.7.3', date: '2026-12-17', items: [
      'Explorer: in a narrow panel the toolbar no longer wraps onto a second row over the table header.',
    ] },
    { v: '0.7.2', date: '2026-12-17', items: [
      'Update: after the swap the app starts the new version itself (the background helper that used to do it did not always work). Every step is written to update.log.',
    ] },
    { v: '0.7.1', date: '2026-12-17', items: [
      'Update log update.log (in the app data folder): every step of the check, download and swap plus the background helper, for diagnosing failed updates.',
      'Release notes in the update dialog are shown in the interface language.',
    ] },
    { v: '0.7.0', date: '2026-12-16 – 12-17', items: [
      'Update: the exe swap now happens immediately when you click Update, so the new version starts even if the background helper fails.',
      'Dictation: a microphone button, Groq / OpenAI / Mistral / Gemini / own-server providers, several accounts with rotation, vocabulary and replacements, microphone choice and test, configurable keys.',
      'Explorer: Windows-style sorting, type-ahead that cycles on a repeated letter, hidden files and folder sizes (settings in the "Columns" menu), the toolbar no longer overlaps the column headers.',
      'The header key button (F8) is gone: built-in dictation replaces it; an external speech-recognition program can still be used as before, with its own hotkey.',
      'Help: sections collapse, with a mini navigator at the top.',
    ] },
    { v: '0.6.0', date: '2026-12-15 – 12-16', items: [
      'Explorer: table mode with columns, sorting and grouping; copy, move, rename, delete to the Recycle Bin, group operations, Windows-style hotkeys.',
      'One or two panels with an adjustable border; preview of text, csv, Excel and images; mouse drag and drop; a path field where a path can be pasted.',
      'Quick links (pinned folders) in the header and coloured file-type icons.',
    ] },
    { v: '0.5.0', date: '2026-12-12 – 12-14', items: [
      'Tabs: drag to reorder with a lock, group by project, export and import of the list.',
      'If the shell is killed from outside (e.g. the Store updating PowerShell), the pane restarts and the agent comes back.',
      'Help window: guide and version history.',
    ] },
    { v: '0.4.0', date: '2026-12-09 – 12-10', items: [
      'Interface in Russian, Ukrainian and English; the language follows Windows by default, selectable in settings.',
      'Databases: tree with all databases of a PostgreSQL server, DBeaver login import, table and SQL tabs, saved queries, column filters and sorting, search by database name.',
    ] },
    { v: '0.3.0', date: '2026-12-08', items: [
      'Database viewer: SQLite and PostgreSQL, cell editing with confirmation, CSV export.',
      'Own context menu (copy, paste, select all, clear), copy on select.',
      'Collapsible tab panel, agent badges on tabs; window height fixed when maximized.',
    ] },
    { v: '0.2.0', date: '2026-12-07', items: [
      'Agent conversations are restored after a restart; pane screens are kept.',
      'Terminal I/O on dedicated threads — the app no longer hangs; hang diagnostics.',
      'Fixes: Shift+Enter, scrolling, flash on tab switch; WebGL switch, "to bottom" button, hotkey sheet.',
    ] },
    { v: '0.1.0', date: '2026-11-24 – 12-01', items: [
      'First version on Tauri 2 and xterm.js: tabs, panes, explorer, command history and favourites.',
      'Tools: JSON, JSON diff, Parquet, Unix time, HTTP.',
      'Three themes, bundled fonts, settings window, self-update from GitHub, DEV and PROD copies.',
    ] },
  ],
};


/** Plugin guides: shown in their own "Plugins" tab. A plugin that is not installed still has its guide, marked as not installed. */
type PlugDoc = { id: string; h: string; items: string[]; how?: string };
const PLUG: Record<Lang, PlugDoc[]> = {
  ru: [
    { id: 'providers', h: 'Провайдеры (ключи агентов и LLM)', how: 'Плагин внутренний: файл `providers.plugin.js` кладётся в папку плагинов (кнопка ниже), затем перезапустите MiniTerm. Ключи при этом остаются в диспетчере учётных данных Windows.', items: [
      'Хранит API-ключи провайдеров (NVIDIA, Groq, OpenRouter, Z.ai, Kilo, OpenCode Zen и др.) в диспетчере учётных данных Windows; на диск и в экран ключ целиком не попадает, видны только начало и конец.',
      'Карточка провайдера: вкладки «Ключи» (проверка, замена, участие в ротации), «Модели» (список модели тарифа, роли ○ ● ★ ▽, проба ▶) и «API» (адрес и формат, если провайдер что-то изменил).',
      'Роли моделей: ★ основная, ● в ротации, ▽ запасная (берётся, только если остальные не отвечают), ○ выключена.',
      '«+ Агент» создаёт запуск в три шага: провайдер, какой агент (OpenCode, Claude и т. д.), как брать ключ. «Запустить» открывает новую вкладку и передаёт ключ только этой вкладке; «Сменить ключ» перезапускает агента со следующим ключом и продолжает беседу.',
      'Лимиты считаются на ключ или аккаунт, а не на программу: другой агент с тем же ключом лимит не увеличит.',
      'Перенос на другой компьютер: меню «⋯» → «Экспорт ключей в файл» собирает ключи и настройки (провайдеры, агенты, ключи агентов) в один файл `.mtkeys`, зашифрованный паролем (AES-256, не короче 8 символов). На другом компьютере: «Импорт из зашифрованного файла». Пароль передавайте отдельно от файла, после импорта файл удалите. Нужна версия MiniTerm с этой функцией на обоих компьютерах.',
    ] },
    { id: 'install', h: 'Установления (сборки и обновления)', how: 'Плагин внутренний: файл `install.plugin.js` кладётся в папку плагинов, затем перезапустите MiniTerm.', items: [
      'Ставит выбранную версию из архивов в папке загрузок, показывает, что изменится перед обновлением, и убирает устаревшее.',
      'Пути и режимы настраиваются в самом плагине.',
    ] },
    { id: 'json', h: 'JSON', items: ['Просмотр и форматирование JSON деревом и текстом; вставьте текст или откройте файл.'] },
    { id: 'jsondiff', h: 'Сравнение JSON', items: ['Показывает различия двух JSON: вставьте левую и правую часть.'] },
    { id: 'parquet', h: 'Parquet', items: ['Открывает файлы `.parquet` как таблицу.'] },
    { id: 'time', h: 'Unix-время', items: ['Переводит Unix-время в дату и обратно.'] },
    { id: 'http', h: 'HTTP (тест API)', items: ['Собирает запрос (метод, адрес, параметры, заголовки, тело), отправляет и показывает ответ; запросы можно сохранять.'] },
    { id: 'db', h: 'БД', items: ['SQLite и PostgreSQL: дерево баз, таблицы и SQL-вкладки, сохранённые запросы, экспорт в CSV.'] },
  ],
  uk: [
    { id: 'providers', h: 'Провайдери (ключі агентів і LLM)', how: 'Плагін внутрішній: файл `providers.plugin.js` кладеться в теку плагінів (кнопка нижче), потім перезапустіть MiniTerm. Ключі при цьому лишаються в диспетчері облікових даних Windows.', items: [
      'Зберігає API-ключі провайдерів (NVIDIA, Groq, OpenRouter, Z.ai, Kilo, OpenCode Zen тощо) у диспетчері облікових даних Windows; на диск і на екран ключ повністю не потрапляє, видно лише початок і кінець.',
      'Картка провайдера: вкладки «Ключі» (перевірка, заміна, участь у ротації), «Моделі» (список моделей тарифу, ролі ○ ● ★ ▽, проба ▶) і «API» (адреса й формат, якщо провайдер щось змінив).',
      'Ролі моделей: ★ основна, ● у ротації, ▽ запасна (береться, лише коли решта не відповідає), ○ вимкнена.',
      '«+ Агент» створює запуск у три кроки: провайдер, який агент (OpenCode, Claude тощо), як брати ключ. «Запустити» відкриває нову вкладку і передає ключ лише їй; «Змінити ключ» перезапускає агента з наступним ключем і продовжує розмову.',
      'Ліміти рахуються на ключ чи акаунт, а не на програму: інший агент з тим самим ключем ліміт не збільшить.',
      'Перенесення на інший комп’ютер: меню «⋯» → «Експорт ключів у файл» збирає ключі й налаштування (провайдери, агенти, ключі агентів) в один файл `.mtkeys`, зашифрований паролем (AES-256, не коротший за 8 символів). На іншому комп’ютері: «Імпорт із зашифрованого файлу». Пароль передавайте окремо від файлу, після імпорту файл видаліть. Потрібна версія MiniTerm із цією функцією на обох комп’ютерах.',
    ] },
    { id: 'install', h: 'Встановлення (збірки й оновлення)', how: 'Плагін внутрішній: файл `install.plugin.js` кладеться в теку плагінів, потім перезапустіть MiniTerm.', items: [
      'Ставить обрану версію з архівів у теці завантажень, показує, що зміниться перед оновленням, і прибирає застаріле.',
      'Шляхи та режими налаштовуються в самому плагіні.',
    ] },
    { id: 'json', h: 'JSON', items: ['Перегляд і форматування JSON деревом і текстом; вставте текст або відкрийте файл.'] },
    { id: 'jsondiff', h: 'Порівняння JSON', items: ['Показує відмінності двох JSON: вставте ліву й праву частину.'] },
    { id: 'parquet', h: 'Parquet', items: ['Відкриває файли `.parquet` як таблицю.'] },
    { id: 'time', h: 'Unix-час', items: ['Переводить Unix-час у дату і навпаки.'] },
    { id: 'http', h: 'HTTP (тест API)', items: ['Збирає запит (метод, адреса, параметри, заголовки, тіло), надсилає і показує відповідь; запити можна зберігати.'] },
    { id: 'db', h: 'БД', items: ['SQLite і PostgreSQL: дерево баз, таблиці й SQL-вкладки, збережені запити, експорт у CSV.'] },
  ],
  en: [
    { id: 'providers', h: 'Providers (agent and LLM keys)', how: 'An internal plugin: put `providers.plugin.js` into the plugins folder (button below) and restart MiniTerm. Your keys stay in the Windows Credential Manager.', items: [
      'Keeps provider API keys (NVIDIA, Groq, OpenRouter, Z.ai, Kilo, OpenCode Zen and others) in the Windows Credential Manager; a whole key never reaches the disk or the screen, only its start and end are shown.',
      'Provider card: tabs "Keys" (check, replace, rotation), "Models" (models of the plan, roles ○ ● ★ ▽, probe ▶) and "API" (address and format if the provider changed something).',
      'Model roles: ★ main, ● in rotation, ▽ reserve (used only when the others do not answer), ○ off.',
      '"+ Agent" creates a launcher in three steps: provider, which agent (OpenCode, Claude…), how to take the key. "Launch" opens a new tab and gives the key to that tab only; "Switch key" restarts the agent with the next key and continues the chat.',
      'Limits are counted per key or account, not per program: another agent with the same key does not add quota.',
      'Moving to another computer: menu «⋯» → «Export keys to a file» packs the keys and settings (providers, agents, agent keys) into one `.mtkeys` file encrypted with a password (AES-256, at least 8 characters). On the other computer use «Import from an encrypted file». Send the password separately from the file and delete the file after importing. Both computers need a MiniTerm version with this feature.',
    ] },
    { id: 'install', h: 'Installs (builds and updates)', how: 'An internal plugin: put `install.plugin.js` into the plugins folder and restart MiniTerm.', items: [
      'Installs the chosen version from the archives in the downloads folder, shows what will change before an update and cleans up stale files.',
      'Paths and modes are set inside the plugin.',
    ] },
    { id: 'json', h: 'JSON', items: ['View and format JSON as a tree or text; paste text or open a file.'] },
    { id: 'jsondiff', h: 'JSON compare', items: ['Shows the differences between two JSON documents: paste the left and the right one.'] },
    { id: 'parquet', h: 'Parquet', items: ['Opens `.parquet` files as a table.'] },
    { id: 'time', h: 'Unix time', items: ['Converts Unix time to a date and back.'] },
    { id: 'http', h: 'HTTP (API test)', items: ['Builds a request (method, address, parameters, headers, body), sends it and shows the answer; requests can be saved.'] },
    { id: 'db', h: 'DB', items: ['SQLite and PostgreSQL: database tree, table and SQL tabs, saved queries, CSV export.'] },
  ],
};
const PLUG_UI: Record<Lang, { on: string; off: string; open: string; deco: string; reload: string; done: string }> = {
  ru: { on: 'установлен', off: 'не установлен', open: 'Открыть папку плагинов', deco: 'Праздники и питомцы: наборы скачиваются в ⚙ → «Праздники и питомцы» → «Скачать наборы…».', reload: 'Обновить плагины', done: 'добавлено {a}, обновлено {u}, убрано {r}' },
  uk: { on: 'встановлено', off: 'не встановлено', open: 'Відкрити теку плагінів', deco: 'Свята й улюбленці: набори завантажуються в ⚙ → «Свята й улюбленці» → «Завантажити набори…».', reload: 'Оновити плагіни', done: 'додано {a}, оновлено {u}, прибрано {r}' },
  en: { on: 'installed', off: 'not installed', open: 'Open plugins folder', deco: 'Holidays and pets: packs are downloaded in ⚙ → "Holidays and pets" → "Download packs…".', reload: 'Reload plugins', done: 'added {a}, updated {u}, removed {r}' },
};

const PACKS: Record<Lang, Pack> = { ru: RU, uk: UK, en: EN };

/** `code` -> <code>, everything else as text */
function inline(el: HTMLElement, s: string) {
  s.split('`').forEach((part, i) => {
    if (i % 2) { const c = document.createElement('kbd'); c.textContent = part; el.append(c); } else el.append(part);
  });
}
function list(items: string[]): HTMLElement {
  const ul = document.createElement('ul'); ul.className = 'hlist';
  for (const s of items) { const li = document.createElement('li'); inline(li, s); ul.append(li); }
  return ul;
}

export function initHelp(opts: { version: () => string; onClose: () => void; installed: () => string[]; reload: () => Promise<{ added: number; updated: number; removed: number }>; openDir: () => void }) {
  const ov = document.getElementById('help')!;
  const pack = PACKS[lang] ?? RU;
  const guide = document.getElementById('help-guide')!;
  const rel = document.getElementById('help-rel')!;
  const plug = document.getElementById('help-plug')!;
  const nav = document.createElement('div'); nav.className = 'hnav';
  const secs: HTMLDetailsElement[] = [];
  const body = document.createElement('div'); body.className = 'hbody';
  pack.guide.forEach((s, i) => {
    const sec = document.createElement('details'); sec.className = 'hsec'; sec.open = i === 0;
    const h = document.createElement('summary'); h.className = 'ksec'; h.textContent = s.h;
    sec.append(h, list(s.items)); body.append(sec); secs.push(sec);
    const chip = document.createElement('button'); chip.className = 'hchip'; chip.textContent = s.h.replace(/\s*\(.*\)$/, '');
    chip.title = s.h;
    chip.onclick = () => { secs.forEach(x => { x.open = x === sec; }); sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    nav.append(chip);
  });
  const all = document.createElement('button'); all.className = 'hchip all'; all.textContent = t('Развернуть всё');
  all.onclick = () => { const open = secs.some(x => !x.open); secs.forEach(x => { x.open = open; }); all.textContent = open ? t('Свернуть всё') : t('Развернуть всё'); };
  nav.append(all);
  guide.append(nav, body);
  const ver = document.createElement('div'); ver.className = 'dimtxt'; ver.id = 'help-ver';
  rel.append(ver);
  for (const r of pack.rel) {
    const sec = document.createElement('div');
    const h = document.createElement('div'); h.className = 'relhead';
    const v = document.createElement('b'); v.textContent = r.v;
    const d = document.createElement('span'); d.className = 'dimtxt'; d.textContent = r.date;
    h.append(v, d); sec.append(h, list(r.items)); rel.append(sec);
  }
  const buildPlugins = () => {
    const ui = PLUG_UI[lang] ?? PLUG_UI.ru, have = new Set(opts.installed());
    plug.replaceChildren();
    const rb = document.createElement('button'); rb.className = 'field'; rb.textContent = ui.reload;
    const rs = document.createElement('span'); rs.className = 'dimtxt'; rs.style.marginLeft = '8px';
    rb.onclick = () => { rb.disabled = true; void opts.reload().then(r => { buildPlugins(); const n = plug.querySelector('.hreload span'); if (n) n.textContent = ui.done.replace('{a}', String(r.added)).replace('{u}', String(r.updated)).replace('{r}', String(r.removed)); }).finally(() => { rb.disabled = false; }); };
    const rrow = document.createElement('div'); rrow.className = 'hreload'; rrow.append(rb, rs); plug.append(rrow);
    for (const d of PLUG[lang] ?? PLUG.ru) {
      const ok = have.has(d.id);
      const sec = document.createElement('details'); sec.className = 'hsec'; sec.open = !ok;
      const h = document.createElement('summary'); h.className = 'ksec'; h.textContent = d.h;
      const st = document.createElement('span'); st.className = 'dimtxt'; st.textContent = ' · ' + (ok ? ui.on : ui.off);
      if (!ok) st.style.color = 'var(--warning)';
      h.append(st); sec.append(h);
      if (!ok) {
        const note = document.createElement('div'); note.className = 'dimtxt'; inline(note, d.how ?? ui.deco);
        const b = document.createElement('button'); b.className = 'field'; b.textContent = ui.open; b.onclick = () => opts.openDir();
        sec.append(note, b);
      }
      sec.append(list(d.items)); plug.append(sec);
    }
    const dn = document.createElement('div'); dn.className = 'dimtxt'; dn.textContent = ui.deco; plug.append(dn);
  };
  const open = (v: boolean) => {
    ov.hidden = !v;
    if (v) buildPlugins();
    if (v) ver.textContent = t('Установлена версия') + ': ' + (opts.version() || '—'); else opts.onClose();
  };
  ov.querySelectorAll<HTMLElement>('.mtab').forEach(tb => {
    tb.onclick = () => {
      ov.querySelectorAll<HTMLElement>('.mtab').forEach(x => x.classList.toggle('on', x === tb));
      guide.hidden = tb.dataset.tab !== 'guide';
      rel.hidden = tb.dataset.tab !== 'rel';
      plug.hidden = tb.dataset.tab !== 'plug';
    };
  });
  document.getElementById('helpClose')!.onclick = () => open(false);
  document.getElementById('btnHelp')!.onclick = () => open(ov.hidden);
  ov.addEventListener('mousedown', ev => { if (ev.target === ov) open(false); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !ov.hidden) { e.preventDefault(); e.stopPropagation(); open(false); } }, true);
}
