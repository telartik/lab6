<?php
// Налаштування сайту (лабораторна робота №6)
date_default_timezone_set('Europe/Kyiv');

// Якщо поруч є файл config.local.php (він не потрапляє до git), його значення
// мають пріоритет. Так на хостингу можна задати параметри MySQL, не змінюючи
// основний файл. Приклад — у config.local.example.php.
$localConfig = __DIR__ . '/config.local.php';
if (is_file($localConfig)) {
    require $localConfig;
}

// ---------- База даних (бонус 3) ----------
// За замовчуванням використовується SQLite: файл бази створюється автоматично
// у папці database/survey.sqlite, тому сайт працює одразу після запуску.
// На хостингу з MySQL достатньо створити includes/config.local.php з
// DB_DRIVER = 'mysql' та параметрами бази (див. config.local.example.php).
if (!defined('DB_DRIVER')) define('DB_DRIVER', getenv('SURVEY_DB_DRIVER') ?: 'sqlite'); // 'sqlite' або 'mysql'
if (!defined('DB_SQLITE_PATH')) define('DB_SQLITE_PATH', __DIR__ . '/../database/survey.sqlite');
if (!defined('DB_HOST')) define('DB_HOST', getenv('SURVEY_DB_HOST') ?: 'localhost');
if (!defined('DB_PORT')) define('DB_PORT', getenv('SURVEY_DB_PORT') ?: '3306');
if (!defined('DB_NAME')) define('DB_NAME', getenv('SURVEY_DB_NAME') ?: 'kayo_survey');
if (!defined('DB_USER')) define('DB_USER', getenv('SURVEY_DB_USER') ?: 'root');
if (!defined('DB_PASS')) define('DB_PASS', getenv('SURVEY_DB_PASS') ?: '');

// Папка, де лежать старі відповіді у форматі JSON.
// Вони використовуються лише для одноразового імпорту в базу даних.
define('SURVEY_DIR', __DIR__ . '/../survey');

// Дані адміністратора для admin.php
// Логін: admin, пароль за замовчуванням: kayo2026 (ОБОВ'ЯЗКОВО змініть перед розміщенням на хостингу!)
// Пароль у відкритому вигляді не зберігається — лише хеш PBKDF2-SHA256.
// Щоб задати свій пароль, виконайте у PHP:
//   echo hash_pbkdf2('sha256', 'ВАШ_ПАРОЛЬ', ADMIN_PASSWORD_SALT, ADMIN_PASSWORD_ITER, 64);
// і вставте результат у ADMIN_PASSWORD_HASH.
if (!defined('ADMIN_LOGIN')) define('ADMIN_LOGIN', 'admin');
if (!defined('ADMIN_PASSWORD_SALT')) define('ADMIN_PASSWORD_SALT', 'kayo-k2-250-salt');
if (!defined('ADMIN_PASSWORD_ITER')) define('ADMIN_PASSWORD_ITER', 100000);
if (!defined('ADMIN_PASSWORD_HASH')) define('ADMIN_PASSWORD_HASH', '877a8d7e2106407f2b4614e17d74436ba97cf7cfc109e94e58c7b361e18175b3');
