// ============================================================
// 打飞机 - 竖版射击游戏
// 纯 Canvas + 原生 JS，无第三方依赖
// ============================================================

// ---------- 游戏常量 ----------
const PLAYER_WIDTH = 46;
const PLAYER_HEIGHT = 56;
const PLAYER_FOLLOW_SPEED = 10;       // 跟随鼠标的基础速度系数
const PLAYER_BULLET_SPEED = 520;      // px/s
const PLAYER_SHOOT_INTERVAL = 0.16;   // 秒
const ENEMY_WIDTH = 42;
const ENEMY_HEIGHT = 52;
const ENEMY_SPEED_MIN = 110;          // px/s
const ENEMY_SPEED_MAX = 220;          // px/s
const ENEMY_BULLET_SPEED = 320;       // px/s
const ENEMY_SHOOT_MIN = 1.0;          // 秒
const ENEMY_SHOOT_MAX = 2.8;          // 秒
const INITIAL_SPAWN_INTERVAL = 1.6;   // 秒
const MIN_SPAWN_INTERVAL = 0.22;      // 秒

// ---------- DOM 元素 ----------
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// ---------- 游戏状态 ----------
let player = null;
let playerBullets = [];
let enemies = [];
let enemyBullets = [];
let gameRunning = false;
let gameOver = false;
let startTime = 0;
let elapsedTime = 0;
let score = 0;
let enemiesKilled = 0;
let mouseX = 0;
let mouseY = 0;
let shootCooldown = 0;
let spawnCooldown = 0;
let lastTimestamp = 0;

// ---------- Canvas 自适应 ----------
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

// ---------- 碰撞检测（AABB，以中心点定位） ----------
function rectCollide(a, b) {
    return (
        a.x - a.w / 2 < b.x + b.w / 2 &&
        a.x + a.w / 2 > b.x - b.w / 2 &&
        a.y - a.h / 2 < b.y + b.h / 2 &&
        a.y + a.h / 2 > b.y - b.h / 2
    );
}

// ==================== 游戏对象 ====================

// ---------- 玩家飞机 ----------
function createPlayer() {
    return {
        x: canvas.width / 2,
        y: canvas.height - 120,
        w: PLAYER_WIDTH,
        h: PLAYER_HEIGHT,
    };
}

function updatePlayer(dt) {
    if (!gameRunning) return;

    const dx = mouseX - player.x;
    const dy = mouseY - player.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > 0.5) {
        // 距离越远移动越快，实现平滑跟随
        const speed = Math.min(PLAYER_FOLLOW_SPEED * dist * 1.8, 900);
        const maxMove = speed * dt;
        const ratio = Math.min(maxMove / dist, 1);
        player.x += dx * ratio;
        player.y += dy * ratio;
    }

    // 边界限制，飞机不超出画布
    player.x = Math.max(player.w / 2, Math.min(canvas.width - player.w / 2, player.x));
    player.y = Math.max(player.h / 2, Math.min(canvas.height - player.h / 2, player.y));

    // 自动射击
    shootCooldown -= dt;
    if (shootCooldown <= 0) {
        shootCooldown = PLAYER_SHOOT_INTERVAL;
        // 中间主弹
        playerBullets.push({
            x: player.x,
            y: player.y - player.h / 2,
            w: 5,
            h: 14,
        });
        // 左右副弹
        playerBullets.push({
            x: player.x - 11,
            y: player.y - player.h / 2 + 6,
            w: 4,
            h: 10,
        });
        playerBullets.push({
            x: player.x + 11,
            y: player.y - player.h / 2 + 6,
            w: 4,
            h: 10,
        });
    }
}

function drawPlayer(ctx) {
    const { x, y, w, h } = player;
    if (!player) return;

    ctx.save();
    ctx.translate(x, y);

    // === 引擎火焰（动态抖动） ===
    const flameLen = 14 + Math.random() * 8;
    const flameGrad = ctx.createLinearGradient(0, h / 2 - 2, 0, h / 2 + flameLen);
    flameGrad.addColorStop(0, '#ffaa00');
    flameGrad.addColorStop(0.3, '#ff6600');
    flameGrad.addColorStop(0.7, '#ff2200');
    flameGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-7, h / 2 - 2);
    ctx.lineTo(0, h / 2 + flameLen);
    ctx.lineTo(7, h / 2 - 2);
    ctx.fill();

    // 小火焰
    const flame2 = 8 + Math.random() * 5;
    ctx.beginPath();
    ctx.moveTo(-12, h / 2 - 6);
    ctx.lineTo(-14, h / 2 + flame2);
    ctx.lineTo(-4, h / 2 - 6);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12, h / 2 - 6);
    ctx.lineTo(14, h / 2 + flame2);
    ctx.lineTo(4, h / 2 - 6);
    ctx.fill();

    // === 机身主体 ===
    const bodyGrad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    bodyGrad.addColorStop(0, '#5599ff');
    bodyGrad.addColorStop(0.5, '#3377dd');
    bodyGrad.addColorStop(1, '#2255aa');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -h / 2);             // 机头尖端
    ctx.lineTo(w / 2, h / 2 - 8);      // 右下翼尖
    ctx.lineTo(w / 4, h / 3);          // 右翼根
    ctx.lineTo(w / 6, h / 2 - 2);      // 右尾
    ctx.lineTo(-w / 6, h / 2 - 2);     // 左尾
    ctx.lineTo(-w / 4, h / 3);         // 左翼根
    ctx.lineTo(-w / 2, h / 2 - 8);     // 左下翼尖
    ctx.closePath();
    ctx.fill();

    // 机身描边
    ctx.strokeStyle = '#88bbff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // === 驾驶舱 ===
    const cockpitGrad = ctx.createLinearGradient(0, -14, 0, 10);
    cockpitGrad.addColorStop(0, '#ccffff');
    cockpitGrad.addColorStop(1, '#4499dd');
    ctx.fillStyle = cockpitGrad;
    ctx.beginPath();
    ctx.ellipse(0, -6, 7, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 驾驶舱高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-1, -10, 3, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // === 翼面装饰 ===
    ctx.strokeStyle = '#aaccff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(-w / 2 + 4, h / 2 - 14);
    ctx.moveTo(13, 0);
    ctx.lineTo(w / 2 - 4, h / 2 - 14);
    ctx.stroke();

    ctx.restore();
}

// ---------- 敌方飞机 ----------
function createEnemy() {
    const speed = ENEMY_SPEED_MIN + Math.random() * (ENEMY_SPEED_MAX - ENEMY_SPEED_MIN);
    // 随着时间增长，敌人速度略微增加
    const speedBoost = 1 + elapsedTime * 0.015;
    return {
        x: ENEMY_WIDTH + Math.random() * (canvas.width - ENEMY_WIDTH * 2),
        y: -ENEMY_HEIGHT - Math.random() * 60,
        w: ENEMY_WIDTH,
        h: ENEMY_HEIGHT,
        speed: speed * speedBoost,
        shootTimer: ENEMY_SHOOT_MIN + Math.random() * (ENEMY_SHOOT_MAX - ENEMY_SHOOT_MIN),
    };
}

function updateEnemy(enemy, dt) {
    enemy.y += enemy.speed * dt;
    enemy.shootTimer -= dt;

    // 随机射击
    if (enemy.shootTimer <= 0 && gameRunning && enemy.y > 0 && enemy.y < canvas.height) {
        enemy.shootTimer = ENEMY_SHOOT_MIN + Math.random() * (ENEMY_SHOOT_MAX - ENEMY_SHOOT_MIN);
        enemyBullets.push({
            x: enemy.x,
            y: enemy.y + enemy.h / 2,
            w: 5,
            h: 12,
        });
    }
}

function drawEnemy(ctx, enemy) {
    const { x, y, w, h } = enemy;

    ctx.save();
    ctx.translate(x, y);

    // === 机身主体（红色调，倒三角朝下） ===
    const bodyGrad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    bodyGrad.addColorStop(0, '#aa2244');
    bodyGrad.addColorStop(0.5, '#dd3344');
    bodyGrad.addColorStop(1, '#ff4455');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);              // 机头（朝下）
    ctx.lineTo(w / 2, -h / 2 + 8);     // 右上翼尖
    ctx.lineTo(w / 4, -h / 3);         // 右翼根
    ctx.lineTo(w / 6, -h / 2 + 2);     // 右尾
    ctx.lineTo(-w / 6, -h / 2 + 2);    // 左尾
    ctx.lineTo(-w / 4, -h / 3);        // 左翼根
    ctx.lineTo(-w / 2, -h / 2 + 8);    // 左上翼尖
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ff7788';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // === 驾驶舱 ===
    ctx.fillStyle = '#ffcccc';
    ctx.beginPath();
    ctx.ellipse(0, 6, 6, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 3, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // === 引擎火焰（微弱） ===
    const flameLen = 6 + Math.random() * 3;
    ctx.fillStyle = '#ff8844';
    ctx.globalAlpha = 0.5 + Math.random() * 0.3;
    ctx.beginPath();
    ctx.moveTo(-4, -h / 2);
    ctx.lineTo(0, -h / 2 - flameLen);
    ctx.lineTo(4, -h / 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.restore();
}

// ---------- 爆炸粒子效果 ----------
let explosions = [];

function spawnExplosion(x, y, count, color1, color2) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 50 + Math.random() * 200;
        explosions.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.3 + Math.random() * 0.5,
            maxLife: 0.3 + Math.random() * 0.5,
            size: 1.5 + Math.random() * 3,
            color: Math.random() > 0.5 ? color1 : color2,
        });
    }
}

function updateExplosions(dt) {
    for (let i = explosions.length - 1; i >= 0; i--) {
        const e = explosions[i];
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.life -= dt;
        if (e.life <= 0) {
            explosions.splice(i, 1);
        }
    }
}

function drawExplosions(ctx) {
    for (const e of explosions) {
        const alpha = e.life / e.maxLife;
        ctx.fillStyle = e.color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(e.x - e.size / 2, e.y - e.size / 2, e.size, e.size);
    }
    ctx.globalAlpha = 1;
}

// ---------- 子弹更新 ----------
function updatePlayerBullets(dt) {
    for (let i = playerBullets.length - 1; i >= 0; i--) {
        const b = playerBullets[i];
        b.y -= PLAYER_BULLET_SPEED * dt;
        if (b.y < -60) {
            playerBullets.splice(i, 1);
        }
    }
}

function updateEnemyBullets(dt) {
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        b.y += ENEMY_BULLET_SPEED * dt;
        if (b.y > canvas.height + 60) {
            enemyBullets.splice(i, 1);
        }
    }
}

function drawBullet(ctx, bullet, color) {
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillRect(
        bullet.x - bullet.w / 2,
        bullet.y - bullet.h / 2,
        bullet.w,
        bullet.h
    );
    // 内核高亮
    ctx.fillStyle = '#ffffff';
    ctx.shadowBlur = 4;
    ctx.fillRect(
        bullet.x - bullet.w / 4,
        bullet.y - bullet.h / 2,
        bullet.w / 2,
        bullet.h
    );
    ctx.shadowBlur = 0;
}

// ==================== 碰撞检测 ====================
function checkCollisions() {
    // 玩家子弹 vs 敌方飞机
    for (let i = playerBullets.length - 1; i >= 0; i--) {
        const bullet = playerBullets[i];
        let hit = false;
        for (let j = enemies.length - 1; j >= 0; j--) {
            const enemy = enemies[j];
            if (rectCollide(
                { x: bullet.x, y: bullet.y, w: bullet.w, h: bullet.h },
                { x: enemy.x, y: enemy.y, w: enemy.w, h: enemy.h }
            )) {
                spawnExplosion(enemy.x, enemy.y, 12, '#ff6644', '#ffaa00');
                playerBullets.splice(i, 1);
                enemies.splice(j, 1);
                enemiesKilled++;
                hit = true;
                break;
            }
        }
        if (hit) continue;
    }

    if (!gameRunning) return;

    // 玩家 vs 敌方飞机（碰撞即死）
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        if (rectCollide(
            { x: player.x, y: player.y, w: player.w * 0.7, h: player.h * 0.7 },
            { x: enemy.x, y: enemy.y, w: enemy.w, h: enemy.h }
        )) {
            spawnExplosion(player.x, player.y, 25, '#ff4400', '#ffcc00');
            endGame();
            return;
        }
    }

    // 玩家 vs 敌方子弹
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const bullet = enemyBullets[i];
        if (rectCollide(
            { x: player.x, y: player.y, w: player.w * 0.7, h: player.h * 0.7 },
            { x: bullet.x, y: bullet.y, w: bullet.w, h: bullet.h }
        )) {
            spawnExplosion(player.x, player.y, 25, '#ff4400', '#ffcc00');
            endGame();
            return;
        }
    }
}

// ==================== 敌人生成 ====================
function getSpawnInterval() {
    // 间隔随游戏时间递减: interval = initial / (1 + time/scale)
    return Math.max(MIN_SPAWN_INTERVAL, INITIAL_SPAWN_INTERVAL / (1 + elapsedTime / 12));
}

function spawnEnemies(dt) {
    spawnCooldown -= dt;
    if (spawnCooldown <= 0 && gameRunning) {
        spawnCooldown = getSpawnInterval();
        enemies.push(createEnemy());

        // 时间越长，有概率一次出多个
        if (elapsedTime > 20 && Math.random() < 0.25) {
            enemies.push(createEnemy());
        }
        if (elapsedTime > 40 && Math.random() < 0.35) {
            enemies.push(createEnemy());
        }
        if (elapsedTime > 70 && Math.random() < 0.4) {
            enemies.push(createEnemy());
        }
    }
}

// ==================== 游戏流程 ====================
function initGame() {
    player = createPlayer();
    playerBullets = [];
    enemies = [];
    enemyBullets = [];
    explosions = [];
    shootCooldown = 0;
    spawnCooldown = 0.5; // 开局 0.5 秒后才出敌人
    gameRunning = true;
    gameOver = false;
    startTime = performance.now();
    elapsedTime = 0;
    score = 0;
    enemiesKilled = 0;
}

function endGame() {
    gameRunning = false;
    gameOver = true;
    score = Math.floor(elapsedTime) + enemiesKilled;
}

function resetGame() {
    initGame();
    lastTimestamp = performance.now();
}

// ==================== 渲染 ====================
function drawBackground() {
    // 深空背景
    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bgGrad.addColorStop(0, '#05051a');
    bgGrad.addColorStop(0.5, '#0a0a2e');
    bgGrad.addColorStop(1, '#0d0d1a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 星星 - 缓慢向下漂移
    for (let i = 0; i < 70; i++) {
        const sx = (i * 137.5 + 43) % canvas.width;
        const sy = ((i * 97.3 + 17 + elapsedTime * 30) % (canvas.height + 20)) - 10;
        const size = 0.6 + (i % 4) * 0.5;
        const alpha = 0.25 + (i % 6) * 0.12;
        ctx.fillStyle = `rgba(200, 220, 255, ${alpha})`;
        ctx.fillRect(sx, sy, size, size);
    }

    // 偶尔有稍大的星点
    for (let i = 0; i < 12; i++) {
        const sx = (i * 256.7 + 91) % canvas.width;
        const sy = ((i * 185.3 + 31 + elapsedTime * 15) % (canvas.height + 30)) - 15;
        ctx.fillStyle = `rgba(180, 210, 255, 0.5)`;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.2, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawHUD() {
    // 计时器 + 分数（分数 = 时间 + 击杀数）
    const currentScore = Math.floor(elapsedTime) + enemiesKilled;
    const hudText = `时间: ${elapsedTime.toFixed(1)}s    分数: ${currentScore}`;

    ctx.font = 'bold 22px "Courier New", "Microsoft YaHei", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // 光晕层
    ctx.fillStyle = 'rgba(68, 136, 255, 0.4)';
    ctx.fillText(hudText, canvas.width / 2, 13);

    // 主体文字
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#4488ff';
    ctx.shadowBlur = 12;
    ctx.fillText(hudText, canvas.width / 2, 13);
    ctx.shadowBlur = 0;

    // 小字操作提示
    ctx.font = '12px "Courier New", "Microsoft YaHei", monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillText('移动鼠标控制飞机', canvas.width / 2, 45);
}

function drawGameOver() {
    // 半透明遮罩
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 游戏结束标题
    ctx.font = 'bold 52px "Courier New", "Microsoft YaHei", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff4444';
    ctx.shadowColor = '#ff0000';
    ctx.shadowBlur = 25;
    ctx.fillText('游戏结束', canvas.width / 2, canvas.height / 2 - 50);
    ctx.shadowBlur = 0;

    // 最终分数
    ctx.font = 'bold 26px "Courier New", "Microsoft YaHei", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#4488ff';
    ctx.shadowBlur = 10;
    ctx.fillText(`最终分数: ${score}`, canvas.width / 2, canvas.height / 2 + 10);
    ctx.shadowBlur = 0;

    // 重新开始按钮
    const btnW = 220;
    const btnH = 52;
    const btnX = canvas.width / 2 - btnW / 2;
    const btnY = canvas.height / 2 + 50;

    // 按钮背景
    const btnGrad = ctx.createLinearGradient(0, btnY, 0, btnY + btnH);
    btnGrad.addColorStop(0, '#3366cc');
    btnGrad.addColorStop(1, '#224499');
    ctx.fillStyle = btnGrad;
    ctx.strokeStyle = '#5588dd';
    ctx.lineWidth = 2;
    roundRect(ctx, btnX, btnY, btnW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    // 按钮文字
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px "Courier New", "Microsoft YaHei", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('点击重新开始', canvas.width / 2, btnY + btnH / 2);
    ctx.textBaseline = 'top';
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
}

// ==================== 游戏主循环 ====================
function gameLoop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    let dt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;

    // 防止切标签页回来时的大帧跳
    if (dt > 0.1) dt = 0.1;

    if (gameRunning) {
        elapsedTime += dt;

        updatePlayer(dt);
        updatePlayerBullets(dt);
        updateEnemyBullets(dt);
        spawnEnemies(dt);

        for (const enemy of enemies) {
            updateEnemy(enemy, dt);
        }

        // 移除超出屏幕的敌机
        for (let i = enemies.length - 1; i >= 0; i--) {
            if (enemies[i].y > canvas.height + 100) {
                enemies.splice(i, 1);
            }
        }

        updateExplosions(dt);
        checkCollisions();
    } else {
        // 游戏结束也更新爆炸效果
        updateExplosions(dt);
    }

    // === 渲染 ===
    drawBackground();
    drawExplosions(ctx);

    // 子弹
    for (const b of playerBullets) drawBullet(ctx, b, '#ffff66');
    for (const b of enemyBullets)  drawBullet(ctx, b, '#ff4444');

    // 飞机
    for (const enemy of enemies) drawEnemy(ctx, enemy);
    if (player && gameRunning) drawPlayer(ctx);

    drawHUD();

    if (gameOver) {
        // 即使死了也显示残留的爆炸
        if (player) {
            // 显示一个残骸标记
            ctx.fillStyle = 'rgba(255, 100, 50, 0.3)';
            ctx.beginPath();
            ctx.arc(player.x, player.y, 20, 0, Math.PI * 2);
            ctx.fill();
        }
        drawGameOver();
    }

    requestAnimationFrame(gameLoop);
}

// ==================== 事件处理 ====================
canvas.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

canvas.addEventListener('click', function (e) {
    if (gameOver) {
        const btnW = 220;
        const btnH = 52;
        const btnX = canvas.width / 2 - btnW / 2;
        const btnY = canvas.height / 2 + 50;

        if (
            e.clientX >= btnX &&
            e.clientX <= btnX + btnW &&
            e.clientY >= btnY &&
            e.clientY <= btnY + btnH
        ) {
            resetGame();
        }
    }
});

window.addEventListener('resize', function () {
    resizeCanvas();
    if (player) {
        player.x = Math.min(player.x, canvas.width - player.w / 2);
        player.y = Math.min(player.y, canvas.height - player.h / 2);
    }
});

// ==================== 启动 ====================
resizeCanvas();
initGame();
lastTimestamp = performance.now();
requestAnimationFrame(gameLoop);
