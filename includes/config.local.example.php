<?php
// Приклад налаштувань для хостингу з MySQL.
// Скопіюйте цей файл у includes/config.local.php і впишіть свої дані
// (їх видає панель керування хостингом після створення бази даних).
// Файл config.local.php не потрапляє до git (див. .gitignore).

define('DB_DRIVER', 'mysql');
define('DB_HOST', 'localhost');      // наприклад, sql123.infinityfree.com або localhost
define('DB_PORT', '3306');
define('DB_NAME', 'kayo_survey');    // назва бази даних
define('DB_USER', 'kayo_user');      // користувач бази даних
define('DB_PASS', 'пароль_від_бази');

// За бажанням тут можна змінити логін/пароль адміністратора:
// define('ADMIN_LOGIN', 'admin');
// define('ADMIN_PASSWORD_SALT', 'новий-унікальний-salt');
// define('ADMIN_PASSWORD_HASH', hash_pbkdf2('sha256', 'НОВИЙ_ПАРОЛЬ', ADMIN_PASSWORD_SALT, 100000, 64));
