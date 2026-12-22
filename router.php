<?php
// Маршрутизатор для вбудованого сервера PHP (лабораторна робота №6).
// Запуск із папки сайту:
//     php -S localhost:8000 router.php
// Вбудований сервер PHP не читає .htaccess, тому маршрутизатор сам забороняє
// прямий доступ до бази даних SQLite, JSON-відповідей та службових файлів.

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$path = rawurldecode(is_string($path) ? $path : '/');
$path = str_replace('\\', '/', $path);

$blockedPatterns = [
    '#^/database(/|$)#i',
    '#^/survey(/|$)#i',
    '#^/includes(/|$)#i',
    '#^/tools(/|$)#i',
    '#^/\.#',
    '#\.(sqlite|sqlite3|db|sql|md|log|docx|example\.php)$#i',
];

foreach ($blockedPatterns as $pattern) {
    if (preg_match($pattern, $path)) {
        http_response_code(403);
        header('Content-Type: text/plain; charset=UTF-8');
        echo '403 Forbidden';
        return true;
    }
}

// Усі звичайні файли (HTML, CSS, JS, зображення, PHP-сторінки) віддаються як зазвичай.
return false;
