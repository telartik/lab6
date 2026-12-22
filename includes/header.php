<?php
// Шаблон: початок сторінки (шапка, меню, початок контейнера і бічна панель)
// Змінні, які задає сторінка перед підключенням: $pageTitle, $asideTitle, $asideText
$pageTitle = $pageTitle ?? 'Анкета';
$asideTitle = $asideTitle ?? $pageTitle;
$asideText = $asideText ?? '';
?>
<!DOCTYPE html>
<html lang="uk">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>KAYO K2 250 - <?= e($pageTitle) ?></title>
    <link rel="stylesheet" href="style.css">
</head>

<body>

<header>
    <h1>KAYO K2 250</h1>
    <p>Ендуро-мотоцикл для міста та бездоріжжя</p>
</header>

<nav>
    <a href="index.html">Головна</a>
    <a href="about.html">Про мотоцикл</a>
    <a href="specs.html">Характеристики</a>
    <a href="advantages.html">Переваги</a>
    <a href="animation.html">Анімація</a>
    <a href="game.html">Гра</a>
    <a href="survey.php">Анкета</a>
</nav>

<div class="container">

    <aside>
        <h3><?= e($asideTitle) ?></h3>
        <p><?= e($asideText) ?></p>
    </aside>

    <main>
