# lab6 — сайт про KAYO K2 250 (лабораторні №2–6)

Статичні сторінки сайту (лаби 2–5), браузерна міні-гра (бонус лаби 5) та PHP-анкета з базою даних і адмін-панеллю (лаба 6).

## Онлайн-адреси

- Сайт на хостингу InfinityFree (PHP + MySQL): <https://kayo-lab6.infinityfreeapp.com/>
- Анкета: <https://kayo-lab6.infinityfreeapp.com/survey.php>
- Адмін-панель: <https://kayo-lab6.infinityfreeapp.com/admin.php>
- Міні-гра: <https://kayo-lab6.infinityfreeapp.com/game.html> (дубль на GitHub Pages: <https://telartik.github.io/lab6/game.html>)
- Статичні сторінки на GitHub Pages: <https://telartik.github.io/lab6/>
- Репозиторій: <https://github.com/telartik/lab6>

## Що є в проєкті

- `index.html`, `about.html`, `specs.html`, `advantages.html`, `animation.html` — статичні сторінки сайту
- `game.html` + `game.js` — браузерна міні-гра «Ендуро-заїзд KAYO K2 250» (працює без PHP, у т. ч. на GitHub Pages)
- `survey.php` — анкета (метод POST): перевірка даних на сервері, збереження в БД і архівна копія у `survey/*.json` з датою й часом в імені
- `survey.html` — сторінка-перехід для пункту меню «Анкета»: на хостингу з PHP автоматично перенаправляє на `survey.php`, а на GitHub Pages (де PHP не виконується) показує пояснення замість завантаження PHP-файлу
- `admin.php` — адмін-панель (вхід за логіном/паролем через `$_SESSION`, перегляд, експорт CSV/JSON, видалення)
- `includes/config.php` — основні налаштування (БД, адмін, шляхи)
- `includes/config.local.php` — локальні/хостингові налаштування (не комітиться, див. `config.local.example.php`)
- `includes/db.php` — робота з БД через PDO (SQLite або MySQL/MariaDB), автоматичне створення таблиць
- `includes/functions.php` — валідація анкети, збереження/вибірка/видалення відповідей, CSV, авторизація, CSRF
- `includes/header.php`, `footer.php`, `survey_form.php`, `login_form.php`, `admin_table.php` — HTML-шаблони
- `database/schema.mysql.sql` — SQL-схема для MySQL/MariaDB (необов'язкова: таблиці створюються автоматично)
- `tools/import_json.php` — CLI-утиліта: стан БД та одноразовий імпорт старих відповідей із `survey/*.json`
- `router.php` — маршрутизатор для вбудованого сервера PHP (забороняє прямий доступ до `database/`, `survey/`, `includes/`, `tools/`)

## Запуск локально

Потрібен PHP 8.1+ з розширеннями `pdo_sqlite` (за замовчуванням) або `pdo_mysql` (для MySQL). Запускати з папки проєкту:

```
php -S 127.0.0.1:8000 router.php
```

Сторінки сайту: <http://127.0.0.1:8000/>, анкета — <http://127.0.0.1:8000/survey.php>, гра — <http://127.0.0.1:8000/game.html>, адмін-панель — <http://127.0.0.1:8000/admin.php>.

Без `router.php` вбудований сервер віддасть файли з `database/` і `survey/` будь-кому, тому для локального запуску використовуйте саме команду вище.

## База даних

За замовчуванням використовується **SQLite**: файл `database/survey.sqlite` створюється автоматично при першому зверненні, нічого налаштовувати не треба.

Для **MySQL/MariaDB** (наприклад, на хостингу):

1. Створіть базу даних і користувача в панелі хостингу (phpMyAdmin тощо).
2. Скопіюйте `includes/config.local.example.php` у `includes/config.local.php` і впишіть `DB_DRIVER`, `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`. За бажанням там же можна змінити логін/пароль адміністратора.
3. Таблиці `survey_responses`, `survey_answers`, `survey_meta` створюються автоматично (або імпортуйте `database/schema.mysql.sql` через phpMyAdmin).

Перевірити підключення й наявність відповідей:

```
php tools/import_json.php
```

Старі відповіді з `survey/*.json` імпортуються в БД один раз автоматично (факт імпорту зберігається в таблиці `survey_meta`); `--force` повторно перевіряє JSON-файли.

## Адмін-панель

Логін `admin`, пароль за замовчуванням `kayo2026`. Пароль у коді зберігається лише як PBKDF2-хеш. **Обов'язково змініть пароль перед публікацією на хостингу** — через `ADMIN_PASSWORD_SALT`/`ADMIN_PASSWORD_HASH` у `includes/config.local.php` (див. коментарі у `config.local.example.php`).

## Розміщення на хостингу

1. Завантажте файли проєкту (без `.git`, `README.md`, `.docx`) у теку сайту на хостингу з PHP 8+ та MySQL.
2. Створіть БД MySQL і `includes/config.local.php` (див. розділ «База даних»).
3. Переконайтеся, що папка `survey/` доступна для запису (для архівних JSON-копій) і закрита від прямого доступу `.htaccess` (на Apache; на Nginx закрийте шлях `/survey` у конфігурації).
4. Відкрийте сайт, заповніть анкету, перевірте `admin.php` (вхід, експорт, видалення).

> GitHub Pages не виконує PHP: на ньому працюють лише статичні сторінки та гра (`game.html`). Для анкети й адмін-панелі потрібен хостинг з підтримкою PHP.
