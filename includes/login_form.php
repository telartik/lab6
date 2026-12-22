<?php // Шаблон: форма входу адміністратора ?>
<h2>Вхід в адмін-панель</h2>

<form method="post" action="admin.php" class="survey-form">
    <input type="hidden" name="action" value="login">
    <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">

    <div class="field">
        <label for="login">Логін</label>
        <input type="text" id="login" name="login" required autocomplete="username">
    </div>

    <div class="field">
        <label for="password">Пароль</label>
        <input type="password" id="password" name="password" required autocomplete="current-password">
    </div>

    <button type="submit" class="btn">Увійти</button>
</form>
