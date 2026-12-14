import type { Lang } from './dict';

/**
 * Юридические тексты. Структура — секции с подпунктами, чтобы рендерить их
 * единообразно и давать пользователю прокрутку к нужной статье.
 *
 * Перечислены реальные нормы: 152-ФЗ (РФ), GDPR (ЕС), COPPA (США),
 * CCPA/CPRA (Калифорния), DSA (ЕС), LGPD (Бразилия), а также требования к
 * возрастным ограничениям и правам субъекта данных.
 */

export interface LegalBlock {
  heading: string;
  paragraphs: string[];
  list?: string[];
}

export interface LegalDoc {
  version: string;
  updated: string;
  blocks: LegalBlock[];
}

const ru = {
  privacy: {
    version: '1.1',
    updated: '14.12.2026',
    blocks: [
      {
        heading: '1. Общие положения',
        paragraphs: [
          'Настоящая Политика конфиденциальности (далее — Политика) описывает, какие персональные данные обрабатывает сервис «Семейный архив» (далее — Оператор, Сервис), с какой целью, на каком правовом основании и какие права вам как субъекту персональных данных предоставлены.',
          'Политика разработана в соответствии с Федеральным законом от 27.07.2006 № 152-ФЗ «О персональных данных», Регламентом (ЕС) 2016/679 (GDPR), Калифорнийским законом о защите прав потребителей в редакции CPRA (Cal. Civ. Code § 1798.100 и след.), Законом о защите персональных данных детей в сети (COPPA, 15 U.S.C. §§ 6501–6506), Законом (Бразилия) № 13.709/2018 (LGPD) и Регламентом (ЕС) 2022/2065 (Digital Services Act).',
          'Политика описывает обработку данных, но не заменяет отдельное согласие на обработку персональных данных. До регистрации Пользователь отдельно принимает Пользовательское соглашение и ставит отдельную отметку согласия на обработку персональных данных.',
        ],
      },
      {
        heading: '2. Термины',
        paragraphs: [
          'Персональные данные — любая информация, относящаяся к прямо или косвенно определённому или определяемому физическому лицу (ст. 3 п. 1 152-ФЗ; ст. 4(1) GDPR; § 1798.140 CCPA).',
          'Обработка — любое действие с данными: сбор, запись, систематизация, хранение, уточнение, извлечение, использование, передача, блокирование, удаление, уничтожение (ст. 3 п. 3 152-ФЗ; ст. 4(2) GDPR).',
          'Оператор — лицо, организующее и (или) осуществляющее обработку персональных данных, а также определяющее цели и средства обработки (ст. 3 п. 2 152-ФЗ; ст. 4(7) GDPR — controller).',
          'Субъект данных — физическое лицо, чьи персональные данные обрабатываются (ст. 3 п. 1 152-ФЗ; ст. 4(1) GDPR).',
        ],
      },
      {
        heading: '3. Какие данные мы обрабатываем',
        paragraphs: ['Сервис обрабатывает только те данные, которые вы добровольно предоставляете при регистрации и в ходе использования:'],
        list: [
          'Регистрационные: адрес электронной почты и идентификатор учётной записи. Пароль обрабатывается Supabase Auth; Оператор не получает пароль в открытом виде.',
          'Профильные: имя (ФИО, если указано), дата рождения, аватар, город, биография и публичный идентификатор.',
          'Контент семейного древа: сведения о родственниках (ФИО, даты рождения и смерти, пол, места, фотографии, биографии), связи «родитель — ребёнок», «супруги».',
          'Коммуникационные: текст личных сообщений, метаданные переписки (отправитель, получатель, время), статусы прочтения и загруженные в чат файлы.',
          'Технические: IP-адрес, тип устройства и браузера, язык интерфейса, параметры доступности, события приложения, время последней активности.',
          'Медиа: фотографии и видео, аватар, подписи и описания к публикациям и фотографиям.',
        ],
      },
      {
        heading: '4. Цели и правовые основания обработки',
        paragraphs: [
          'Обработка осуществляется на конкретных правовых основаниях. Отсутствие основания делает обработку незаконной.',
        ],
        list: [
          'Исполнение договора (соглашения): регистрация и вход, ведение профиля и семейного древа, семейного альбома и ленты, обмен сообщениями, хранение фото и видео, восстановление доступа — ст. 6 п. 1 ч. 2 152-ФЗ; ст. 6(1)(b) GDPR.',
          'Ваше согласие: обработка общедоступных и распространяемых внутри семьи персональных данных третьих лиц, публикация записей в ленте, обработка фотографий — ст. 9 152-ФЗ; ст. 6(1)(a), ст. 7 GDPR; ст. 7 I LGPD.',
          'Законные интересы: обеспечение безопасности, предотвращение злоупотреблений, восстановление доступа, ведение статистики отказов — ст. 6(1)(f) GDPR.',
          'Юридическая обязанность: исполнение запросов уполномоченных органов, хранение логов в пределах, установленных законом, — ст. 6 п. 1 ч. 2 пп. 2 152-ФЗ; ст. 6(1)(c) GDPR.',
          'Специальные категории данных (сведения о состоянии здоровья, биографические рассказы о родственниках) обрабатываются исключительно при вашем явном письменном согласии — ст. 10 152-ФЗ; ст. 9(2)(a) GDPR.',
        ],
      },
      {
        heading: '5. Обработка данных родственников (третьих лиц)',
        paragraphs: [
          'Семейное древо по своей природе содержит данные людей, которые не являются пользователями Сервиса. Оператор обрабатывает их исключительно в ваших интересах и под вашу ответственность.',
          'Вы подтверждаете и обязуетесь, что: (а) имеете разрешение соответствующего лица или его законного представителя на внесение его данных; (б) не вносите данные о людях, чьи права могут быть нарушены (в том числе сведения о судимости,health-диагнозы без явного согласия); (в) удалите или исправите данные по требованию этого лица или его представителя.',
          'Субъект данных, не являющийся пользователем, вправе направить Оператору требование об уточнении, блокировании или уничтожении своих сведений (ст. 14, ст. 21 152-ФЗ; ст. 15–17 GDPR). Оператор исполнит такое требование в разумный срок.',
        ],
      },
      {
        heading: '6. Дети и возрастное ограничение',
        paragraphs: [
          'Регистрация в Сервисе доступна только лицам, достигшим 16 лет. Пользователь подтверждает дату рождения при регистрации; возраст проверяется до создания аккаунта.',
          'Регистрация лиц младше 16 лет запрещена независимо от согласия родителя или представителя. При обнаружении такого аккаунта Оператор ограничивает доступ и рассматривает обращение законного представителя для удаления данных.',
        ],
      },
      {
        heading: '7. Хранение, срок и место обработки',
        paragraphs: [
          'Данные аккаунта, семейного древа, сообщений и медиа хранятся в базе данных и объектном хранилище Supabase, используемого Сервисом для аутентификации, базы данных, хранения файлов и realtime-функций. Регион проекта Supabase: [указать фактический регион проекта до публикации Политики].',
          'Данные хранятся, пока аккаунт активен и это необходимо для работы функций Сервиса. При удалении аккаунта данные в базе удаляются через механизм удаления аккаунта; связанные файлы очищаются отдельно в течение 30 дней. Резервные копии очищаются по срокам проекта Supabase; их максимальный срок после удаления аккаунта: [указать подтверждённое значение до публикации Политики].',
          'Данные, которые необходимо сохранить для исполнения обязательных требований закона или защиты прав, хранятся только в требуемом объёме и в течение применимого срока.',
        ],
      },
      {
        heading: '8. Трансграничная передача',
        paragraphs: [
          'Инфраструктура Сервиса может размещаться за пределами вашей страны. Трансграничная передача персональных данных допускается, если страна обеспечения получает адекватный уровень защиты либо применяются надлежащие safeguards.',
          'В смысле ст. 12 152-ФЗ вы даёте отдельное согласие на трансграничную передачу ваших данных. В смысле GDPR передача защищается Стандартными договорными клаузами Комиссии (ст. 46(2)(c) GDPR) и, при необходимости, дополнительными мерами (решение Schrems II, C-311/18).',
          'Страны, в которые может осуществляться передача: США (обработчик Supabase), государства ЕС, а также иные страны, обеспечивающие адекватность защиты по перечню Роскомнадзора и решений Еврокомиссии.',
        ],
      },
      {
        heading: '9. Раскрытие и третьи стороны',
        paragraphs: [
          'Оператор не продаёт персональные данные. Продажа или аренда базы данных пользователей является существенным нарушением Политики.',
          'Данные передаются Supabase как поставщику инфраструктуры (Supabase Auth, база данных, объектное хранилище и realtime-функции). Сведения, выбранные Пользователем для семейного доступа или публикации, становятся доступны соответствующим участникам Сервиса. Уполномоченные органы получают данные только в случаях и порядке, предусмотренных законом.',
          'Список категорий получателей предоставляется по запросу субъекта данных (ст. 8(2)(e) GDPR, ст. 14 152-ФЗ, § 1798.115 CCPA).',
        ],
      },
      {
        heading: '10. Автоматическая обработка и профилирование',
        paragraphs: [
          'Сервис не принимает исключительно автоматизированных решений, порождающих юридические последствия (ст. 22 GDPR, ст. 16 152-ФЗ). Рекомендации по размещению карточек в древе — техническая разводка, не затрагивающая прав субъектов.',
          'Публикация записей в ленте не сопровождается таргетированной рекламой. Рекламные трекеры в Сервисе отсутствуют; при их появлении будет запрошено отдельное согласие (GDPR ст. 6(1)(a); ePrivacy Directive 2002/58/EC ст. 5(3)).',
        ],
      },
      {
        heading: '11. Ваши права',
        paragraphs: ['По запросу, поданному через настройки Сервиса или на контактную почту Оператора, вы вправе:'],
        list: [
          'Получить подтверждение факта обработки и копию своих данных (ст. 14 152-ФЗ; ст. 15 GDPR; § 1798.100 CCPA; ст. 18 LGPD).',
          'Требовать уточнения, блокирования или уничтожения данных (ст. 14, 21 152-ФЗ; ст. 16–17 GDPR; § 1798.105, 1798.130 CCPA).',
          'Получить свои данные в структурированном машиночитаемом формате и перенести их (ст. 18 152-ФЗ; ст. 20 GDPR — право на переносимость).',
          'Отозвать согласие в любой момент; отзыв не влияет на законность обработки до отзыва (ст. 9 п. 2 152-ФЗ; ст. 7(3) GDPR).',
          'Возразить против обработки на основании законных интересов (ст. 21 GDPR).',
          'Подать жалобу в надзорный орган: Роскомнадзор (РФ), национальный орган по защите данных в ЕС, FTC / Генеральный прокурор Калифорнии, ANPD (Бразилия).',
          'Запросить уведомление об утечке данных; Оператор уведомляет Роскомнадзор в течение 24 часов по п. 11 ст. 21 152-ФЗ и субъектов данных без неоправданной задержки по ст. 33–34 GDPR.',
        ],
      },
      {
        heading: '12. Сроки ответа',
        paragraphs: [
          'Контакт по вопросам обработки данных: [указать рабочий email Оператора до публикации Политики]. Ответ предоставляется в срок, установленный применимым законодательством; для запросов по 152-ФЗ — в сроки, предусмотренные ст. 20 этого закона.',
          'Отказ в удовлетворении запроса мотивируется и может быть обжалован в надзорном органе.',
        ],
      },
      {
        heading: '13. Безопасность',
        paragraphs: [
          'Оператор применяет организационные и технические меры защиты: шифрование канала TLS 1.2+, шифрование хранимых паролей bcrypt/argon2, разграничение доступа на уровне строк (PostgreSQL Row-Level Security), изоляцию данных семей по идентификатору владельца, журналирование доступа, регулярное обновление зависимостей, ограничение доступа сотрудников по принципу минимальных привилегий.',
          'Меры соответствуют требованиям ст. 18.1–19 152-ФЗ, Постановления Правительства РФ № 1119 об уровнях защищённости, ст. 32 GDPR и § 1798.81.5(b) Cal. Bus. & Prof. Code (разумные меры безопасности).',
          'Гарантировать абсолютную защищёность любых данных невозможно. При выявлении утечки, порождающей риск для прав субъектов, Оператор уведомит надзорный орган и субъектов в сроки, указанные в п. 11.',
        ],
      },
      {
        heading: '14. Cookies и локальное хранилище',
        paragraphs: [
          'Сервис использует локальное хранилище браузера для сохранения выбранных вами темы, языка и параметров доступности, а также технические cookies для сессии авторизации. Аналитические и рекламные трекеры не подключены.',
          'Отключение технических cookies сделает невозможным вход в аккаунт.',
        ],
      },
      {
        heading: '15. Изменения Политики',
        paragraphs: [
          'Оператор вправе изменять Политику. Существенные изменения (новые цели, новые категории получателей, новая трансграничная передача) вводятся только с получением нового согласия пользователя; уведомление отображается при первом входе после публикации.',
          'Продолжение использования Сервиса после принятия вами обновлённой Политики означает согласие с ней.',
        ],
      },
    ],
  } satisfies LegalDoc,

  pdConsent: {
    version: '1.0',
    updated: '14.12.2026',
    blocks: [
      {
        heading: '1. Оператор и форма согласия',
        paragraphs: [
          'Я, пользователь, добровольно, конкретно, информированно и однозначно даю отдельное согласие на обработку моих персональных данных Оператором сервиса «Семейный архив»: [указать ФИО/наименование, адрес и рабочий email Оператора до публикации документа].',
          'Это согласие является отдельным документом и не заменяет Пользовательское соглашение или Политику обработки персональных данных. Согласие фиксируется отдельной отметкой при регистрации, вместе с редакцией документа и временем принятия.',
        ],
      },
      {
        heading: '2. Персональные данные',
        paragraphs: ['Согласие распространяется на данные, которые я предоставляю или создаю при использовании Сервиса:'],
        list: [
          'адрес электронной почты, идентификатор аккаунта, имя/ФИО, дата рождения, аватар и сведения профиля;',
          'семейное древо, сведения о родственниках и связи между карточками, внесённые мной;',
          'текст и метаданные личных сообщений, а также файлы, отправленные в чат;',
          'фотографии, видео, подписи, публикации и медиафайлы, которые я загружаю;',
          'технические сведения, необходимые для входа, безопасности и работы Сервиса.',
        ],
      },
      {
        heading: '3. Цели обработки',
        paragraphs: ['Данные обрабатываются для регистрации и аутентификации, создания и поддержки профиля, семейного древа и альбома, обмена сообщениями и медиа, обеспечения безопасности, поддержки пользователя и обработки запросов.'],
      },
      {
        heading: '4. Действия с данными',
        paragraphs: ['Оператор может собирать, записывать, систематизировать, хранить, уточнять, извлекать, использовать, передавать обработчикам инфраструктуры, предоставлять доступ в соответствии с моими настройками семейного доступа, блокировать и удалять данные. Обработка выполняется с использованием средств автоматизации.'],
      },
      {
        heading: '5. Получатели',
        paragraphs: [
          'Для работы Сервиса данные передаются Supabase: Supabase Auth, базе данных, объектному хранилищу и realtime-функциям. Участники семьи получают доступ только к тем сведениям, которые я добавляю в общий семейный архив или публикую.',
          'Данные не продаются. Передача государственным органам допускается только в предусмотренных законом случаях.',
        ],
      },
      {
        heading: '6. Срок и отзыв согласия',
        paragraphs: [
          'Согласие действует до достижения целей обработки, удаления аккаунта или его отзыва. Данные активного аккаунта хранятся, пока они необходимы для работы Сервиса. После удаления аккаунта связанные данные и файлы удаляются в сроки, указанные в Политике конфиденциальности и внутреннем порядке уничтожения данных.',
          'Я могу отозвать согласие через доступный в Сервисе раздел настроек или по рабочему email Оператора. Отзыв согласия на обработку, необходимую для работы аккаунта, требует прекращения такой обработки и удаления аккаунта; обработка, обязательная по закону, может продолжаться только в предусмотренном законом объёме.',
          'Контакт для отзыва: [указать рабочий email Оператора до публикации документа].',
        ],
      },
      {
        heading: '7. Подтверждение',
        paragraphs: ['Устанавливая отдельный чекбокс «Я согласен на обработку персональных данных», я подтверждаю, что прочитал этот документ и даю согласие на указанные цели и действия. Отметка, дата/время и версия документа сохраняются как запись о согласии.'],
      },
    ],
  } satisfies LegalDoc,

  terms: {
    version: '1.1',
    updated: '14.12.2026',
    blocks: [
      {
        heading: '1. Акцепт соглашения',
        paragraphs: [
          'Настоящее Пользовательское соглашение (далее — Соглашение) является публичной офертой (ст. 437, 435, 438 ГК РФ) и регулирует отношения между Оператором Сервиса «Семейный архив» и физическим лицом (далее — Пользователь).',
          'Акцептом признаётся прохождение регистрации и проставление отметки о принятии Соглашения. Акцепт означает, что Пользователь полностью согласен со всеми условиями без изъятий (ст. 438 п. 1 ГК РФ).',
          'Если вы не согласны хотя бы с одним условием, использование Сервиса недопустимо.',
        ],
      },
      {
        heading: '2. Предмет',
        paragraphs: [
          'Сервис предоставляет Пользователю безвозмездную неисключительную лицензию на использование веб-приложения для ведения семейного древа, хранения медиафайлов, публикации записей и общения с членами семьи (ст. 1235, 1286 ГК РФ).',
          'Права на инфраструктуру, дизайн, программный код и товарные знаки принадлежат Оператору. Контент Пользователя остаётся его собственностью.',
        ],
      },
      {
        heading: '3. Требования к Пользователю',
        paragraphs: [
          'Пользователем может быть только лицо, достигшее 16 лет. Регистрация лица младше 16 лет запрещена; согласие родителя не отменяет это ограничение.',
          'Пользователь обязан предоставить достоверные данные, поддерживать их актуальность и нести ответственность за сохранность учётных записей (ст. 491 п. 2 ГК РФ по аналогии, ст. 10 152-ФЗ).',
        ],
      },
      {
        heading: '4. Обязанности Пользователя',
        paragraphs: ['Пользователь обязуется:'],
        list: [
          'Не нарушать законодательство страны использования и применимые международные нормы.',
          'Не вносить данные о лицах без их разрешения или разрешения их законных представителей.',
          'Не публиковать материалы, содержащие детскую порнографию, призывы к экстремизму, насилию, самоповреждению, разжигание ненависти (ст. 1, 29, 29.29, 20.3 КоАП РФ; ст. 13, 20, 21 152-ФЗ; ст. 16, 23, 40, 45 DSA (ЕС) 2022/2065; § 230(c) Communications Decency Act).',
          'Не выдавать себя за другое лицо, не создавать множественные аккаунты для обхода блокировок.',
          'Не пытаться получить несанкционированный доступ к инфраструктуре, не проводить реверс-инжиниринг, DDoS-атаки, автоматизированный парсинг без письменного разрешения Оператора.',
          'Не использовать Сервис для распространения вредоносного кода, фишинга, спама.',
          'Не нарушать исключительные права третьих лиц на публикуемые изображения и тексты (ст. 1229, 1252, 1253 ГК РФ; DMCA 17 U.S.C. § 512).',
        ],
      },
      {
        heading: '5. Права Оператора',
        paragraphs: [
          'Оператор вправе: приостанавливать и прекращать доступ при нарушении Соглашения; удалять контент, нарушающий закон или права третьих лиц; изменять функциональность; обрабатывать жалобы и данные логов для обеспечения безопасности.',
          'Обязанность удалять незаконный контент возникает с момента получения фактического знания о незаконности (ст. 6(1)(b) DSA; § 230 Communications Decency Act; ст. 1253.1 ГК РФ).',
          'Оператор обеспечивает механизм уведомления о незаконном контенте (notice-and-action), доступный всем пользователям и третьим лицам (ст. 16 DSA).',
        ],
      },
      {
        heading: '6. Жалобы и модерация',
        paragraphs: [
          'Пользователь вправе подать жалобу на контент или решение модератора через настройки Сервиса либо письменно на контактную почту Оператора.',
          'Решение по жалобе принимается без неоправданной задержки, с мотивировкой и указанием возможности повторного пересмотра (ст. 17, 20, 21 DSA).',
          'Пользователь может оспорить решение о блокировке или удалении контента; Оператор обеспечивает повторную проверку уполномоченным лицом, не принимавшим первоначальное решение (ст. 20(3) DSA).',
        ],
      },
      {
        heading: '7. Интеллектуальная собственность на контент',
        paragraphs: [
          'Пользователь сохраняет права на загруженные им материалы. Оператор получает лишь ограниченную лицензию, необходимую для отображения материалов другим участникам вашей семьи и хранения на сервере.',
          'Лицензия автоматически прекращается при удалении материала или аккаунта.',
          'Публикуемые материалы не должны нарушать авторские права третьих лиц. Оператор удаляет спорный контент по обоснованному уведомлению правообладателя (DMCA § 512(c)(2)-(3); ст. 1253.1 ГК РФ).',
        ],
      },
      {
        heading: '8. Прекращение использования',
        paragraphs: [
          'Пользователь может удалить аккаунт в любой момент через настройки. Удаление аккаунта влечёт уничтожение персональных данных в сроки, указанные в Политике (ст. 21 152-ФЗ; ст. 17 GDPR; § 1798.105 CCPA).',
          'Оператор может прекратить доступ при существенном нарушении Соглашения, с уведомлением по электронной почте, если контакт доступен.',
          'Действия, совершённые до прекращения, сохраняют юридическую силу; положения об ответственности, правах Оператора и урегулировании споров остаются в силе.',
        ],
      },
      {
        heading: '9. Ответственность',
        paragraphs: [
          'Сервис предоставляется «как есть» (as is). Оператор не гарантирует непрерывность, отсутствие ошибок и пригодность для конкретных целей в объёме, превышающем императивные требования закона.',
          'Оператор не отвечает за контент, размещённый Пользователями, и за действия третьих лиц, получивших доступ к аккаунту из-за небрежности Пользователя.',
          'Ограничения ответственности применяются в объёме, допускаемом ст. 15, 16 Закона РФ «О защите прав потребителей», ст. 400, 1064 ГК РФ, ст. 830 Civil Code (Калифорния) и ст. 7 LGPD.',
        ],
      },
      {
        heading: '10. Применимое право и споры',
        paragraphs: [
          'К отношениям применяется право Российской Федерации, если императивные нормы страны проживания Пользователя не устанавливают иное (ст. 1211 ГК РФ; ст. 6(2) Римской конвенции I; ст. 8(1) Римского регламента I (ЕС) 593/2008).',
          'Досудебный порядок обязателен: претензия направляется на контактную почту Оператора, срок ответа — 30 дней (ст. 13.1 Закона о защите прав потребителей; ст. 4 АПК РФ по аналогии).',
          'Спор разрешается в суде по месту жительства истца — такая подсудность императивна для потребительских споров (ст. 17 Закона РФ «О защите прав потребителей»; ст. 28, 29 Brussels Ia Regulation (ЕС) 1215/2012; Cal. Code Civ. Proc. § 395).',
          'Пользователь из ЕС вправе обратиться в орган ADR или в платформу ODR (ст. 14 Regulation (ЕС) 524/2013, ст. 20–21 DSA).',
        ],
      },
      {
        heading: '11. Доступность',
        paragraphs: [
          'Сервис разрабатывается с учётом требований доступности: поддержка клавиатурной навигации, масштабирование текста, режим крупного шрифта и высокого контраста, уменьшение анимаций.',
          'Ориентир — ГОСТ Р 52872-2019, WCAG 2.2 (уровень AA), European Accessibility Act (Директива (ЕС) 2019/882, применяется с 28.06.2025).',
        ],
      },
    ],
  } satisfies LegalDoc,
};

const en: typeof ru = {
  privacy: {
    version: '1.1',
    updated: '14.12.2026',
    blocks: [
      {
        heading: '1. General',
        paragraphs: [
          'This Privacy Policy describes what personal data the Family Archive service (the Operator) processes, for which purposes, on what legal basis, and which rights you have as a data subject.',
          'The Policy is drafted under Federal Law No. 152-FZ of 27 July 2006 (Russia), Regulation (EU) 2016/679 (GDPR), the California Consumer Privacy Act as amended by the CPRA (Cal. Civ. Code § 1798.100 et seq.), the Children\u2019s Online Privacy Protection Act (COPPA, 15 U.S.C. §§ 6501–6506), Brazilian Law No. 13.709/2018 (LGPD) and Regulation (EU) 2022/2065 (Digital Services Act).',
          'This Policy describes data practices but is not itself the separate consent to personal-data processing. Before registration, the User separately accepts the Terms of Service and gives a separate consent to personal-data processing.',
        ],
      },
      {
        heading: '2. Definitions',
        paragraphs: [
          'Personal data — any information relating to an identified or identifiable natural person (Art. 3(1) 152-FZ; Art. 4(1) GDPR; § 1798.140 CCPA).',
          'Processing — any operation performed on data: collection, recording, structuring, storage, adaptation, retrieval, use, disclosure, blocking, erasure, destruction (Art. 3(3) 152-FZ; Art. 4(2) GDPR).',
          'Controller / Operator — the entity that determines the purposes and means of processing (Art. 3(2) 152-FZ; Art. 4(7) GDPR).',
          'Processor — the entity processing data on behalf of the controller (Art. 4(8) GDPR; Art. 6(3) 152-FZ).',
        ],
      },
      {
        heading: '3. Data we process',
        paragraphs: ['The Service processes only the data you voluntarily provide:'],
        list: [
          'Registration: email address and account identifier. Passwords are handled by Supabase Auth; the Operator does not receive them in readable form.',
          'Profile: name, date of birth, avatar, city, biography and public ID.',
          'Family tree content: information about relatives (names, birth and death dates, gender, places, photos, biographies), parent-child and spouse relationships.',
          'Communications: private message text, message metadata (sender, recipient, timestamp, read state) and files uploaded to chats.',
          'Technical: IP address, device and browser type, interface language, accessibility settings, application events, last activity time.',
          'Media: photographs and videos, avatars, and captions or descriptions attached to posts and photos.',
        ],
      },
      {
        heading: '4. Purposes and legal bases',
        paragraphs: ['Processing relies on specific legal bases. Processing without a legal basis is unlawful.'],
        list: [
          'Performance of a contract: registration and sign-in, profile and family tree, family album and feed, messaging, photo and video storage, and account recovery — Art. 6(1)(b) GDPR and applicable local law.',
          'Your consent: processing of personal data of third relatives shared inside the family, publishing feed posts, processing photographs — Art. 9 152-FZ; Art. 6(1)(a), Art. 7 GDPR; Art. 7(I) LGPD.',
          'Legitimate interests: security, abuse prevention, access recovery, reliability statistics — Art. 6(1)(f) GDPR.',
          'Legal obligation: responding to competent authorities, retaining logs as required by law — Art. 6(1)(2)(2) 152-FZ; Art. 6(1)(c) GDPR.',
          'Special categories (health information, sensitive biographies) are processed only on your explicit written consent — Art. 10 152-FZ; Art. 9(2)(a) GDPR.',
        ],
      },
      {
        heading: '5. Data about relatives (third parties)',
        paragraphs: [
          'A family tree inherently contains data of people who are not Service users. The Operator processes it on your behalf and under your responsibility.',
          'You confirm and undertake that: (a) you have permission from the person or their legal representative to enter their data; (b) you do not enter data that may infringe their rights (criminal records, medical diagnoses without explicit consent); (c) you will remove or correct data on request of that person or their representative.',
          'A non-user data subject may request rectification, blocking or erasure of their data (Art. 14, 21 152-FZ; Art. 15–17 GDPR). The Operator will act on such requests within a reasonable time.',
        ],
      },
      {
        heading: '6. Children and age limits',
        paragraphs: [
          'Registration is available only to people who are at least 16 years old. The User provides a date of birth during registration, and the age check takes place before account creation.',
          'Registration of people under 16 is not allowed, even with parental or guardian consent. If such an account is discovered, the Operator restricts access and handles a legal representative\u2019s request to delete the data.',
        ],
      },
      {
        heading: '7. Storage, retention and location',
        paragraphs: [
          'Account, family-tree, message and media data are stored in the database and object storage of Supabase, which the Service uses for authentication, database, file storage and realtime functions. The actual Supabase project region must be listed in the Service details.',
          'Data is retained while the account is active and as needed to provide the Service. On account deletion, database records are removed through the account-deletion mechanism; related files are cleared separately within 30 days. Backups are cleared under the Supabase project retention schedule; the confirmed maximum period after account deletion must be inserted here before publication: [insert confirmed period].',
          'Supabase project region: [insert the actual project region before publishing this Policy].',
          'Data required by law or to establish, exercise or defend legal claims is retained only to the extent and for the period required by applicable law.',
        ],
      },
      {
        heading: '8. Cross-border transfer',
        paragraphs: [
          'Service infrastructure may be located outside your country. Cross-border transfer is allowed where the destination ensures an adequate level of protection or appropriate safeguards apply.',
          'Under Art. 12 152-FZ you give a separate consent to cross-border transfer of your data. Under the GDPR the transfer is protected by Standard Contractual Clauses (Art. 46(2)(c) GDPR) and, where needed, supplementary measures (Schrems II, C-311/18).',
          'Possible destinations: the United States (Supabase), EU member states and other countries recognised as adequate by Roskomnadzor and the European Commission.',
        ],
      },
      {
        heading: '9. Disclosure and third parties',
        paragraphs: [
          'The Operator does not sell personal data. Selling or renting the user database is a material breach of this Policy.',
          'Data is disclosed to Supabase as the infrastructure provider (Supabase Auth, database, object storage and realtime functions). Information the User chooses to share with a family or publish is visible to the relevant Service users. Competent authorities receive data only where and as required by law.',
          'A list of recipient categories is available on request (Art. 8(2)(e) GDPR, Art. 14 152-FZ, § 1798.115 CCPA).',
        ],
      },
      {
        heading: '10. Automated processing and profiling',
        paragraphs: [
          'The Service does not make solely automated decisions with legal or similarly significant effects (Art. 22 GDPR, Art. 16 152-FZ). Placing cards on the tree canvas is a technical layout that does not affect data subjects\u2019 rights.',
          'Feed posts are not used for targeted advertising. No advertising trackers are present; if introduced, separate consent will be requested (GDPR Art. 6(1)(a); ePrivacy Directive 2002/58/EC Art. 5(3)).',
        ],
      },
      {
        heading: '11. Your rights',
        paragraphs: ['On a request submitted via Service settings or the Operator\u2019s contact email you may:'],
        list: [
          'Obtain confirmation of processing and a copy of your data (Art. 14 152-FZ; Art. 15 GDPR; § 1798.100 CCPA; Art. 18 LGPD).',
          'Request rectification, blocking or erasure (Art. 14, 21 152-FZ; Art. 16–17 GDPR; § 1798.105, 1798.130 CCPA).',
          'Receive your data in a structured machine-readable format and port it (Art. 18 152-FZ; Art. 20 GDPR).',
          'Withdraw consent at any time; withdrawal does not affect the lawfulness of prior processing (Art. 9(2) 152-FZ; Art. 7(3) GDPR).',
          'Object to processing based on legitimate interests (Art. 21 GDPR).',
          'Lodge a complaint with a supervisory authority: Roskomnadzor (Russia), a national EU data protection authority, the FTC or the California Attorney General, the ANPD (Brazil).',
          'Request breach notification; the Operator notifies Roskomnadzor within 24 hours (Art. 21(11) 152-FZ) and data subjects without undue delay (Art. 33–34 GDPR).',
        ],
      },
      {
        heading: '12. Response deadlines',
        paragraphs: [
          'Contact about personal-data processing: [insert the Operator\u2019s working email before publishing this Policy]. Requests are answered within the time limits required by applicable law.',
          'A refusal is reasoned and may be appealed to a supervisory authority.',
        ],
      },
      {
        heading: '13. Security',
        paragraphs: [
          'The Operator applies organisational and technical measures: TLS 1.2+ encryption in transit, bcrypt/argon2 password hashing, PostgreSQL Row-Level Security, family data isolation by owner identifier, access logging, dependency updates, and staff access limited on a least-privilege basis.',
          'Measures meet Art. 18.1–19 152-FZ, Russian Government Decree No. 1119 security levels, Art. 32 GDPR and § 1798.81.5(b) Cal. Bus. & Prof. Code.',
          'No system is perfectly secure. On a breach likely to result in risk to data subjects, the Operator notifies the supervisory authority and data subjects within the deadlines in clause 11.',
        ],
      },
      {
        heading: '14. Cookies and local storage',
        paragraphs: [
          'The Service uses browser local storage to keep your theme, language and accessibility preferences, and technical cookies for the authentication session. No analytics or advertising trackers are enabled.',
          'Disabling technical cookies will make sign-in impossible.',
        ],
      },
      {
        heading: '15. Changes to the Policy',
        paragraphs: [
          'The Operator may change the Policy. Material changes (new purposes, new recipient categories, new cross-border transfers) take effect only after the user gives fresh consent; a notice is shown on the first sign-in after publication.',
          'Continuing to use the Service after you accept an updated Policy means you agree to it.',
        ],
      },
    ],
  },
  pdConsent: {
    version: '1.0',
    updated: '14.12.2026',
    blocks: [
      {
        heading: '1. Operator and separate consent',
        paragraphs: [
          'I, the User, voluntarily, specifically, informedly and unambiguously give the Operator of Family Archive separate consent to process my personal data: [insert the Operator\u2019s full name/entity name, address and working email before publishing this document].',
          'This consent is a separate document and does not replace the Terms of Service or the Personal Data Processing Policy. It is recorded by a separate registration checkbox together with the document version and acceptance time.',
        ],
      },
      {
        heading: '2. Personal data',
        paragraphs: ['This consent covers data I provide or create while using the Service:'],
        list: [
          'email address, account identifier, name, date of birth, avatar and profile details;',
          'family tree, relative information and relationships between entries that I add;',
          'private message text and metadata, and files sent in chats;',
          'photos, videos, captions, posts and media files I upload;',
          'technical information needed for sign-in, security and Service operation.',
        ],
      },
      {
        heading: '3. Purposes',
        paragraphs: ['Data is processed to register and authenticate my account, maintain my profile, family tree and album, exchange messages and media, secure the Service, provide support and respond to requests.'],
      },
      {
        heading: '4. Processing operations',
        paragraphs: ['The Operator may collect, record, organise, store, update, retrieve, use, disclose data to infrastructure processors, grant access according to my family-sharing settings, restrict and erase data. Processing uses automated means.'],
      },
      {
        heading: '5. Recipients',
        paragraphs: [
          'Data is disclosed to Supabase: Supabase Auth, database, object storage and realtime functions. Family members can access only information I add to the shared family archive or publish.',
          'Data is not sold. Disclosure to public authorities is limited to cases required by law.',
        ],
      },
      {
        heading: '6. Duration and withdrawal',
        paragraphs: [
          'This consent remains in effect until the purposes are fulfilled, the account is deleted or the consent is withdrawn. Active-account data is retained as needed to provide the Service. Following account deletion, related data and files are erased under the Privacy Policy and the internal data-destruction procedure.',
          'I may withdraw consent in the Service settings or by contacting the Operator at the working email below. Withdrawal of consent for processing necessary to operate the account requires that processing to stop and the account to be deleted; processing required by law may continue only to the extent required by law.',
          'Withdrawal contact: [insert the Operator\u2019s working email before publishing this document].',
        ],
      },
      {
        heading: '7. Confirmation',
        paragraphs: ['By selecting the separate checkbox “I agree to the processing of personal data”, I confirm that I have read this document and consent to the stated purposes and operations. The checkbox, acceptance date/time and document version are recorded as evidence of consent.'],
      },
    ],
  } satisfies LegalDoc,

  terms: {
    version: '1.1',
    updated: '14.12.2026',
    blocks: [
      {
        heading: '1. Acceptance',
        paragraphs: [
          'This Terms of Service (the Agreement) is a public offer (Art. 437, 435, 438 Civil Code of Russia) governing relations between the Operator of Family Archive and a natural person (the User).',
          'Acceptance occurs upon completing registration and confirming the Agreement. Acceptance means full agreement without reservations (Art. 438(1) Civil Code).',
          'If you disagree with any term, do not use the Service.',
        ],
      },
      {
        heading: '2. Subject',
        paragraphs: [
          'The Service grants the User a free, non-exclusive licence to use the web application to maintain a family tree, store media, publish posts and communicate with family members (Art. 1235, 1286 Civil Code).',
          'Rights to infrastructure, design, source code and trademarks belong to the Operator. User content remains the User\u2019s property.',
        ],
      },
      {
        heading: '3. User requirements',
        paragraphs: [
          'The User must be at least 16 years old. Registration of people under 16 is not allowed; parental consent does not waive this restriction.',
          'The User must provide accurate data, keep it up to date and protect the credentials (Art. 10 152-FZ).',
        ],
      },
      {
        heading: '4. User obligations',
        paragraphs: ['The User undertakes to:'],
        list: [
          'Comply with the law of the country of use and applicable international rules.',
          'Not enter data about people without their permission or that of their legal representative.',
          'Not publish child sexual abuse material, extremism, violence or self-harm incitement, or hate speech (Art. 1, 20.3, 29.29 Code of Administrative Offences of Russia; Art. 13, 20, 21 152-FZ; Art. 16, 23, 40, 45 DSA (EU) 2022/2065; § 230(c) Communications Decency Act).',
          'Not impersonate others or create multiple accounts to evade enforcement.',
          'Not attempt unauthorised access, reverse engineering, DDoS or automated scraping without written permission.',
          'Not distribute malware, phishing or spam.',
          'Not infringe third-party intellectual property in published material (Art. 1229, 1252, 1253 Civil Code; DMCA 17 U.S.C. § 512).',
        ],
      },
      {
        heading: '5. Operator rights',
        paragraphs: [
          'The Operator may suspend or terminate access for breach of the Agreement; remove content that violates the law or third-party rights; change functionality; process complaints and security logs.',
          'The duty to remove illegal content arises once the Operator obtains actual knowledge of illegality (Art. 6(1)(b) DSA; § 230 Communications Decency Act; Art. 1253.1 Civil Code).',
          'The Operator provides a notice-and-action mechanism available to users and third parties (Art. 16 DSA).',
        ],
      },
      {
        heading: '6. Complaints and moderation',
        paragraphs: [
          'The User may complain about content or a moderation decision through Service settings or the Operator\u2019s contact email.',
          'Complaints are handled without undue delay, with a reasoned decision and information about internal review (Art. 17, 20, 21 DSA).',
          'The User may contest a removal or suspension decision; re-examination is performed by a person who did not take the initial decision (Art. 20(3) DSA).',
        ],
      },
      {
        heading: '7. Intellectual property in content',
        paragraphs: [
          'The User retains rights to uploaded material. The Operator receives a limited licence solely to display the material to members of your family and store it on the server.',
          'The licence ends automatically when the material or the account is deleted.',
          'Published material must not infringe third-party copyright. The Operator removes disputed content upon a valid rights-holder notice (DMCA § 512(c)(2)-(3); Art. 1253.1 Civil Code).',
        ],
      },
      {
        heading: '8. Termination',
        paragraphs: [
          'The User may delete the account at any time through settings. Deletion results in erasure of personal data within the deadlines stated in the Policy (Art. 21 152-FZ; Art. 17 GDPR; § 1798.105 CCPA).',
          'The Operator may terminate access for material breach, notifying by email where contact details are available.',
          'Actions performed before termination remain effective; clauses on liability, Operator rights and dispute resolution survive.',
        ],
      },
      {
        heading: '9. Liability',
        paragraphs: [
          'The Service is provided as is. The Operator does not warrant uninterrupted or error-free operation or fitness for a particular purpose beyond mandatory statutory requirements.',
          'The Operator is not liable for user-generated content or for access gained by third parties due to the User\u2019s negligence.',
          'Limitations apply within the scope permitted by Art. 15, 16 of the Russian Consumer Protection Law, Art. 400, 1064 Civil Code, Cal. Civil Code § 830 and Art. 7 LGPD.',
        ],
      },
      {
        heading: '10. Governing law and disputes',
        paragraphs: [
          'Russian law applies unless mandatory rules of the User\u2019s country of residence provide otherwise (Art. 1211 Civil Code; Art. 6(2) Rome Convention; Art. 8(1) Rome I Regulation (EC) 593/2008).',
          'A pre-trial claim is mandatory and must be sent to the Operator\u2019s contact email; the response period is 30 days (Art. 13.1 Consumer Protection Law).',
          'Consumer disputes are heard by a court at the claimant\u2019s place of residence — a mandatory venue (Art. 17 Consumer Protection Law; Art. 28, 29 Brussels Ia Regulation (EU) 1215/2012; Cal. Code Civ. Proc. § 395).',
          'EU users may use an ADR body or the ODR platform (Art. 14 Regulation (EU) 524/2013, Art. 20–21 DSA).',
        ],
      },
      {
        heading: '11. Accessibility',
        paragraphs: [
          'The Service is built with accessibility in mind: keyboard navigation, text scaling, large-font and high-contrast modes, reduced animations.',
          'Reference standards: GOST R 52872-2019, WCAG 2.2 Level AA, European Accessibility Act (Directive (EU) 2019/882, applicable from 28 June 2025).',
        ],
      },
    ],
  },
};

export const legal: Record<Lang, { privacy: LegalDoc; terms: LegalDoc; pdConsent: LegalDoc }> = { ru, en };

/**
 * Версия юридической базы. Пишется в след согласия: доказывает, какие именно
 * редакции документов пользователь принял (GDPR ст. 7(1) — уметь это показать).
 */
export const LEGAL_VERSION = `privacy-${ru.privacy.version}+terms-${ru.terms.version}+pd-${ru.pdConsent.version}`;

/** Ключевые согласия, которые пользователь обязан принять при регистрации. */
export interface ConsentItem {
  id: string;
  labelKey: string;
  /** Обязательное согласие без которого регистрация невозможна */
  required: boolean;
  /** Статья закона, на основании которой собирается согласие */
  basis: string;
}

export const consentItems: ConsentItem[] = [
  {
    id: 'terms',
    labelKey: 'auth.terms',
    required: true,
    basis: 'ст. 435, 438 ГК РФ · Art. 7 GDPR · § 1798.120 CCPA',
  },
  {
    id: 'privacy',
    labelKey: 'auth.privacy',
    required: true,
    basis: 'ст. 9 152-ФЗ · Art. 13–14 GDPR · § 1798.100 CCPA · Art. 9 LGPD',
  },
  {
    id: 'pd_processing',
    labelKey: 'auth.consentPd',
    required: true,
    basis: 'ст. 9 152-ФЗ · Art. 6(1)(a) GDPR',
  },
  {
    id: 'cross_border',
    labelKey: 'auth.consentTransfer',
    required: true,
    basis: 'ст. 12 152-ФЗ · Art. 46 GDPR (SCC)',
  },
  {
    id: 'special_categories',
    labelKey: 'auth.consentBiometric',
    required: true,
    basis: 'ст. 10 152-ФЗ · Art. 9(2)(a) GDPR',
  },
];
