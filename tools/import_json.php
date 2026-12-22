<?php
// CLI-утиліта: показує стан бази даних і виконує одноразовий імпорт старих
// відповідей із папки survey/*.json (вони автоматично імпортуються під час
// першого підключення до БД). Запуск із папки сайту:
//     php tools/import_json.php
//     php tools/import_json.php --force   (повторно перевірити JSON-файли)

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Цю утиліту можна запускати лише з командного рядка.');
}

require_once __DIR__ . '/../includes/functions.php';

try {
    $pdo = db();

    if (in_array('--force', $argv ?? [], true)) {
        $pdo->exec("DELETE FROM survey_meta WHERE meta_key = 'legacy_json_imported'");
        db_import_legacy_json_once($pdo);
    }

    $responses = list_responses();
    echo 'Драйвер БД: ' . DB_DRIVER . PHP_EOL;
    echo 'Сховище: ' . db_label() . PHP_EOL;
    echo 'Відповідей у БД: ' . count($responses) . PHP_EOL;
    foreach ($responses as $r) {
        echo '  #' . $r['id'] . '  ' . $r['submitted_at'] . '  ' . $r['name'] . ' <' . $r['email'] . '>' . PHP_EOL;
    }
} catch (Throwable $e) {
    fwrite(STDERR, 'Помилка: ' . $e->getMessage() . PHP_EOL);
    exit(1);
}
