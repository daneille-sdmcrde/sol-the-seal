(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const menuSealCanvas = document.getElementById("menuSealCanvas");
  const menuSealCtx = menuSealCanvas.getContext("2d");
  const jeanneSealCanvas = document.getElementById("jeanneSealCanvas");
  const jeanneSealCtx = jeanneSealCanvas.getContext("2d");
  const gameOverSealCanvas = document.getElementById("gameOverSealCanvas");
  const gameOverSealCtx = gameOverSealCanvas.getContext("2d");
  const $ = (id) => document.getElementById(id);
  const screens = ["menuScreen", "howScreen", "settingsScreen", "hud", "pauseScreen", "gameOverScreen"];
  const W = canvas.width, H = canvas.height;
  const ranks = ["BEGINNER", "GETTING COLDER", "ICE TROUBLE", "ARCTIC SURVIVOR", "SEAL LEGEND"];
  const rankAt = (score) => Math.min(4, Math.floor(score / 100));

  let state = "menu", score = 0, health = 3;
  let best = Number(localStorage.getItem("solBest") || 0);
  let objects = [], particles = [], floaters = [], snow = [];
  let lastTime = 0, spawnTimer = 0, elapsed = 0;
  let soundOn = localStorage.getItem("solSound") !== "off";
  let theme = localStorage.getItem("solTheme") || "light";
  let combo = 0, invulnerable = 0, toastTimer = 0, audioCtx = null;
  let selectedCharacter = localStorage.getItem("solCharacter") || "sol";

  const player = {
    x: W / 2,
    y: H - 86,
    targetX: W / 2,
    w: 78,
    h: 48,
    bob: 0,
    hit: 0,
    happy: 0
  };

  for (let i = 0; i < 85; i++) {
    snow.push({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 1 + Math.random() * 2,
      v: 20 + Math.random() * 45,
      drift: (Math.random() - .5) * 12
    });
  }

  function setTheme(next) {
    theme = next;
    document.body.dataset.theme = theme;
    $("themeToggle").textContent = theme === "light" ? "☾" : "☀";
    $("settingsTheme").textContent = theme.toUpperCase() + " MODE";
    localStorage.setItem("solTheme", theme);
  }

  function setSound(on) {
    soundOn = on;
    $("soundToggle").textContent = on ? "♫" : "♪̸";
    $("settingsSound").textContent = on ? "ON" : "OFF";
    localStorage.setItem("solSound", on ? "on" : "off");
  }

  function showScreen(id) {
    screens.forEach(s => $(s).classList.toggle("hidden", s !== id));
  }

  function selectCharacter(character) {
    selectedCharacter = character;
    localStorage.setItem("solCharacter", character);
    const solSelected = character === "sol";
    $("solChoice").classList.toggle("selected", solSelected);
    $("jeanneChoice").classList.toggle("selected", !solSelected);
    $("solChoice").setAttribute("aria-pressed", String(solSelected));
    $("jeanneChoice").setAttribute("aria-pressed", String(!solSelected));
  }

  function menu() {
    state = "menu";
    showScreen("menuScreen");
    updateBest();
  }

  function updateBest() {
    $("menuBest").textContent = best;
    $("footerBest").textContent = best;
  }

  function notify(message) {
    const t = $("toast");
    t.textContent = message;
    t.classList.remove("hidden");
    toastTimer = 1.35;
  }

  function beep(freq = 440, duration = .08, type = "square", volume = .035) {
    if (!soundOn) return;

    try {
      audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();

      if (audioCtx.state === "suspended") audioCtx.resume();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = volume;

      gain.gain.exponentialRampToValueAtTime(
        .001,
        audioCtx.currentTime + duration
      );

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {}
  }

  function startGame() {
    score = 0;
    health = 3;
    combo = 0;
    objects = [];
    particles = [];
    floaters = [];

    elapsed = 0;
    spawnTimer = .25;
    invulnerable = 0;

    player.x = W / 2;
    player.targetX = W / 2;

    state = "playing";
    showScreen("hud");
    updateHud();
    beep(520, .12);
  }

  function updateHud() {
    $("scoreValue").textContent = score;

    $("healthValue").textContent = Array.from(
      { length: 3 },
      (_, i) => i < health ? "♥" : "♡"
    ).join(" ");

    const r = rankAt(score);
    $("levelValue").textContent = `${r + 1} · ${ranks[r]}`;
  }

  function addObject() {
    const r = Math.random();

    let type =
      r < .075 ? "gold" :
      r < .12 && health < 3 ? "heart" :
      r < .43 ? "rock" :
      "fish";

    if (type === "heart" && health >= 3) {
      type = "fish";
    }

    const size =
      type === "rock" ? 25 + Math.random() * 12 :
      type === "gold" ? 25 :
      type === "heart" ? 22 :
      27;

    objects.push({
      type,
      x: 40 + Math.random() * (W - 80),
      y: -35,
      size,
      speed: (type === "rock" ? 125 : 110)
        + rankAt(score) * 23
        + Math.random() * 35,
      phase: Math.random() * 6,
      hue: Math.random()
    });
  }

  function addFloat(x, y, text, color) {
    floaters.push({ x, y, text, color, life: 1 });
  }

  function burst(x, y, color, count = 9) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x,
        y,
        vx: (Math.random() - .5) * 150,
        vy: (Math.random() - .8) * 130,
        life: .55,
        color,
        size: 2 + Math.random() * 3
      });
    }
  }

  function catchObject(o) {
    if (o.type === "fish" || o.type === "gold") {
      const before = rankAt(score);
      combo++;

      let multiplier =
        combo >= 5 ? 3 :
        combo >= 3 ? 2 :
        1;

      const points = (o.type === "gold" ? 50 : 10) * multiplier;

      score += points;
      player.happy = .35;

      addFloat(
        o.x,
        o.y,
        `+${points}`,
        o.type === "gold" ? "#ffcf50" : "#ffffff"
      );

      burst(
        o.x,
        o.y,
        o.type === "gold" ? "#ffd45b" : "#c9f4ff",
        12
      );

      beep(o.type === "gold" ? 880 : 620, .09, "square");

      if (combo === 3) notify("2× FISH STREAK!");
      if (combo === 5) notify("3× SUPER STREAK!");

      if (rankAt(score) > before) {
        notify(`RANK UP: ${ranks[rankAt(score)]}!`);
        beep(980, .2, "triangle");
      }

    } else if (o.type === "rock") {
      health = Math.max(0, health - 3);
      combo = 0;
      player.hit = .5;
      invulnerable = .5;

      addFloat(o.x, o.y, "-3 ♥", "#ff6c82");
      burst(o.x, o.y, "#8a9299", 15);
      beep(110, .22, "sawtooth", .05);

    } else {
      health = Math.min(3, health + 1);

      addFloat(o.x, o.y, "+1 ♥", "#ff7890");
      burst(o.x, o.y, "#ff9cac", 12);
      beep(760, .12, "triangle");
    }

    updateHud();

    if (health <= 0) {
      endGame();
    }
  }

  function endGame() {
    state = "over";

    if (score > best) {
      best = score;
      localStorage.setItem("solBest", String(best));
    }

    $("finalScore").textContent = score;
    $("finalBest").textContent = best;

    updateBest();
    showScreen("gameOverScreen");
    gameOverSealCtx.clearRect(0, 0, gameOverSealCanvas.width, gameOverSealCanvas.height);
    drawSeal(
      60,
      43,
      selectedCharacter === "jeanne" ? 1.35 : 1.1,
      false,
      false,
      gameOverSealCtx
    );
    beep(170, .35, "triangle");
  }

  function pause() {
    if (state !== "playing") return;

    state = "paused";
    showScreen("pauseScreen");
  }

  function resume() {
    if (state !== "paused") return;

    state = "playing";
    showScreen("hud");
    lastTime = performance.now();
  }

  function moveTo(clientX) {
    const rect = canvas.getBoundingClientRect();

    player.targetX = Math.max(
      45,
      Math.min(
        W - 45,
        (clientX - rect.left) / rect.width * W
      )
    );
  }

  // Pixel-art drawing helpers.

  function rect(x, y, w, h, color, context = ctx) {
    context.fillStyle = color;

    context.fillRect(
      Math.round(x),
      Math.round(y),
      Math.round(w),
      Math.round(h)
    );
  }

  function drawSeal(x, y, scale = 1, blink = false, collar = true, context = ctx) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);

    if (blink) context.globalAlpha = .45;

    // Shadow
    context.fillStyle = "rgba(20,57,75,.18)";
    context.beginPath();
    context.ellipse(0, 30, 43, 8, 0, 0, Math.PI * 2);
    context.fill();

    // Tail and flippers
    rect(-39, 8, 15, 13, "#647f91", context);
    rect(26, 15, 17, 9, "#647f91", context);

    // Body
    rect(-30, -5, 60, 31, "#718fa1", context);
    rect(-24, -13, 48, 35, "#829eae", context);
    rect(-18, -19, 36, 12, "#829eae", context);
    rect(-12, -24, 24, 8, "#91aaba", context);

    // Belly
    rect(-19, 8, 38, 16, "#dce8e9", context);
    rect(-14, 3, 28, 6, "#dce8e9", context);

    // Face
    rect(-17, -16, 7, 7, "#172d3a", context);
    rect(10, -16, 7, 7, "#172d3a", context);

    if (!blink) {
      rect(-15, -14, 2, 2, "#fff", context);
      rect(12, -14, 2, 2, "#fff", context);
    }

    rect(-5, -7, 10, 6, "#354d5b", context);
    rect(-3, -5, 6, 3, "#e68a91", context);
    rect(-8, 1, 5, 2, "#415968", context);
    rect(4, 1, 5, 2, "#415968", context);

    // Whiskers
    rect(-27, -4, 9, 2, "#d8e5e8", context);
    rect(18, -4, 9, 2, "#d8e5e8", context);

    // Little scarf
    if (collar) {
      rect(-15, 20, 30, 5, "#d9a65d", context);
      rect(9, 20, 7, 12, "#d9a65d", context);
    }

    context.restore();
  }

  function drawFish(x, y, size, gold = false) {
    const c = gold
      ? "#f4b83e"
      : (Math.sin(x + y) > 0 ? "#4d9dc1" : "#68b8cf");

    rect(x - size * .45, y - size * .18, size * .72, size * .38, c);
    rect(x - size * .6, y - size * .08, size * .2, size * .18,
      gold ? "#d58b27" : "#347b9e");
    rect(x + size * .1, y - size * .1, size * .22, size * .2,
      gold ? "#ffe18a" : "#bcecf2");
    rect(x + size * .2, y - size * .12, 3, 3, "#18364b");
    rect(x - size * .05, y - size * .18, 4, size * .38,
      gold ? "#d58b27" : "#3c8eae");

    if (gold) {
      rect(x - size * .1, y - size * .4, 3, 3, "#fff3a4");
      rect(x + size * .35, y - size * .35, 3, 3, "#fff3a4");
    }
  }

  function drawRock(x, y, size) {
    rect(x - size * .35, y - size * .3, size * .7, size * .6, "#65727d");
    rect(x - size * .5, y - size * .1, size, size * .42, "#77838d");
    rect(x - size * .25, y - size * .42, size * .5, size * .2, "#87939b");
    rect(x - size * .2, y - size * .18, size * .18, size * .1, "#aeb9bd");
    rect(x + size * .12, y + size * .05, size * .2, size * .08, "#53616c");
  }

  function drawHeart(x, y, size) {
    ctx.fillStyle = "#f06c83";
    ctx.font = `${size}px serif`;
    ctx.textAlign = "center";
    ctx.fillText("♥", x, y + size * .32);
  }

  function drawBackground(dt) {
    const night = theme === "night";

    const sky = ctx.createLinearGradient(0, 0, 0, H);

    if (night) {
      sky.addColorStop(0, "#101a3d");
      sky.addColorStop(.65, "#324c78");
      sky.addColorStop(1, "#9bc5d5");
    } else {
      sky.addColorStop(0, "#83cce8");
      sky.addColorStop(.68, "#d8f3f8");
      sky.addColorStop(1, "#f5fcfc");
    }

    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    if (night) {
      // Aurora bands
      ctx.globalAlpha = .18;

      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i % 2 ? "#9a8cff" : "#7ce2d3";
        ctx.lineWidth = 17;

        ctx.beginPath();
        ctx.moveTo(-30, 100 + i * 28);
        ctx.bezierCurveTo(
          170, 35 + i * 30,
          330, 170 + i * 18,
          530, 75 + i * 22
        );

        ctx.bezierCurveTo(
          650, 30 + i * 15,
          740, 75 + i * 18,
          850, 20 + i * 24
        );

        ctx.stroke();
      }

      ctx.globalAlpha = 1;

      ctx.fillStyle = "#fff1bd";
      ctx.beginPath();
      ctx.arc(660, 80, 25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#101a3d";
      ctx.beginPath();
      ctx.arc(671, 70, 24, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 42; i++) {
        const x = (i * 97) % W;
        const y = (i * 53) % 220;

        ctx.fillStyle = (i % 3 === 0) ? "#fff2b7" : "#d6edff";
        rect(x, y, 2 + (i % 3), 2 + (i % 3), ctx.fillStyle);
      }

    } else {
      ctx.fillStyle = "#fff4c7";
      ctx.beginPath();
      ctx.arc(665, 82, 32, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,.28)";
      ctx.fillRect(0, 120, W, 2);

      // Soft clouds
      for (let i = 0; i < 4; i++) {
        let x = (i * 230 + 80) % W;

        ctx.fillStyle = "rgba(255,255,255,.45)";
        rect(x, 95 + i % 2 * 35, 70, 10, "rgba(255,255,255,.45)");
        rect(x + 15, 85 + i % 2 * 35, 42, 10, "rgba(255,255,255,.45)");
      }
    }

    // Distant mountain range
    ctx.fillStyle = night ? "#263e68" : "#a5d6e5";

    ctx.beginPath();
    ctx.moveTo(0, 310);
    ctx.lineTo(0, 230);
    ctx.lineTo(100, 130);
    ctx.lineTo(170, 225);
    ctx.lineTo(260, 145);
    ctx.lineTo(365, 260);
    ctx.lineTo(465, 150);
    ctx.lineTo(570, 240);
    ctx.lineTo(680, 135);
    ctx.lineTo(800, 240);
    ctx.lineTo(800, 330);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = night ? "#405f87" : "#e6f7f8";

    ctx.beginPath();
    ctx.moveTo(0, 310);
    ctx.lineTo(0, 260);
    ctx.lineTo(120, 190);
    ctx.lineTo(205, 275);
    ctx.lineTo(315, 185);
    ctx.lineTo(410, 285);
    ctx.lineTo(520, 195);
    ctx.lineTo(635, 280);
    ctx.lineTo(735, 185);
    ctx.lineTo(800, 245);
    ctx.lineTo(800, 330);
    ctx.closePath();
    ctx.fill();

    // Icebergs
    ctx.fillStyle = night ? "#547b9b" : "#c4eaf1";

    ctx.beginPath();
    ctx.moveTo(40, 380);
    ctx.lineTo(80, 285);
    ctx.lineTo(110, 330);
    ctx.lineTo(142, 275);
    ctx.lineTo(174, 380);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(620, 390);
    ctx.lineTo(670, 300);
    ctx.lineTo(700, 345);
    ctx.lineTo(730, 290);
    ctx.lineTo(770, 390);
    ctx.closePath();
    ctx.fill();

    // Frozen sea and snow bank
    rect(0, 390, W, 130, night ? "#315b79" : "#a9dce8");
    rect(0, 409, W, 111, night ? "#d0e7ed" : "#f4fcfc");
    rect(0, 409, W, 5, night ? "#91b8d2" : "#fff");

    for (let i = 0; i < 10; i++) {
      let x = i * 91 + ((i % 2) * 20);
      rect(x, 445 + (i % 3) * 18, 45, 3,
        night ? "#aacbd8" : "#d4edf2");
    }

    // Drifting snow
    for (const p of snow) {
      p.y += p.v * dt;
      p.x += p.drift * dt;

      if (p.y > H) {
        p.y = -5;
        p.x = Math.random() * W;
      }

      if (p.x < 0) p.x = W;
      if (p.x > W) p.x = 0;

      rect(
        p.x,
        p.y,
        p.s,
        p.s,
        night ? "rgba(225,242,255,.8)" : "rgba(255,255,255,.9)"
      );
    }
  }

  function update(dt) {
    if (state !== "playing") return;

    elapsed += dt;

    player.bob += dt * 5;
    player.x +=
      (player.targetX - player.x) * Math.min(1, dt * 13);

    if (player.hit > 0) player.hit -= dt;
    if (player.happy > 0) player.happy -= dt;
    if (invulnerable > 0) invulnerable -= dt;

    const rank = rankAt(score);
    const interval = Math.max(.42, 1.05 - rank * .11);

    spawnTimer -= dt;

    if (spawnTimer <= 0) {
      addObject();

      if (score > 80 && Math.random() < .23) {
        addObject();
      }

      spawnTimer = interval * (.75 + Math.random() * .5);
    }

    for (let i = objects.length - 1; i >= 0; i--) {
      const o = objects[i];

      o.y += o.speed * dt;
      o.phase += dt * 5;

      const dx = Math.abs(o.x - player.x);
      const dy = Math.abs(o.y - (player.y + 5));

      if (
        dx < (o.size * .5 + 30) &&
        dy < (o.size * .45 + 21)
      ) {
        if (o.type !== "rock" || invulnerable <= 0) {
          catchObject(o);
        }

        objects.splice(i, 1);
        continue;
      }

      if (o.y > H + 45) {
        objects.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      let p = particles[i];

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 180 * dt;
      p.life -= dt;

      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }

    for (let i = floaters.length - 1; i >= 0; i--) {
      let f = floaters[i];

      f.y -= 35 * dt;
      f.life -= dt;

      if (f.life <= 0) {
        floaters.splice(i, 1);
      }
    }
  }

  function render(dt) {
    drawBackground(dt);

    // Distant ice cracks
    ctx.strokeStyle =
      theme === "night"
        ? "rgba(53,92,123,.5)"
        : "rgba(139,195,209,.55)";

    ctx.lineWidth = 2;

    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 137 + 25, 480);
      ctx.lineTo(i * 137 + 45, 467);
      ctx.lineTo(i * 137 + 53, 470);
      ctx.stroke();
    }

    for (const o of objects) {
      if (o.type === "rock") {
        drawRock(o.x, o.y, o.size);
      } else if (o.type === "heart") {
        drawHeart(o.x, o.y, o.size);
      } else {
        drawFish(o.x, o.y, o.size, o.type === "gold");
      }
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / .55);
      rect(p.x, p.y, p.size, p.size, p.color);
    }

    ctx.globalAlpha = 1;

    drawSeal(
      player.x,
      player.y + Math.sin(player.bob) * 2,
      selectedCharacter === "jeanne" ? 1.25 : 1,
      invulnerable > 0 && Math.floor(elapsed * 14) % 2 === 0,
      false
    );

    ctx.textAlign = "center";
    ctx.font = "bold 14px Nunito";

    for (const f of floaters) {
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }

    drawSeal(60, 43, 1.1, false, false, menuSealCtx);
    drawSeal(60, 43, 1.35, false, false, jeanneSealCtx);

    ctx.globalAlpha = 1;

    if (state === "paused") {
      ctx.fillStyle = "rgba(8,24,42,.25)";
      ctx.fillRect(0, 0, W, H);
    }
  }

  function loop(now) {
    const dt = Math.min(.033, (now - lastTime) / 1000 || 0);

    lastTime = now;

    if (toastTimer > 0) {
      toastTimer -= dt;

      if (toastTimer <= 0) {
        $("toast").classList.add("hidden");
      }
    }

    update(dt);
    render(dt);

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);

  // Buttons
  $("playButton").addEventListener("click", startGame);
  $("howButton").addEventListener("click", () => showScreen("howScreen"));
  $("settingsButton").addEventListener("click", () => showScreen("settingsScreen"));
  $("solChoice").addEventListener("click", () => selectCharacter("sol"));
  $("jeanneChoice").addEventListener("click", () => selectCharacter("jeanne"));

  $("howBack").addEventListener("click", menu);
  $("settingsBack").addEventListener("click", menu);

  $("themeToggle").addEventListener("click", () =>
    setTheme(theme === "light" ? "night" : "light")
  );

  $("settingsTheme").addEventListener("click", () =>
    setTheme(theme === "light" ? "night" : "light")
  );

  $("soundToggle").addEventListener("click", () =>
    setSound(!soundOn)
  );

  $("settingsSound").addEventListener("click", () =>
    setSound(!soundOn)
  );

  $("pauseButton").addEventListener("click", pause);
  $("resumeButton").addEventListener("click", resume);
  $("pauseMenuButton").addEventListener("click", menu);

  $("restartButton").addEventListener("click", startGame);
  $("gameOverMenuButton").addEventListener("click", menu);

  selectCharacter(selectedCharacter === "jeanne" ? "jeanne" : "sol");

  // Keyboard controls
  window.addEventListener("keydown", e => {
    if (["ArrowLeft", "ArrowRight", " ", "ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
    }

    if (state === "playing") {
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
        player.targetX = Math.max(45, player.targetX - 95);
      }

      if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
        player.targetX = Math.min(W - 45, player.targetX + 95);
      }

      if (e.key === "Escape") {
        pause();
      }

    } else if (state === "paused" && e.key === "Escape") {
      resume();

    } else if (
      state === "menu" &&
      (e.key === "Enter" || e.key === " ")
    ) {
      startGame();
    }
  });

  // Mouse and touch controls
  canvas.addEventListener("pointerdown", e => {
    if (state === "playing") {
      moveTo(e.clientX);
    }
  });

  canvas.addEventListener("pointermove", e => {
    if (state === "playing" && e.buttons) {
      moveTo(e.clientX);
    }
  });

  canvas.addEventListener("touchmove", e => {
    if (state === "playing" && e.touches[0]) {
      e.preventDefault();
      moveTo(e.touches[0].clientX);
    }
  }, { passive: false });

  // Initialize settings and menu
  setTheme(theme);
  setSound(soundOn);
  updateBest();
  menu();

})();