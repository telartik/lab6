// Міні-гра «KAYO K2 250: Ендуро-траса» (JavaScript + Canvas).
// Ендуро-мотоцикл автоматично рухається трасою, гравець стрибає через
// перешкоди (камені, колоди, пеньки) та збирає пальне. Є 3 спроби,
// рекорд зберігається у localStorage. Працює без сервера (статична сторінка).
(function () {
    'use strict';

    var canvas = document.getElementById('gameCanvas');
    if (!canvas || !canvas.getContext) {
        return;
    }

    var ctx = canvas.getContext('2d');
    var W = 960;              // логічна ширина поля
    var H = 420;              // логічна висота поля
    var GROUND = 330;         // рівень траси (y)
    var BIKE_X = 190;         // постійна позиція мотоцикла на екрані
    var GRAVITY = 2300;       // прискорення вільного падіння, px/с²
    var JUMP_V = 760;         // початкова швидкість стрибка, px/с
    var BASE_SPEED = 350;     // початкова швидкість траси, px/с
    var MAX_SPEED = 700;      // максимальна швидкість
    var MAX_LIVES = 3;

    var STORAGE_BEST = 'kayo_k2_game_best';
    var STORAGE_MUTE = 'kayo_k2_game_mute';

    // ---------- Елементи інтерфейсу ----------
    var elScore = document.getElementById('gameScore');
    var elDistance = document.getElementById('gameDistance');
    var elBest = document.getElementById('gameBest');
    var elLives = document.getElementById('gameLives');
    var elStatus = document.getElementById('gameStatusText');
    var btnPrimary = document.getElementById('gamePrimary');
    var btnJump = document.getElementById('gameJump');
    var btnSound = document.getElementById('gameSound');

    // ---------- Локальне сховище ----------
    function readStorage(key, fallback) {
        try {
            var v = window.localStorage.getItem(key);
            return v === null ? fallback : v;
        } catch (e) {
            return fallback;
        }
    }

    function writeStorage(key, value) {
        try {
            window.localStorage.setItem(key, String(value));
        } catch (e) { /* приватний режим або сховище вимкнено */ }
    }

    var best = parseInt(readStorage(STORAGE_BEST, '0'), 10);
    if (!isFinite(best) || best < 0) {
        best = 0;
    }
    var muted = readStorage(STORAGE_MUTE, '0') === '1';

    // ---------- Звук (Web Audio API, без зовнішніх файлів) ----------
    var audioCtx = null;

    function getAudio() {
        if (muted) {
            return null;
        }
        try {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) {
                return null;
            }
            if (!audioCtx) {
                audioCtx = new AC();
            }
            if (audioCtx.state === 'suspended') {
                audioCtx.resume();
            }
            return audioCtx;
        } catch (e) {
            return null;
        }
    }

    function beep(freqStart, freqEnd, duration, type, volume, delay) {
        var ac = getAudio();
        if (!ac) {
            return;
        }
        try {
            var t0 = ac.currentTime + (delay || 0);
            var osc = ac.createOscillator();
            var gain = ac.createGain();
            osc.type = type || 'square';
            osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.exponentialRampToValueAtTime(volume || 0.07, t0 + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
            osc.connect(gain);
            gain.connect(ac.destination);
            osc.start(t0);
            osc.stop(t0 + duration + 0.03);
        } catch (e) { /* звук не критичний для гри */ }
    }

    function soundJump() { beep(300, 560, 0.14, 'square', 0.055); }
    function soundCollect() {
        beep(660, 990, 0.10, 'triangle', 0.085);
        beep(990, 1320, 0.10, 'triangle', 0.065, 0.07);
    }
    function soundHit() { beep(180, 55, 0.28, 'sawtooth', 0.09); }
    function soundOver() {
        beep(440, 330, 0.18, 'triangle', 0.08);
        beep(330, 220, 0.20, 'triangle', 0.08, 0.17);
        beep(220, 110, 0.34, 'triangle', 0.08, 0.35);
    }

    function updateSoundButton() {
        if (!btnSound) {
            return;
        }
        btnSound.textContent = muted ? 'Звук: вимк.' : 'Звук: увімк.';
        btnSound.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }

    function toggleSound() {
        muted = !muted;
        writeStorage(STORAGE_MUTE, muted ? '1' : '0');
        updateSoundButton();
        if (!muted) {
            soundCollect();
        }
    }

    // ---------- Стан гри ----------
    var state = 'ready';       // ready | running | paused | over
    var lives = MAX_LIVES;
    var newRecord = false;

    var bike = { h: 0, vy: 0, onGround: true, wheelAngle: 0 };
    var obstacles = [];
    var fuels = [];
    var particles = [];
    var distance = 0;          // пройдений шлях, px
    var bonus = 0;             // бали за пальне
    var speed = BASE_SPEED;    // поточна швидкість, px/с
    var elapsed = 0;           // час заїзду, с
    var spawnAt = 0;           // на якій дистанції з'явиться наступна перешкода
    var fuelAt = 0;            // на якій дистанції з'явиться наступне пальне
    var dustTimer = 0;
    var shake = 0;             // сила тремтіння екрана
    var flash = 0;             // червона засвітка після зіткнення
    var invuln = 0;            // час невразливості після зіткнення, с
    var lastTime = 0;
    var timeNow = 0;           // час для анімації інтерфейсу

    var OBSTACLE_TYPES = [
        { type: 'stone', w: 42, h: 40 },
        { type: 'log', w: 74, h: 34 },
        { type: 'stump', w: 46, h: 54 },
        { type: 'stone', w: 42, h: 40 }
    ];

    function rand(min, max) {
        return min + Math.random() * (max - min);
    }

    function currentScore() {
        return Math.floor(distance / 15) + bonus;
    }

    function currentMeters() {
        return Math.floor(distance / 15);
    }

    function updateHud() {
        if (elScore) { elScore.textContent = String(currentScore()); }
        if (elDistance) { elDistance.textContent = String(currentMeters()); }
        if (elBest) { elBest.textContent = String(best); }
        if (elLives) {
            var full = '';
            var empty = '';
            for (var i = 0; i < MAX_LIVES; i++) {
                if (i < lives) { full += '♥'; } else { empty += '♡'; }
            }
            elLives.textContent = full + empty;
            elLives.setAttribute('aria-label', 'Залишилось спроб: ' + lives);
        }
    }

    function setStatus(text) {
        if (elStatus) {
            elStatus.textContent = text;
        }
    }

    function updateButtons() {
        if (!btnPrimary) {
            return;
        }
        if (state === 'ready') {
            btnPrimary.textContent = 'Старт';
        } else if (state === 'running') {
            btnPrimary.textContent = 'Пауза';
        } else if (state === 'paused') {
            btnPrimary.textContent = 'Продовжити';
        } else {
            btnPrimary.textContent = 'Заново';
        }
    }

    // ---------- Керування станом ----------
    function resetGame() {
        lives = MAX_LIVES;
        newRecord = false;
        bike = { h: 0, vy: 0, onGround: true, wheelAngle: 0 };
        obstacles = [];
        fuels = [];
        particles = [];
        distance = 0;
        bonus = 0;
        speed = BASE_SPEED;
        elapsed = 0;
        spawnAt = 560;
        fuelAt = 820;
        dustTimer = 0;
        shake = 0;
        flash = 0;
        invuln = 0;
        updateHud();
    }

    function startGame() {
        resetGame();
        state = 'running';
        updateButtons();
        setStatus('Заїзд триває: стрибайте через перешкоди та збирайте пальне.');
        getAudio();
    }

    function pauseGame() {
        if (state !== 'running') {
            return;
        }
        state = 'paused';
        shake = 0;
        updateButtons();
        setStatus('Пауза. Натисніть «Продовжити» або клавішу P.');
    }

    function resumeGame() {
        if (state !== 'paused') {
            return;
        }
        state = 'running';
        updateButtons();
        setStatus('Заїзд триває: стрибайте через перешкоди та збирайте пальне.');
    }

    function togglePause() {
        if (state === 'running') {
            pauseGame();
        } else if (state === 'paused') {
            resumeGame();
        } else {
            startGame();
        }
    }

    function primaryAction() {
        if (state === 'running') {
            pauseGame();
        } else if (state === 'paused') {
            resumeGame();
        } else {
            startGame();
        }
    }

    function jump() {
        if (state === 'ready' || state === 'over') {
            startGame();
            return;
        }
        if (state === 'paused') {
            resumeGame();
            return;
        }
        if (state === 'running' && bike.onGround) {
            bike.onGround = false;
            bike.vy = JUMP_V;
            bike.h = 0.01;
            soundJump();
            spawnDust(BIKE_X - 40, GROUND - 2, 6, 1.2);
        }
    }

    function releaseJump() {
        // Якщо клавішу/кнопку відпустити рано — стрибок буде нижчим.
        if (state === 'running' && !bike.onGround && bike.vy > 330) {
            bike.vy = 330;
        }
    }

    function gameOver() {
        state = 'over';
        shake = 0;
        var score = currentScore();
        if (score > best) {
            best = score;
            newRecord = true;
            writeStorage(STORAGE_BEST, best);
        }
        updateHud();
        updateButtons();
        setStatus('Заїзд завершено. Ваш результат: ' + score + ' очок, дистанція ' + currentMeters() + ' м. Натисніть «Заново», щоб спробувати ще раз.');
        soundOver();
    }

    // ---------- Частинки ----------
    function addParticle(x, y, vx, vy, life, size, color) {
        if (particles.length > 160) {
            particles.shift();
        }
        particles.push({
            x: x, y: y, vx: vx, vy: vy,
            life: life, maxLife: life,
            size: size, color: color
        });
    }

    function spawnDust(x, y, count, power) {
        for (var i = 0; i < count; i++) {
            addParticle(
                x + rand(-8, 8),
                y + rand(-4, 2),
                rand(-70, 15) * power,
                rand(-90, -15) * power,
                rand(0.35, 0.7),
                rand(3, 7),
                Math.random() < 0.5 ? '#d2b07c' : '#b88f5c'
            );
        }
    }

    function spawnBurst(x, y, colors, count) {
        for (var i = 0; i < count; i++) {
            var a = rand(0, Math.PI * 2);
            var v = rand(60, 260);
            addParticle(
                x, y,
                Math.cos(a) * v,
                Math.sin(a) * v - 40,
                rand(0.35, 0.75),
                rand(3, 6),
                colors[Math.floor(Math.random() * colors.length)]
            );
        }
    }

    // ---------- Поява перешкод і пального ----------
    function spawnObstacle() {
        var pool = OBSTACLE_TYPES;
        var def = pool[Math.floor(Math.random() * pool.length)];
        // Після 20 секунд іноді трапляється більший камінь.
        if (elapsed > 20 && Math.random() < 0.22) {
            def = { type: 'boulder', w: 56, h: 48 };
        }
        obstacles.push({
            type: def.type,
            x: W + 70,
            w: def.w,
            h: def.h,
            seed: Math.random(),
            hit: false
        });

        var gapTime = rand(1.0, 1.75) - Math.min(0.22, elapsed * 0.004);
        gapTime = Math.max(0.84, gapTime);
        // Наступна перешкода з'явиться за екраном через gapTime секунд руху.
        spawnAt = distance + Math.max(speed * gapTime, 330);
    }

    function spawnFuel() {
        // Не ставимо пальне впритул до перешкоди, щоб його можна було взяти.
        for (var i = 0; i < obstacles.length; i++) {
            if (obstacles[i].x > W - 60) {
                fuelAt = distance + speed * 0.3;
                return;
            }
        }
        fuels.push({
            x: W + 70,
            baseY: GROUND - rand(78, 138),
            y: GROUND - 100,
            phase: rand(0, Math.PI * 2),
            taken: false
        });
        fuelAt = distance + speed * rand(1.1, 2.4);
    }

    // ---------- Оновлення логіки ----------
    function update(dt) {
        timeNow += dt;
        elapsed += dt;
        speed = Math.min(MAX_SPEED, speed + 6.5 * dt);
        distance += speed * dt;
        bike.wheelAngle += (speed * dt) / 22;

        if (invuln > 0) { invuln = Math.max(0, invuln - dt); }
        if (shake > 0) { shake = Math.max(0, shake - 42 * dt); }
        if (flash > 0) { flash = Math.max(0, flash - 2.8 * dt); }

        // Політ і приземлення
        if (!bike.onGround) {
            bike.vy -= GRAVITY * dt;
            bike.h += bike.vy * dt;
            if (bike.h <= 0) {
                var fallSpeed = -bike.vy;
                bike.h = 0;
                bike.vy = 0;
                bike.onGround = true;
                spawnDust(BIKE_X - 30, GROUND - 2, 8, 1.3);
                if (fallSpeed > 500) {
                    spawnDust(BIKE_X + 34, GROUND - 2, 5, 1.0);
                }
            }
        }

        // Пилюка з-під заднього колеса
        dustTimer -= dt;
        if (bike.onGround && dustTimer <= 0) {
            dustTimer = 0.055;
            addParticle(
                BIKE_X - 52 + rand(-5, 5),
                GROUND - 3 + rand(-3, 1),
                rand(-120, -50),
                rand(-60, -10),
                rand(0.25, 0.5),
                rand(3, 6),
                Math.random() < 0.5 ? '#d2b07c' : '#bd9663'
            );
        }

        // Поява нових об'єктів
        if (distance >= spawnAt) {
            spawnObstacle();
        }
        if (distance >= fuelAt) {
            spawnFuel();
        }

        // Рух перешкод і перевірка зіткнень
        var i;
        for (i = obstacles.length - 1; i >= 0; i--) {
            var o = obstacles[i];
            o.x -= speed * dt;
            if (o.x + o.w < -30) {
                obstacles.splice(i, 1);
                continue;
            }

            if (!o.hit && invuln <= 0) {
                var bikeBottom = GROUND - bike.h;
                var bikeLeft = BIKE_X - 42;
                var bikeRight = BIKE_X + 44;
                var oTop = GROUND - o.h + 7;
                if (bikeRight > o.x + 6 && bikeLeft < o.x + o.w - 6 && bikeBottom > oTop) {
                    o.hit = true;
                    lives -= 1;
                    invuln = 1.7;
                    shake = 12;
                    flash = 1;
                    speed = Math.max(320, speed - 90);
                    spawnBurst(o.x + o.w / 2, GROUND - o.h / 2, ['#9aa0a6', '#6f757b', '#d2b07c'], 14);
                    soundHit();
                    updateHud();
                    if (lives <= 0) {
                        gameOver();
                        return;
                    }
                }
            }
        }

        // Рух пального та збирання
        var bikeTop = GROUND - bike.h - 62;
        var bikeBase = GROUND - bike.h;
        for (i = fuels.length - 1; i >= 0; i--) {
            var f = fuels[i];
            f.x -= speed * dt;
            f.y = f.baseY + Math.sin(timeNow * 4 + f.phase) * 4;
            if (f.x < -40) {
                fuels.splice(i, 1);
                continue;
            }
            var fx = f.x;
            var overlapX = fx + 18 > BIKE_X - 42 && fx - 18 < BIKE_X + 44;
            var overlapY = f.y + 22 > bikeTop && f.y - 22 < bikeBase;
            if (overlapX && overlapY) {
                fuels.splice(i, 1);
                bonus += 25;
                spawnBurst(fx, f.y, ['#ff8a1f', '#ffd166', '#ffffff'], 12);
                soundCollect();
                updateHud();
            }
        }

        // Частинки
        for (i = particles.length - 1; i >= 0; i--) {
            var p = particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            p.x += (p.vx - speed * 0.25) * dt;
            p.y += p.vy * dt;
            p.vy += 180 * dt;
        }

        // Рекорд оновлюється одразу, щоб гравець бачив свій прогрес
        var score = currentScore();
        if (score > best) {
            best = score;
        }
        updateHud();
    }

    // ---------- Допоміжні функції малювання ----------
    function roundRectPath(x, y, w, h, r) {
        var rad = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.arcTo(x + w, y, x + w, y + h, rad);
        ctx.arcTo(x + w, y + h, x, y + h, rad);
        ctx.arcTo(x, y + h, x, y, rad);
        ctx.arcTo(x, y, x + w, y, rad);
        ctx.closePath();
    }

    function line(x1, y1, x2, y2) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }

    function groundShadow(cx, gy, rx) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.beginPath();
        ctx.ellipse(cx, gy + 2, rx, 5, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // ---------- Малювання фону ----------
    function drawTree(x, groundY, scale) {
        ctx.save();
        ctx.translate(x, groundY);
        ctx.scale(scale, scale);
        // стовбур
        ctx.fillStyle = '#5a4632';
        ctx.fillRect(-3, -16, 6, 16);
        // гілки-яруси
        var greens = ['#2f6b3f', '#377a49', '#2b6239'];
        for (var layer = 0; layer < 3; layer++) {
            var baseY = -12 - layer * 20;
            var width = 30 - layer * 6;
            var height = 34 - layer * 3;
            ctx.fillStyle = greens[layer % greens.length];
            ctx.beginPath();
            ctx.moveTo(0, baseY - height);
            ctx.lineTo(width, baseY);
            ctx.lineTo(-width, baseY);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    function drawBackground() {
        // Небо
        var sky = ctx.createLinearGradient(0, 0, 0, GROUND);
        sky.addColorStop(0, '#b8d5ea');
        sky.addColorStop(0.6, '#e6edf2');
        sky.addColorStop(1, '#f7efe4');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Сонце
        ctx.fillStyle = 'rgba(255, 188, 105, 0.28)';
        ctx.beginPath();
        ctx.arc(790, 88, 66, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffb45c';
        ctx.beginPath();
        ctx.arc(790, 88, 36, 0, Math.PI * 2);
        ctx.fill();

        // Далекі гори (повільний паралакс)
        var x, wx, y;
        ctx.fillStyle = '#a3b7c6';
        ctx.beginPath();
        ctx.moveTo(0, GROUND);
        for (x = 0; x <= W; x += 12) {
            wx = x + distance * 0.12;
            y = 238 - 50 * Math.sin(wx * 0.0032) - 22 * Math.sin(wx * 0.0091 + 1.3) - 9 * Math.sin(wx * 0.021);
            ctx.lineTo(x, y);
        }
        ctx.lineTo(W, GROUND);
        ctx.closePath();
        ctx.fill();

        // Середні пагорби
        ctx.fillStyle = '#7f9b88';
        ctx.beginPath();
        ctx.moveTo(0, GROUND);
        for (x = 0; x <= W; x += 12) {
            wx = x + distance * 0.3;
            y = 288 - 32 * Math.sin(wx * 0.005 + 0.5) - 13 * Math.sin(wx * 0.013 + 2.1);
            ctx.lineTo(x, y);
        }
        ctx.lineTo(W, GROUND);
        ctx.closePath();
        ctx.fill();

        // Дерева вздовж траси
        var spacing = 155;
        var offset = distance * 0.55;
        var start = Math.floor(offset / spacing);
        for (var i = start - 1; i < start + Math.ceil(W / spacing) + 2; i++) {
            var sx = i * spacing - offset + ((Math.abs(i) * 53) % 44) - 12;
            var scale = 0.8 + ((Math.abs(i) * 37) % 11) / 22;
            drawTree(sx, GROUND + 2, scale);
        }
    }

    function drawGround() {
        // Трава
        ctx.fillStyle = '#4f8f3c';
        ctx.fillRect(0, GROUND - 6, W, 12);
        ctx.fillStyle = '#3f7730';
        ctx.fillRect(0, GROUND + 4, W, 4);

        // Ґрунт
        ctx.fillStyle = '#8a5a2d';
        ctx.fillRect(0, GROUND + 6, W, 46);
        ctx.fillStyle = '#6f4722';
        ctx.fillRect(0, GROUND + 52, W, H - GROUND - 52);

        // Текстура ґрунту, що рухається разом із трасою
        var period = 96;
        var shift = distance % period;
        for (var i = -1; i < W / period + 2; i++) {
            var idx = i + Math.floor(distance / period);
            var x = i * period - shift + ((Math.abs(idx) * 37) % 46);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
            ctx.fillRect(x, GROUND + 24 + ((Math.abs(idx) * 13) % 18), 28, 4);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
            ctx.beginPath();
            ctx.ellipse(x + 44, GROUND + 64 + ((Math.abs(idx) * 7) % 14), 8, 4, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // Травинки на узбіччі
        var grassShift = distance % 64;
        ctx.strokeStyle = '#3d7a2f';
        ctx.lineWidth = 2;
        for (var g = -1; g < W / 64 + 2; g++) {
            var gx = g * 64 - grassShift + 18;
            ctx.beginPath();
            ctx.moveTo(gx, GROUND - 4);
            ctx.lineTo(gx - 3, GROUND - 11);
            ctx.moveTo(gx + 4, GROUND - 4);
            ctx.lineTo(gx + 6, GROUND - 12);
            ctx.stroke();
        }
    }

    // ---------- Малювання перешкод ----------
    function drawStone(x, gy, w, h) {
        groundShadow(x + w / 2, gy, w * 0.56);
        ctx.fillStyle = '#8d949c';
        ctx.beginPath();
        ctx.moveTo(x + 4, gy);
        ctx.quadraticCurveTo(x - 2, gy - h * 0.55, x + w * 0.3, gy - h * 0.92);
        ctx.quadraticCurveTo(x + w * 0.6, gy - h * 1.04, x + w * 0.8, gy - h * 0.78);
        ctx.quadraticCurveTo(x + w + 2, gy - h * 0.42, x + w - 4, gy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#646b73';
        ctx.lineWidth = 2;
        ctx.stroke();
        // світлий відблиск
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath();
        ctx.ellipse(x + w * 0.4, gy - h * 0.66, w * 0.2, h * 0.11, -0.5, 0, Math.PI * 2);
        ctx.fill();
        // тріщина
        ctx.strokeStyle = 'rgba(50, 55, 60, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.62, gy - h * 0.58);
        ctx.lineTo(x + w * 0.52, gy - h * 0.34);
        ctx.lineTo(x + w * 0.62, gy - h * 0.18);
        ctx.stroke();
    }

    function drawLog(x, gy, w, h) {
        groundShadow(x + w / 2, gy, w * 0.55);
        ctx.fillStyle = '#8b5a2b';
        roundRectPath(x, gy - h, w, h, h / 2);
        ctx.fill();
        ctx.strokeStyle = '#5f3c1b';
        ctx.lineWidth = 3;
        ctx.stroke();
        // кора
        ctx.strokeStyle = 'rgba(65, 38, 12, 0.4)';
        ctx.lineWidth = 2;
        line(x + 16, gy - h * 0.3, x + w - 30, gy - h * 0.3);
        line(x + 24, gy - h * 0.68, x + w - 44, gy - h * 0.68);
        ctx.fillStyle = '#5f3c1b';
        ctx.beginPath();
        ctx.arc(x + w * 0.42, gy - h * 0.5, 3.5, 0, Math.PI * 2);
        ctx.fill();
        // спил
        ctx.fillStyle = '#d6a86c';
        ctx.beginPath();
        ctx.ellipse(x + w - 8, gy - h / 2, 7, h / 2 - 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8b5a2b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x + w - 8, gy - h / 2, 3.5, h / 4, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    function drawStump(x, gy, w, h) {
        groundShadow(x + w / 2, gy, w * 0.55);
        var topY = gy - h + 8;
        // коріння
        ctx.fillStyle = '#6b431f';
        ctx.beginPath();
        ctx.moveTo(x + 6, gy);
        ctx.lineTo(x - 6, gy + 1);
        ctx.lineTo(x + 12, gy - 12);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + w - 6, gy);
        ctx.lineTo(x + w + 6, gy + 1);
        ctx.lineTo(x + w - 12, gy - 12);
        ctx.closePath();
        ctx.fill();
        // стовбур
        ctx.fillStyle = '#7a4d25';
        roundRectPath(x + 6, topY, w - 12, gy - topY, 6);
        ctx.fill();
        ctx.strokeStyle = '#5a3616';
        ctx.lineWidth = 2;
        ctx.stroke();
        // кора
        ctx.strokeStyle = 'rgba(60, 35, 10, 0.45)';
        ctx.lineWidth = 2;
        line(x + 15, topY + 8, x + 14, gy - 8);
        line(x + w - 16, topY + 10, x + w - 15, gy - 10);
        line(x + w / 2 + 2, topY + 9, x + w / 2 + 3, gy - 6);
        // спил
        ctx.fillStyle = '#dcb27a';
        ctx.beginPath();
        ctx.ellipse(x + w / 2, topY, (w - 12) / 2, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#a97b46';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x + w / 2, topY, (w - 12) / 4, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    function drawObstacle(o) {
        if (o.type === 'log') {
            drawLog(o.x, GROUND, o.w, o.h);
        } else if (o.type === 'stump') {
            drawStump(o.x, GROUND, o.w, o.h);
        } else if (o.type === 'boulder') {
            drawStone(o.x, GROUND, o.w, o.h);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.lineWidth = 2;
            line(o.x + 16, GROUND - o.h * 0.3, o.x + 26, GROUND - o.h * 0.42);
        } else {
            drawStone(o.x, GROUND, o.w, o.h);
        }
    }

    // ---------- Малювання пального ----------
    function drawFuel(f) {
        var x = f.x;
        var y = f.y;
        // сяйво
        ctx.fillStyle = 'rgba(255, 170, 60, 0.2)';
        ctx.beginPath();
        ctx.arc(x, y, 27 + Math.sin(timeNow * 5 + f.phase) * 2, 0, Math.PI * 2);
        ctx.fill();
        // ручка
        ctx.strokeStyle = '#b34700';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 14);
        ctx.lineTo(x - 6, y - 21);
        ctx.lineTo(x + 8, y - 21);
        ctx.lineTo(x + 8, y - 14);
        ctx.stroke();
        // кришка
        ctx.fillStyle = '#333333';
        ctx.fillRect(x + 7, y - 21, 7, 5);
        // корпус каністри
        ctx.fillStyle = '#ff6a00';
        roundRectPath(x - 14, y - 15, 28, 32, 5);
        ctx.fill();
        ctx.strokeStyle = '#b34700';
        ctx.lineWidth = 2;
        ctx.stroke();
        // біла наліпка з краплею
        ctx.fillStyle = '#ffffff';
        roundRectPath(x - 9, y - 7, 18, 16, 3);
        ctx.fill();
        ctx.fillStyle = '#ff6a00';
        ctx.beginPath();
        ctx.moveTo(x, y - 4);
        ctx.quadraticCurveTo(x + 6, y + 3, x, y + 6);
        ctx.quadraticCurveTo(x - 6, y + 3, x, y - 4);
        ctx.closePath();
        ctx.fill();
    }

    // ---------- Малювання частинок ----------
    function drawParticles() {
        for (var i = 0; i < particles.length; i++) {
            var p = particles[i];
            var a = Math.max(0, p.life / p.maxLife);
            ctx.globalAlpha = a * 0.85;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // ---------- Малювання мотоцикла з вершником ----------
    function drawWheel(cx, cy, angle) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        // шина
        ctx.strokeStyle = '#1b1b1b';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(0, 0, 19.5, 0, Math.PI * 2);
        ctx.stroke();
        // протектор
        ctx.strokeStyle = '#3c3c3c';
        ctx.lineWidth = 2.5;
        for (var i = 0; i < 10; i++) {
            var a = (i / 10) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 21, Math.sin(a) * 21);
            ctx.lineTo(Math.cos(a) * 24.5, Math.sin(a) * 24.5);
            ctx.stroke();
        }
        // обід
        ctx.strokeStyle = '#d0d5da';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.stroke();
        // спиці
        ctx.strokeStyle = '#e6eaed';
        ctx.lineWidth = 1.5;
        for (var s = 0; s < 6; s++) {
            var b = (s / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(b) * 13, Math.sin(b) * 13);
            ctx.stroke();
        }
        // маточина
        ctx.fillStyle = '#ff6a00';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawBike() {
        var bottom = GROUND - bike.h;
        var tilt = 0;
        if (!bike.onGround && state === 'running') {
            tilt = Math.max(-0.24, Math.min(0.26, -bike.vy / 2400));
        }

        // тінь на землі
        var lift = Math.min(bike.h, 160);
        ctx.save();
        ctx.globalAlpha = 0.22 * (1 - lift / 190);
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.ellipse(BIKE_X, GROUND + 4, 54 * (1 - lift / 340), 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(BIKE_X, bottom);
        ctx.rotate(tilt);
        if (invuln > 0) {
            ctx.globalAlpha = 0.45 + 0.35 * Math.abs(Math.sin(invuln * 16));
        }

        // колеса
        drawWheel(-38, -23, bike.wheelAngle);
        drawWheel(38, -23, bike.wheelAngle * 1.08);

        // маятник
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#2a2a2a';
        ctx.lineWidth = 5;
        line(-38, -23, -8, -27);

        // глушник
        ctx.strokeStyle = '#9aa1a8';
        ctx.lineWidth = 5;
        line(-10, -37, -48, -43);
        ctx.strokeStyle = '#5d646b';
        ctx.lineWidth = 7;
        line(-48, -43, -63, -45);

        // двигун
        ctx.fillStyle = '#3b3f45';
        roundRectPath(-18, -43, 30, 24, 5);
        ctx.fill();
        ctx.strokeStyle = '#1f2226';
        ctx.lineWidth = 2;
        line(-14, -39, 8, -39);
        line(-14, -34, 8, -34);
        line(-14, -29, 8, -29);

        // рама
        ctx.strokeStyle = '#ff6a00';
        ctx.lineWidth = 6;
        line(-34, -55, 22, -59);
        line(-8, -35, 22, -59);
        ctx.strokeStyle = '#2a2a2a';
        ctx.lineWidth = 4;
        line(-38, -23, -31, -54);

        // сидіння
        ctx.strokeStyle = '#1f1f1f';
        ctx.lineWidth = 9;
        line(-46, -61, -12, -61);

        // заднє крило
        ctx.strokeStyle = '#ff6a00';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-42, -65);
        ctx.quadraticCurveTo(-60, -67, -69, -53);
        ctx.stroke();

        // бак
        ctx.fillStyle = '#ff6a00';
        ctx.beginPath();
        ctx.moveTo(-14, -59);
        ctx.quadraticCurveTo(-6, -73, 10, -71);
        ctx.quadraticCurveTo(22, -69, 24, -59);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#bf4d00';
        ctx.lineWidth = 2;
        ctx.stroke();

        // біла наліпка на баку
        ctx.fillStyle = '#ffffff';
        roundRectPath(0, -66, 14, 6, 2);
        ctx.fill();

        // передня вилка
        ctx.strokeStyle = '#c8ced4';
        ctx.lineWidth = 5;
        line(24, -59, 38, -23);
        ctx.strokeStyle = '#868d94';
        ctx.lineWidth = 3;
        line(31, -41, 38, -23);

        // переднє крило
        ctx.strokeStyle = '#ff6a00';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(38, -23, 31, Math.PI * 1.1, Math.PI * 1.88);
        ctx.stroke();

        // кермо
        ctx.strokeStyle = '#2a2a2a';
        ctx.lineWidth = 4;
        line(24, -59, 27, -77);
        line(27, -77, 12, -80);
        ctx.fillStyle = '#111111';
        roundRectPath(8, -84, 8, 7, 2);
        ctx.fill();

        // вершник
        var suit = '#2f3a4a';
        ctx.strokeStyle = suit;
        ctx.lineWidth = 9;
        line(-22, -65, 0, -49);     // стегно
        line(0, -49, -8, -31);      // гомілка
        ctx.strokeStyle = '#232c38';
        ctx.lineWidth = 13;
        line(-24, -65, -4, -91);    // тулуб, нахилений вперед
        ctx.strokeStyle = suit;
        ctx.lineWidth = 7;
        line(-3, -90, 10, -77);     // плече
        line(10, -77, 15, -80);     // передпліччя
        // рукавиця
        ctx.fillStyle = '#1c1c1c';
        ctx.beginPath();
        ctx.arc(15, -80, 4.5, 0, Math.PI * 2);
        ctx.fill();
        // чобіт
        ctx.strokeStyle = '#1d1d1d';
        ctx.lineWidth = 8;
        line(-10, -31, 0, -29);

        // шолом
        ctx.fillStyle = '#f4f4f4';
        ctx.beginPath();
        ctx.arc(6, -99, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#222222';
        ctx.lineWidth = 2;
        ctx.stroke();
        // оранжева смуга на шоломі
        ctx.strokeStyle = '#ff6a00';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(6, -99, 12, Math.PI * 0.95, Math.PI * 1.45);
        ctx.stroke();
        // козирок
        ctx.fillStyle = '#ff6a00';
        ctx.beginPath();
        ctx.moveTo(2, -110);
        ctx.lineTo(21, -105);
        ctx.lineTo(4, -104);
        ctx.closePath();
        ctx.fill();
        // окуляри (візор)
        ctx.fillStyle = '#222222';
        ctx.beginPath();
        ctx.moveTo(8, -104);
        ctx.lineTo(19, -101);
        ctx.lineTo(18, -94);
        ctx.lineTo(9, -92);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    // ---------- Надписи поверх поля ----------
    function drawBadge(cx, y, w, h, text, fill, stroke) {
        roundRectPath(cx - w / 2, y - h / 2, w, h, h / 2);
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, cx, y + 1);
    }

    function drawOverlay() {
        if (state === 'running') {
            return;
        }
        var cx = W / 2;
        var pulse = 0.5 + 0.5 * Math.sin(timeNow * 4);
        ctx.save();
        ctx.fillStyle = 'rgba(12, 16, 22, 0.62)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (state === 'ready') {
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 42px "Segoe UI", Arial, sans-serif';
            ctx.fillText('KAYO K2 250: Ендуро-траса', cx, 112);

            ctx.fillStyle = '#ffb066';
            ctx.font = 'bold 21px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Стрибай через камені, колоди й пеньки та збирай пальне', cx, 164);

            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.font = '18px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Пробіл / ↑ / W або клік по полю — стрибок (утримуй — вище)', cx, 204);
            ctx.fillText('P або Esc — пауза  •  R — почати заново  •  M — звук', cx, 232);

            drawBadge(cx, 292, 260, 50, 'Натисніть «Старт»', 'rgba(255, 106, 0, ' + (0.65 + 0.35 * pulse) + ')', 'rgba(255, 255, 255, 0.5)');

            ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
            ctx.font = '16px "Segoe UI", Arial, sans-serif';
            ctx.fillText('У тебе 3 спроби. Кожна каністра пального — +25 очок.', cx, 348);

        } else if (state === 'paused') {
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 46px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Пауза', cx, 168);

            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.font = '20px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Очки: ' + currentScore() + '  •  Дистанція: ' + currentMeters() + ' м', cx, 222);

            drawBadge(cx, 284, 280, 50, 'Натисніть «Продовжити»', 'rgba(255, 106, 0, ' + (0.65 + 0.35 * pulse) + ')', 'rgba(255, 255, 255, 0.5)');

        } else if (state === 'over') {
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Заїзд завершено', cx, 100);

            if (newRecord) {
                ctx.fillStyle = '#ffb066';
                ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
                ctx.fillText('Новий рекорд!', cx, 146);
            } else {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
                ctx.font = '20px "Segoe UI", Arial, sans-serif';
                ctx.fillText('Рекорд: ' + best, cx, 146);
            }

            ctx.fillStyle = '#ffb066';
            ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Очки: ' + currentScore(), cx, 200);

            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.font = '20px "Segoe UI", Arial, sans-serif';
            ctx.fillText('Дистанція: ' + currentMeters() + ' м  •  Рекорд: ' + best, cx, 244);

            drawBadge(cx, 304, 320, 50, 'Пробіл або «Заново» — ще раз', 'rgba(255, 106, 0, ' + (0.65 + 0.35 * pulse) + ')', 'rgba(255, 255, 255, 0.5)');
        }

        ctx.restore();
    }

    // ---------- Головне малювання кадру ----------
    function draw() {
        ctx.clearRect(0, 0, W, H);

        // Фон не тремтить, а світ гри — тремтить під час зіткнення
        drawBackground();

        ctx.save();
        if (shake > 0) {
            ctx.translate((Math.random() * 2 - 1) * shake, (Math.random() * 2 - 1) * shake * 0.6);
        }

        drawGround();

        for (var i = 0; i < fuels.length; i++) {
            drawFuel(fuels[i]);
        }
        for (var j = 0; j < obstacles.length; j++) {
            drawObstacle(obstacles[j]);
        }

        drawBike();
        drawParticles();
        ctx.restore();

        // Червоне спалахування після зіткнення
        if (flash > 0) {
            ctx.fillStyle = 'rgba(220, 40, 20, ' + (flash * 0.3) + ')';
            ctx.fillRect(0, 0, W, H);
        }

        drawOverlay();
    }

    // ---------- Головний цикл ----------
    function frame(now) {
        if (!lastTime) {
            lastTime = now;
        }
        var dt = (now - lastTime) / 1000;
        lastTime = now;
        if (dt > 0.05) {
            dt = 0.05; // захист від «стрибка» фізики після перемикання вкладки
        }
        if (state === 'running') {
            update(dt);
        } else {
            timeNow += dt;
        }
        draw();
        window.requestAnimationFrame(frame);
    }

    // ---------- Обробники подій ----------
    function isJumpKey(e) {
        var code = e.code || '';
        var key = e.key || '';
        return code === 'Space' || code === 'ArrowUp' || code === 'KeyW' ||
            key === ' ' || key === 'Spacebar' || key === 'ArrowUp' ||
            key === 'w' || key === 'W' || key === 'ц' || key === 'Ц' || key === 'Ukrainian';
    }

    // Після кліку мишею знімаємо фокус із кнопки, щоб Пробіл керував грою,
    // а не натискав повторно сфокусовану кнопку. Клавіатурний фокус зберігається.
    function blurOnMouseClick(btn, e) {
        if (btn && e && e.detail > 0 && typeof btn.blur === 'function') {
            btn.blur();
        }
    }

    if (btnPrimary) {
        btnPrimary.addEventListener('click', function (e) {
            blurOnMouseClick(btnPrimary, e);
            primaryAction();
        });
    }

    if (btnJump) {
        btnJump.addEventListener('pointerdown', function (e) {
            if (e.button !== undefined && e.button !== 0) {
                return;
            }
            e.preventDefault();
            jump();
        });
        btnJump.addEventListener('pointerup', function (e) {
            e.preventDefault();
            releaseJump();
        });
        btnJump.addEventListener('pointercancel', releaseJump);
        btnJump.addEventListener('pointerleave', releaseJump);
        btnJump.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        btnJump.addEventListener('click', function (e) {
            blurOnMouseClick(btnJump, e);
        });
    }

    if (btnSound) {
        btnSound.addEventListener('click', function (e) {
            blurOnMouseClick(btnSound, e);
            toggleSound();
        });
    }

    canvas.addEventListener('pointerdown', function (e) {
        if (e.button !== undefined && e.button !== 0) {
            return;
        }
        e.preventDefault();
        canvas.focus();
        jump();
    });
    window.addEventListener('pointerup', function () {
        releaseJump();
    });

    window.addEventListener('keydown', function (e) {
        if (e.ctrlKey || e.altKey || e.metaKey) {
            return;
        }
        var tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
            return;
        }
        if (isJumpKey(e)) {
            e.preventDefault();
            if (!e.repeat) {
                if (state === 'ready' || state === 'over') {
                    startGame();
                } else if (state === 'paused') {
                    resumeGame();
                } else {
                    jump();
                }
            }
        } else if (e.code === 'KeyP' || e.code === 'Escape') {
            e.preventDefault();
            if (!e.repeat) {
                togglePause();
            }
        } else if (e.code === 'KeyR') {
            if (!e.repeat) {
                e.preventDefault();
                startGame();
            }
        } else if (e.code === 'KeyM') {
            if (!e.repeat) {
                toggleSound();
            }
        }
    });

    window.addEventListener('keyup', function (e) {
        if (isJumpKey(e)) {
            releaseJump();
        }
    });

    document.addEventListener('visibilitychange', function () {
        if (document.hidden && state === 'running') {
            pauseGame();
        }
    });

    window.addEventListener('blur', releaseJump);

    // ---------- Ініціалізація ----------
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    updateSoundButton();
    updateButtons();
    resetGame();
    state = 'ready';
    updateButtons();
    window.requestAnimationFrame(frame);
})();
