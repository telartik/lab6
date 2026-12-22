<?php
// Адмін-панель: перегляд, експорт і видалення відповідей анкети.
// Вхід захищено логіном і паролем, факт входу зберігається у $_SESSION.
require_once __DIR__ . '/includes/functions.php';
start_admin_session();

// ---------- Експорт (лише для адміністратора) ----------
if (is_admin() && isset($_GET['export'])) {
    try {
        $responses = list_responses();
    } catch (Throwable $e) {
        error_log('export: ' . $e->getMessage());
        http_response_code(500);
        header('Content-Type: text/plain; charset=UTF-8');
        echo 'Не вдалося отримати дані з бази даних.';
        exit;
    }
    $stamp = date('Y-m-d_H-i-s');

    if ($_GET['export'] === 'csv') {
        header('Content-Type: text/csv; charset=UTF-8');
        header('Content-Disposition: attachment; filename="survey_' . $stamp . '.csv"');
        export_csv($responses);
        exit;
    }
    if ($_GET['export'] === 'json') {
        header('Content-Type: application/json; charset=UTF-8');
        header('Content-Disposition: attachment; filename="survey_' . $stamp . '.json"');
        echo json_encode($responses, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        exit;
    }
}

// ---------- Обробка POST-дій ----------
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';

    if ($action === 'login' && csrf_ok($_POST['csrf'] ?? '')) {
        $login = is_string($_POST['login'] ?? null) ? $_POST['login'] : '';
        $password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';

        if (check_admin_credentials($login, $password)) {
            session_regenerate_id(true);
            $_SESSION['is_admin'] = true;          // фіксуємо вхід адміністратора
            $_SESSION['admin_login'] = $login;
            $_SESSION['login_time'] = date('d.m.Y H:i:s');
        } else {
            sleep(1); // невелика затримка проти підбору пароля
            $_SESSION['flash'] = ['type' => 'error', 'text' => 'Неправильний логін або пароль.'];
        }
    } elseif (is_admin() && csrf_ok($_POST['csrf'] ?? '')) {
        if ($action === 'logout') {
            $_SESSION = [];
            session_destroy();
            session_start();
            $_SESSION['flash'] = ['type' => 'ok', 'text' => 'Ви вийшли з адмін-панелі.'];
        } elseif ($action === 'delete') {
            $id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            try {
                if ($id !== false && delete_response($id)) {
                    $_SESSION['flash'] = ['type' => 'ok', 'text' => 'Відповідь видалено.'];
                } else {
                    $_SESSION['flash'] = ['type' => 'error', 'text' => 'Не вдалося видалити відповідь.'];
                }
            } catch (Throwable $e) {
                error_log('delete: ' . $e->getMessage());
                $_SESSION['flash'] = ['type' => 'error', 'text' => 'Не вдалося видалити відповідь.'];
            }
        }
    }

    header('Location: admin.php');
    exit;
}

// ---------- Відображення сторінки ----------
$flash = $_SESSION['flash'] ?? null;
unset($_SESSION['flash']);

$pageTitle = 'Адмін-панель';
$asideTitle = 'Адмін-панель';
$asideText = is_admin()
    ? 'Ви увійшли як ' . $_SESSION['admin_login'] . ' (' . $_SESSION['login_time'] . ').'
    : 'Доступ лише для адміністратора.';

include __DIR__ . '/includes/header.php';

if ($flash) {
    $cls = $flash['type'] === 'ok' ? 'form-success' : 'form-errors';
    echo '<div class="' . $cls . '">' . e($flash['text']) . '</div>';
}

if (is_admin()) {
    try {
        $responses = list_responses();
        include __DIR__ . '/includes/admin_table.php';
    } catch (Throwable $e) {
        error_log('admin: ' . $e->getMessage());
        echo '<div class="form-errors">Не вдалося підключитися до бази даних. Перевірте налаштування підключення (includes/config.local.php).</div>';
    }
} else {
    include __DIR__ . '/includes/login_form.php';
}

include __DIR__ . '/includes/footer.php';
