<?php
// Шаблон: таблиця відповідей для адміністратора.
// Потрібні змінні: $responses
?>
<h2>Відповіді на анкету</h2>

<div class="controls">
    <a class="btn" href="admin.php?export=csv">Експорт CSV</a>
    <a class="btn" href="admin.php?export=json">Експорт JSON</a>
    <form method="post" action="admin.php" class="inline-form">
        <input type="hidden" name="action" value="logout">
        <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
        <button type="submit" class="btn btn-secondary">Вийти</button>
    </form>
</div>

<p>
    Сховище даних: <strong><?= e(db_label()) ?></strong>.
    Усього відповідей: <strong><?= count($responses) ?></strong>
</p>

<?php if (!$responses): ?>
    <p>Поки що відповідей немає.</p>
<?php else: ?>
    <div class="table-wrap">
        <table class="admin-table">
            <tr>
                <th>№</th>
                <th>Дата й час</th>
                <th>Респондент</th>
                <th>Відповіді</th>
                <th>Дія</th>
            </tr>
            <?php foreach ($responses as $i => $r): ?>
                <tr>
                    <td><?= $i + 1 ?></td>
                    <td><?= e($r['submitted_at'] ?? '') ?></td>
                    <td>
                        <?= e($r['name'] ?? '') ?><br>
                        <small><?= e($r['email'] ?? '') ?></small>
                    </td>
                    <td>
                        <?php foreach (($r['answers'] ?? []) as $a): ?>
                            <div class="answer">
                                <small><?= e($a['question'] ?? '') ?></small><br>
                                <?php $ans = $a['answer'] ?? ''; ?>
                                <strong><?= e(is_array($ans) ? implode(', ', $ans) : $ans) ?></strong>
                            </div>
                        <?php endforeach; ?>
                    </td>
                    <td>
                        <form method="post" action="admin.php" onsubmit="return confirm('Видалити цю відповідь?');">
                            <input type="hidden" name="action" value="delete">
                            <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                            <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
                            <button type="submit" class="btn btn-danger">Видалити</button>
                        </form>
                    </td>
                </tr>
            <?php endforeach; ?>
        </table>
    </div>
<?php endif; ?>
