<?php
// Шаблон форми анкети.
// Потрібні змінні: $questions (масив питань), $old (раніше введені значення), $errors
?>
<h2>Анкета: ендуро-мотоцикли</h2>
<p>Дайте відповіді на кілька запитань — це займе не більше хвилини.</p>

<?php if ($errors): ?>
    <div class="form-errors">
        <strong>Перевірте форму:</strong>
        <ul>
            <?php foreach ($errors as $error): ?>
                <li><?= e($error) ?></li>
            <?php endforeach; ?>
        </ul>
    </div>
<?php endif; ?>

<form method="post" action="survey.php" class="survey-form">

    <div class="field">
        <label for="name">Ваше ім'я</label>
        <input type="text" id="name" name="name" maxlength="100" required
               value="<?= e($old['name'] ?? '') ?>">
    </div>

    <div class="field">
        <label for="email">Електронна пошта</label>
        <input type="email" id="email" name="email" maxlength="150" required
               value="<?= e($old['email'] ?? '') ?>">
    </div>

    <?php foreach ($questions as $id => $q): ?>
        <?php $current = $old[$id] ?? null; ?>

        <?php if ($q['type'] === 'radio'): ?>
            <fieldset class="field">
                <legend><?= e($q['text']) ?></legend>
                <?php foreach ($q['options'] as $i => $option): ?>
                    <label class="choice">
                        <input type="radio" name="<?= e($id) ?>" value="<?= e($option) ?>"
                               <?= $current === $option ? 'checked' : '' ?>>
                        <?= e($option) ?>
                    </label>
                <?php endforeach; ?>
            </fieldset>

        <?php elseif ($q['type'] === 'checkbox'): ?>
            <fieldset class="field">
                <legend><?= e($q['text']) ?></legend>
                <?php foreach ($q['options'] as $option): ?>
                    <label class="choice">
                        <input type="checkbox" name="<?= e($id) ?>[]" value="<?= e($option) ?>"
                               <?= (is_array($current) && in_array($option, $current, true)) ? 'checked' : '' ?>>
                        <?= e($option) ?>
                    </label>
                <?php endforeach; ?>
            </fieldset>

        <?php elseif ($q['type'] === 'select'): ?>
            <div class="field">
                <label for="<?= e($id) ?>"><?= e($q['text']) ?></label>
                <select id="<?= e($id) ?>" name="<?= e($id) ?>">
                    <option value="">— оберіть —</option>
                    <?php foreach ($q['options'] as $option): ?>
                        <option value="<?= e($option) ?>" <?= $current === $option ? 'selected' : '' ?>>
                            <?= e($option) ?>
                        </option>
                    <?php endforeach; ?>
                </select>
            </div>

        <?php else: ?>
            <div class="field">
                <label for="<?= e($id) ?>"><?= e($q['text']) ?></label>
                <textarea id="<?= e($id) ?>" name="<?= e($id) ?>" rows="4" maxlength="1000"><?= e(is_string($current) ? $current : '') ?></textarea>
            </div>
        <?php endif; ?>
    <?php endforeach; ?>

    <button type="submit" class="btn">Надіслати відповіді</button>
</form>
