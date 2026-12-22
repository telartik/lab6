<?php
// Основні PHP-функції сайту: анкета, збереження відповідей, адмін-панель.
// Дані зберігаються в базі даних (SQLite або MySQL) — див. includes/db.php.
require_once __DIR__ . '/db.php';

/** Безпечне виведення тексту в HTML */
function e($value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES, 'UTF-8');
}

/** Питання анкети (використовуються і формою, і перевіркою, і адмінкою) */
function get_questions(): array
{
    return [
        'q1' => [
            'text' => 'Чи їздили ви раніше на ендуро-мотоциклі?',
            'type' => 'radio',
            'options' => ['Так, регулярно', 'Так, кілька разів', 'Ні, але хочу спробувати', 'Ні, і не планую'],
        ],
        'q2' => [
            'text' => 'Для чого ви б використовували ендуро-мотоцикл? (можна обрати кілька варіантів)',
            'type' => 'checkbox',
            'options' => ['Поїздки містом', 'Ґрунтові дороги та бездоріжжя', 'Навчання їзді на ендуро', 'Спортивні змагання'],
        ],
        'q3' => [
            'text' => "Який об'єм двигуна, на вашу думку, оптимальний для початківця?",
            'type' => 'select',
            'options' => ['125 см³', '150 см³', '250 см³', 'Понад 250 см³'],
        ],
        'q4' => [
            'text' => 'Що вам найбільше сподобалось в KAYO K2 250? (за бажанням)',
            'type' => 'text',
        ],
    ];
}

/** Перевірка даних форми. Повертає ['errors' => [...], 'data' => [...]] */
function validate_survey(array $post): array
{
    $errors = [];

    $name = trim(is_string($post['name'] ?? null) ? $post['name'] : '');
    $email = trim(is_string($post['email'] ?? null) ? $post['email'] : '');

    if (mb_strlen($name) < 2 || mb_strlen($name) > 100) {
        $errors[] = "Вкажіть ім'я (від 2 до 100 символів).";
    }
    if ($email === '' || mb_strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'Вкажіть коректну адресу електронної пошти.';
    }

    $answers = [];
    foreach (get_questions() as $id => $q) {
        $raw = $post[$id] ?? null;

        if ($q['type'] === 'text') {
            $value = trim(is_string($raw) ? $raw : '');
            $value = mb_substr($value, 0, 1000);
            $answers[$id] = [
                'question' => $q['text'],
                'answer' => $value !== '' ? $value : '— (без відповіді)',
            ];
        } elseif ($q['type'] === 'checkbox') {
            $chosen = is_array($raw) ? array_filter($raw, 'is_string') : [];
            // залишаємо лише допустимі варіанти, у порядку, заданому в анкеті
            $value = array_values(array_intersect($q['options'], $chosen));
            if (!$value) {
                $errors[] = 'Оберіть хоча б один варіант у питанні: «' . $q['text'] . '»';
            }
            $answers[$id] = ['question' => $q['text'], 'answer' => $value];
        } else { // radio, select
            $value = '';
            if (is_string($raw) && in_array($raw, $q['options'], true)) {
                $value = $raw;
            } else {
                $errors[] = 'Оберіть відповідь на питання: «' . $q['text'] . '»';
            }
            $answers[$id] = ['question' => $q['text'], 'answer' => $value];
        }
    }

    return [
        'errors' => $errors,
        'data' => ['name' => $name, 'email' => $email, 'answers' => $answers],
    ];
}

/**
 * Зберігає відповідь у базу даних (бонус 3) і додатково створює архівну
 * копію у файлі survey/РРРР-ММ-ДД_ГГ-ХХ-СС_xxxxxx.json (вимога п. 3
 * основного завдання: файл у папці survey з датою й часом в імені).
 * Повертає масив із записом (разом з id та іменем файлу) або false при помилці.
 */
function save_response(array $data)
{
    try {
        $now = new DateTime('now');
        $submittedAtDb = $now->format('Y-m-d H:i:s');
        $submittedAtView = $now->format('d.m.Y H:i:s');

        $id = db_insert_response_record(
            db(),
            $submittedAtDb,
            $data['name'],
            $data['email'],
            $data['answers']
        );

        $record = [
            'submitted_at' => $submittedAtView,
            'name' => $data['name'],
            'email' => $data['email'],
            'answers' => $data['answers'],
        ];

        // Архівна копія відповіді у форматі JSON (папка survey захищена від прямої появи в браузері)
        $file = null;
        if (is_dir(SURVEY_DIR) || @mkdir(SURVEY_DIR, 0755, true)) {
            $candidate = $now->format('Y-m-d_H-i-s') . '_' . bin2hex(random_bytes(3)) . '.json';
            $json = json_encode($record, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
            if ($json !== false && @file_put_contents(SURVEY_DIR . '/' . $candidate, $json, LOCK_EX) !== false) {
                $file = $candidate;
            } else {
                error_log('save_response: не вдалося створити архівний файл у ' . SURVEY_DIR);
            }
        }

        return [
            'id' => $id,
            'file' => $file,
            'submitted_at' => $submittedAtView,
            'name' => $data['name'],
            'email' => $data['email'],
            'answers' => $data['answers'],
        ];
    } catch (Throwable $e) {
        error_log('save_response: ' . $e->getMessage());
        return false;
    }
}

/** Усі збережені відповіді з бази даних, найновіші першими */
function list_responses(): array
{
    return db_fetch_responses();
}

/** Видалення однієї відповіді з бази даних за її id */
function delete_response(int $id): bool
{
    return $id > 0 && db_delete_response($id);
}

/** Захист від виконання формул при відкритті CSV в Excel */
function csv_safe($value): string
{
    $value = (string)$value;
    if ($value !== '' && strpos('=+-@', $value[0]) !== false) {
        return "'" . $value;
    }
    return $value;
}

/** Виводить усі відповіді у форматі CSV (для експорту в admin.php) */
function export_csv(array $responses): void
{
    $questions = get_questions();
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // BOM, щоб Excel правильно прочитав кирилицю

    $head = ['ID', 'Дата й час', "Ім'я", 'Email'];
    foreach ($questions as $q) {
        $head[] = $q['text'];
    }
    fputcsv($out, $head, ';', '"', '\\');

    foreach ($responses as $r) {
        $row = [$r['id'] ?? '', $r['submitted_at'] ?? '', csv_safe($r['name'] ?? ''), csv_safe($r['email'] ?? '')];
        foreach ($questions as $id => $q) {
            $answer = $r['answers'][$id]['answer'] ?? '';
            $row[] = csv_safe(is_array($answer) ? implode(', ', $answer) : $answer);
        }
        fputcsv($out, $row, ';', '"', '\\');
    }
    fclose($out);
}

// ---------- Сесія та авторизація адміністратора ----------

function start_admin_session(): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start([
            'cookie_httponly' => true,
            'cookie_samesite' => 'Lax',
        ]);
    }
}

function is_admin(): bool
{
    return !empty($_SESSION['is_admin']);
}

function check_admin_credentials(string $login, string $password): bool
{
    $hash = hash_pbkdf2('sha256', $password, ADMIN_PASSWORD_SALT, ADMIN_PASSWORD_ITER, 64);
    // обидві перевірки виконуються завжди, щоб не видавати, що саме неправильно
    $loginOk = hash_equals(ADMIN_LOGIN, $login);
    $passOk = hash_equals(ADMIN_PASSWORD_HASH, $hash);
    return $loginOk && $passOk;
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(16));
    }
    return $_SESSION['csrf'];
}

function csrf_ok($token): bool
{
    return is_string($token) && !empty($_SESSION['csrf']) && hash_equals($_SESSION['csrf'], $token);
}
