<?php
// Робота з базою даних (лабораторна робота №6, бонус 3).
// Підтримуються SQLite (за замовчуванням, без налаштування сервера)
// та MySQL/MariaDB (на хостингу). Уся робота йде через PDO і підготовлені запити.

require_once __DIR__ . '/config.php';

/** Єдине PDO-підключення до БД. Таблиці створюються автоматично за потреби. */
function db(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    $driver = strtolower((string)DB_DRIVER);

    if ($driver === 'sqlite') {
        $dir = dirname(DB_SQLITE_PATH);
        if (!is_dir($dir) && !mkdir($dir, 0775, true)) {
            throw new RuntimeException('Не вдалося створити папку для бази даних: ' . $dir);
        }
        $pdo = new PDO('sqlite:' . DB_SQLITE_PATH, null, null, $options);
        $pdo->exec('PRAGMA foreign_keys = ON');
        $pdo->exec('PRAGMA busy_timeout = 5000');
    } elseif ($driver === 'mysql') {
        $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
        $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
    } else {
        throw new RuntimeException('Невідомий драйвер бази даних: ' . DB_DRIVER);
    }

    db_create_schema($pdo);
    db_import_legacy_json_once($pdo);

    return $pdo;
}

/** Назва сховища для виведення в інтерфейсі */
function db_label(): string
{
    if (strtolower((string)DB_DRIVER) === 'mysql') {
        return 'MySQL (' . DB_NAME . ')';
    }
    return 'SQLite (' . basename(DB_SQLITE_PATH) . ')';
}

/** Створює таблиці, якщо їх ще немає. */
function db_create_schema(PDO $pdo): void
{
    if (strtolower((string)DB_DRIVER) === 'mysql') {
        $pdo->exec("CREATE TABLE IF NOT EXISTS survey_responses (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            submitted_at DATETIME NOT NULL,
            respondent_name VARCHAR(100) NOT NULL,
            email VARCHAR(150) NOT NULL,
            legacy_file VARCHAR(120) DEFAULT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uq_legacy_file (legacy_file)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        $pdo->exec("CREATE TABLE IF NOT EXISTS survey_answers (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            response_id INT UNSIGNED NOT NULL,
            question_key VARCHAR(16) NOT NULL,
            answer_text TEXT NOT NULL,
            PRIMARY KEY (id),
            KEY idx_answers_response (response_id),
            CONSTRAINT fk_answers_response FOREIGN KEY (response_id)
                REFERENCES survey_responses (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        $pdo->exec("CREATE TABLE IF NOT EXISTS survey_meta (
            meta_key VARCHAR(64) NOT NULL,
            meta_value VARCHAR(255) NOT NULL,
            PRIMARY KEY (meta_key)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    } else {
        $pdo->exec("CREATE TABLE IF NOT EXISTS survey_responses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            submitted_at TEXT NOT NULL,
            respondent_name TEXT NOT NULL,
            email TEXT NOT NULL,
            legacy_file TEXT UNIQUE
        )");

        $pdo->exec("CREATE TABLE IF NOT EXISTS survey_answers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            response_id INTEGER NOT NULL REFERENCES survey_responses (id) ON DELETE CASCADE,
            question_key TEXT NOT NULL,
            answer_text TEXT NOT NULL
        )");

        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_answers_response ON survey_answers (response_id)');

        $pdo->exec("CREATE TABLE IF NOT EXISTS survey_meta (
            meta_key TEXT PRIMARY KEY,
            meta_value TEXT NOT NULL
        )");
    }
}

/** Читання службового значення з таблиці survey_meta */
function db_meta_get(PDO $pdo, string $key): ?string
{
    $stmt = $pdo->prepare('SELECT meta_value FROM survey_meta WHERE meta_key = ?');
    $stmt->execute([$key]);
    $value = $stmt->fetchColumn();
    return $value === false ? null : (string)$value;
}

/** Запис службового значення в таблицю survey_meta */
function db_meta_set(PDO $pdo, string $key, string $value): void
{
    $stmt = $pdo->prepare('REPLACE INTO survey_meta (meta_key, meta_value) VALUES (?, ?)');
    $stmt->execute([$key, $value]);
}

/**
 * Додає одну відповідь у БД: рядок у survey_responses та рядки відповідей
 * у survey_answers (для множинного вибору — окремий рядок на кожен варіант).
 * Повертає id створеного запису.
 */
function db_insert_response_record(
    PDO $pdo,
    string $submittedAtDb,
    string $name,
    string $email,
    array $answers,
    ?string $legacyFile = null
): int {
    $own = !$pdo->inTransaction();
    if ($own) {
        $pdo->beginTransaction();
    }

    try {
        $stmt = $pdo->prepare(
            'INSERT INTO survey_responses (submitted_at, respondent_name, email, legacy_file) VALUES (?, ?, ?, ?)'
        );
        $stmt->execute([$submittedAtDb, $name, $email, $legacyFile]);
        $id = (int)$pdo->lastInsertId();

        $answerStmt = $pdo->prepare(
            'INSERT INTO survey_answers (response_id, question_key, answer_text) VALUES (?, ?, ?)'
        );

        foreach ($answers as $questionKey => $item) {
            // Варіант із масиву перевірки: ['question' => ..., 'answer' => ...]
            $value = (is_array($item) && array_key_exists('answer', $item)) ? $item['answer'] : $item;
            $values = is_array($value) ? $value : [$value];

            foreach ($values as $v) {
                if (!is_scalar($v)) {
                    continue;
                }
                $text = trim((string)$v);
                if ($text === '') {
                    continue;
                }
                $answerStmt->execute([$id, (string)$questionKey, $text]);
            }
        }

        if ($own) {
            $pdo->commit();
        }
        return $id;
    } catch (Throwable $e) {
        if ($own && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/** Перетворює дату з БД ('РРРР-ММ-ДД ГГ:ХХ:СС') у формат для сторінки ('ДД.ММ.РРРР ГГ:ХХ:СС') */
function db_format_datetime(string $value): string
{
    $dt = DateTime::createFromFormat('Y-m-d H:i:s', substr($value, 0, 19));
    return $dt ? $dt->format('d.m.Y H:i:s') : $value;
}

/** Усі відповіді з БД, найновіші першими, у структурі, зручній для шаблонів. */
function db_fetch_responses(): array
{
    $pdo = db();
    $questions = get_questions();

    $rows = $pdo->query(
        'SELECT id, submitted_at, respondent_name, email FROM survey_responses ORDER BY submitted_at DESC, id DESC'
    )->fetchAll();

    if (!$rows) {
        return [];
    }

    $answerRows = $pdo->query(
        'SELECT response_id, question_key, answer_text FROM survey_answers ORDER BY id ASC'
    )->fetchAll();

    $grouped = [];
    foreach ($answerRows as $a) {
        $grouped[(int)$a['response_id']][(string)$a['question_key']][] = $a['answer_text'];
    }

    $result = [];
    foreach ($rows as $row) {
        $id = (int)$row['id'];
        $answers = [];
        foreach ($questions as $qid => $q) {
            $values = $grouped[$id][$qid] ?? [];
            if ($q['type'] === 'checkbox') {
                $answer = $values; // масив обраних варіантів
            } else {
                $answer = $values[0] ?? '— (без відповіді)';
            }
            $answers[$qid] = ['question' => $q['text'], 'answer' => $answer];
        }

        $result[] = [
            'id' => $id,
            'submitted_at' => db_format_datetime((string)$row['submitted_at']),
            'name' => (string)$row['respondent_name'],
            'email' => (string)$row['email'],
            'answers' => $answers,
        ];
    }

    return $result;
}

/** Видаляє відповідь разом з її відповідями на питання (каскадне видалення). */
function db_delete_response(int $id): bool
{
    $stmt = db()->prepare('DELETE FROM survey_responses WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->rowCount() > 0;
}

/**
 * Одноразовий імпорт старих відповідей із папки survey/*.json у базу даних.
 * Виконується лише один раз (факт імпорту зберігається в survey_meta),
 * тому видалені в адмінці відповіді не з'являться знову.
 */
function db_import_legacy_json_once(PDO $pdo): void
{
    if (db_meta_get($pdo, 'legacy_json_imported') !== null) {
        return;
    }

    $files = glob(SURVEY_DIR . '/*.json');
    if ($files === false) {
        $files = [];
    }
    sort($files);

    $own = !$pdo->inTransaction();
    if ($own) {
        $pdo->beginTransaction();
    }

    try {
        $check = $pdo->prepare('SELECT id FROM survey_responses WHERE legacy_file = ?');

        foreach ($files as $path) {
            $record = json_decode((string)file_get_contents($path), true);
            if (!is_array($record)) {
                continue;
            }

            $legacyFile = basename($path);
            $check->execute([$legacyFile]);
            if ($check->fetchColumn() !== false) {
                continue;
            }

            $name = trim((string)($record['name'] ?? ''));
            $email = trim((string)($record['email'] ?? ''));
            $answers = $record['answers'] ?? null;
            if ($name === '' || $email === '' || !is_array($answers)) {
                continue;
            }

            $dt = DateTime::createFromFormat('d.m.Y H:i:s', (string)($record['submitted_at'] ?? ''));
            $submittedAtDb = $dt ? $dt->format('Y-m-d H:i:s') : date('Y-m-d H:i:s');

            db_insert_response_record($pdo, $submittedAtDb, $name, $email, $answers, $legacyFile);
        }

        db_meta_set($pdo, 'legacy_json_imported', date('Y-m-d H:i:s'));
        if ($own) {
            $pdo->commit();
        }
    } catch (Throwable $e) {
        if ($own && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
