(function () {
  const container = document.getElementById('game-container');
  if (!container) return;

  container.style.position = 'relative';
  container.style.userSelect = 'none';
  container.style.fontFamily = 'sans-serif';

  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.borderRadius = '12px';
  canvas.style.background = '#fef9c3';
  container.appendChild(canvas);

  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position:absolute;top:0;left:0;width:100%;height:100%;
    display:flex;flex-direction:column;align-items:center;justify-content:center;
    background:rgba(255,255,255,0.82);border-radius:12px;
  `;
  container.appendChild(overlay);

  const titleEl = document.createElement('div');
  titleEl.style.cssText = 'font-size:2rem;font-weight:800;color:#f59e0b;margin-bottom:8px;text-align:center;';

  const subEl = document.createElement('div');
  subEl.style.cssText = 'font-size:1rem;color:#555;margin-bottom:24px;text-align:center;max-width:320px;';

  const btn = document.createElement('button');
  btn.style.cssText = `
    padding:12px 36px;font-size:1.1rem;font-weight:700;
    background:#f59e0b;color:#fff;border:none;border-radius:999px;
    cursor:pointer;box-shadow:0 4px 14px rgba(245,158,11,.4);
    transition:transform .1s;
  `;
  btn.addEventListener('mouseenter', () => (btn.style.transform = 'scale(1.06)'));
  btn.addEventListener('mouseleave', () => (btn.style.transform = 'scale(1)'));

  overlay.appendChild(titleEl);
  overlay.appendChild(subEl);
  overlay.appendChild(btn);

  const FRIEND_EMOJIS = ['🧒', '👦', '👧', '🧑'];
  const BAD_EMOJIS = ['📚', '🥦'];
  const CATCH_TEXTS = ['BFF!', 'Yay!', 'Forever friends!', 'High five!', 'Squad!', 'Besties!', 'Love ya!'];
  const BAD_TEXTS = ['Ew!', 'Yuck!', 'Not today!', 'Gross!', 'Bleh!'];

  const BASE_W = 600;
  const BASE_H = 400;
  const PLAYER_SIZE = 44;
  const ITEM_SIZE = 40;
  const MAX_MISSES = 5;

  let W, H, scale;
  let ctx;
  let state = 'idle';
  let raf;
  let lastTime = 0;

  let player, items, floaters, score, misses, elapsed, shakeTimer, shakeAmt;
  let keys = {};
  let mouseX = null;
  let touchX = null;

  function resize() {
    const cw = Math.min(container.clientWidth || BASE_W, BASE_W);
    scale = cw / BASE_W;
    W = BASE_W;
    H = BASE_H;
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    canvas.style.width = canvas.width + 'px';
    canvas.style.height = canvas.height + 'px';
    ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
  }

  function initGame() {
    player = { x: W / 2, y: H - 36, speed: 320, w: PLAYER_SIZE };
    items = [];
    floaters = [];
    score = 0;
    misses = 0;
    elapsed = 0;
    shakeTimer = 0;
    shakeAmt = 0;
    keys = {};
    mouseX = null;
    touchX = null;
  }

  function spawnItem() {
    const isBad = Math.random() < 0.22;
    const emoji = isBad
      ? BAD_EMOJIS[Math.floor(Math.random() * BAD_EMOJIS.length)]
      : FRIEND_EMOJIS[Math.floor(Math.random() * FRIEND_EMOJIS.length)];
    const baseSpeed = 90 + elapsed * 7;
    const speed = baseSpeed + Math.random() * 40;
    items.push({
      x: 30 + Math.random() * (W - 60),
      y: -ITEM_SIZE,
      emoji,
      bad: isBad,
      speed,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 1.5 + Math.random() * 2,
    });
  }

  function update(dt) {
    elapsed += dt;

    if (shakeTimer > 0) {
      shakeTimer -= dt;
      shakeAmt = shakeTimer > 0 ? 5 * (shakeTimer / 0.35) : 0;
    }

    const targetX = touchX !== null ? touchX : mouseX !== null ? mouseX : null;
    if (targetX !== null) {
      const diff = targetX - player.x;
      const move = Math.sign(diff) * Math.min(Math.abs(diff), player.speed * dt);
      player.x += move;
    } else {
      if (keys['ArrowLeft'] || keys['a'] || keys['A']) player.x -= player.speed * dt;
      if (keys['ArrowRight'] || keys['d'] || keys['D']) player.x += player.speed * dt;
    }
    player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, player.x));

    const spawnInterval = Math.max(0.55, 1.4 - elapsed * 0.025);
    if (!spawnItem._last) spawnItem._last = 0;
    spawnItem._last += dt;
    if (spawnItem._last >= spawnInterval) {
      spawnItem._last = 0;
      spawnItem();
    }

    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.y += it.speed * dt;
      it.wobble += it.wobbleSpeed * dt;

      const dx = it.x - player.x;
      const dy = it.y - player.y;
      if (Math.abs(dx) < (player.w / 2 + ITEM_SIZE / 2) * 0.8 && Math.abs(dy) < 28) {
        items.splice(i, 1);
        if (it.bad) {
          score = Math.max(0, score - 1);
          const txt = BAD_TEXTS[Math.floor(Math.random() * BAD_TEXTS.length)];
          floaters.push({ x: it.x, y: it.y, text: txt, life: 1.1, bad: true });
          shakeTimer = 0.35;
          shakeAmt = 5;
        } else {
          score++;
          const txt = CATCH_TEXTS[Math.floor(Math.random() * CATCH_TEXTS.length)];
          floaters.push({ x: it.x, y: it.y, text: txt, life: 1.1, bad: false });
        }
        continue;
      }

      if (it.y > H + ITEM_SIZE) {
        items.splice(i, 1);
        if (!it.bad) {
          misses++;
          floaters.push({ x: it.x, y: H - 20, text: 'Gone! 😢', life: 0.9, bad: true });
          if (misses >= MAX_MISSES) {
            state = 'gameover';
            showOverlay('gameover');
            return;
          }
        }
      }
    }

    for (let i = floaters.length - 1; i >= 0; i--) {
      floaters[i].y -= 60 * dt;
      floaters[i].life -= dt;
      if (floaters[i].life <= 0) floaters.splice(i, 1);
    }
  }

  function drawBackground() {
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(0, 0, W, H);
    const colors = ['#fde68a', '#fcd34d', '#fde68a'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(80 + i * 220, H - 10, 180, 0, Math.PI, true);
      ctx.fill();
    }
  }

  function drawHUD() {
    ctx.save();
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Score: ' + score, 12, 28);
    ctx.textAlign = 'right';
    ctx.fillText('Missed: ' + misses + '/' + MAX_MISSES, W - 12, 28);
    ctx.restore();
  }

  function drawPlayer() {
    ctx.save();
    ctx.font = PLAYER_SIZE + 'px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('😊', player.x, player.y);
    ctx.restore();
  }

  function drawItems() {
    ctx.save();
    ctx.font = ITEM_SIZE + 'px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const it of items) {
      ctx.save();
      ctx.translate(it.x + Math.sin(it.wobble) * 5, it.y);
      ctx.fillText(it.emoji, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFloaters() {
    ctx.save();
    for (const f of floaters) {
      const alpha = Math.min(1, f.life * 2.2);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = f.bad ? '#ef4444' : '#16a34a';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  function drawMissHearts() {
    ctx.save();
    ctx.font = '18px serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < MAX_MISSES; i++) {
      ctx.globalAlpha = i < misses ? 0.25 : 1;
      ctx.fillText('💛', W / 2 - ((MAX_MISSES - 1) / 2) * 22 + i * 22, 24);
    }
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (shakeTimer > 0 && shakeAmt > 0) {
      ctx.translate(
        (Math.random() - 0.5) * shakeAmt * 2,
        (Math.random() - 0.5) * shakeAmt * 2
      );
    }
    drawBackground();
    drawItems();
    drawPlayer();
    drawFloaters();
    drawHUD();
    drawMissHearts();
    ctx.restore();
  }

  function loop(ts) {
    if (state !== 'playing') return;
    const dt = Math.min((ts - lastTime) / 1000, 0.05);
    lastTime = ts;
    update(dt);
    if (state === 'playing') {
      render();
      raf = requestAnimationFrame(loop);
    }
  }

  function showOverlay(type) {
    overlay.style.display = 'flex';
    if (type === 'idle') {
      titleEl.textContent = '😊 Catch the Friend!';
      subEl.textContent = 'Catch falling friends 🧒👦👧🧑 — avoid homework 📚 and broccoli 🥦. Miss 5 friends and it\'s game over!';
      btn.textContent = 'Start Game';
    } else {
      titleEl.textContent = '😢 Game Over!';
      subEl.textContent = 'Friends caught: ' + score + '  |  Your squad misses you!';
      btn.textContent = 'Play Again';
    }
  }

  function startGame() {
    overlay.style.display = 'none';
    cancelAnimationFrame(raf);
    initGame();
    spawnItem._last = 0;
    state = 'playing';
    lastTime = performance.now();
    raf = requestAnimationFrame(loop);
  }

  btn.addEventListener('click', startGame);

  function onKeyDown(e) {
    keys[e.key] = true;
    if (['ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  }
  function onKeyUp(e) { keys[e.key] = false; }

  function onMouseMove(e) {
    if (state !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    mouseX = (e.clientX - rect.left) / scale;
  }
  function onMouseLeave() { mouseX = null; }

  function onTouchStart(e) {
    if (state !== 'playing') return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    touchX = (e.touches[0].clientX - rect.left) / scale;
  }
  function onTouchMove(e) {
    if (state !== 'playing') return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    touchX = (e.touches[0].clientX - rect.left) / scale;
  }
  function onTouchEnd() { touchX = null; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseleave', onMouseLeave);
  canvas.addEventListener('touchstart', onTouchStart, { passive: false });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  canvas.addEventListener('touchend', onTouchEnd);

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      if (state === 'idle' || state === 'gameover') {
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(0, 0, W, H);
      }
    }, 120);
  });

  resize();
  showOverlay('idle');

  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(0, 0, W, H);
  ctx.font = 'bold 28px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('😊👦👧🧒🧑', W / 2, H / 2);
})();
