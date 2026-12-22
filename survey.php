<?php
// Сторінка анкети: показує форму, приймає POST-запит, зберігає відповідь
// у базу даних і створює архівну копію у папці survey.
require_once __DIR__ . '/includes/functions.php';

$questions = get_questions();
$errors = [];
$old = [];
$saved = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $result = validate_survey($_POST);
    $errors = $result['errors'];
    $old = $_POST; // щоб не втратити введене, якщо є помилки

    if (!$errors) {
        $saved = save_response($result['data']);
        if ($saved === false) {
            $errors[] = 'Не вдалося зберегти відповідь на сервері. Спробуйте пізніше.';
        }
    }
}

$pageTitle = 'Анкета';
$asideTitle = 'Анкета';
$asideText = 'Опитування про ендуро-мотоцикли та KAYO K2 250.';

include __DIR__ . '/includes/header.php';

if ($saved): ?>
    <h2>Дякуємо, <?= e($saved['name']) ?>!</h2>
    <div class="form-success">
        <p>Вашу відповідь збережено в базі даних, а також створено архівну копію у папці <code>survey</code>.</p>
        <p><strong>Дата й час заповнення форми:</strong> <?= e($saved['submitted_at']) ?></p>
        <?php if (!empty($saved['file'])): ?>
            <p><small>Файл відповіді: survey/<?= e($saved['file']) ?></small></p>
        <?php endif; ?>
    </div>
    <p><a href="survey.php">Заповнити анкету ще раз</a></p>
<?php else:
    include __DIR__ . '/includes/survey_form.php';
endif;

include __DIR__ . '/includes/footer.php';
