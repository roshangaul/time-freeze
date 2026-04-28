let pause = false;
let gameOver = false;
let gameState = "menu";
let deathTime = 0;
let spawnTimer = 0;
let score = 0;
let highScore = Number(localStorage.getItem("highScore") || 0);
let shake = 0;
let hitStopFrames = 0;
let deathFlashTimer = 0;

const maxEnergy = 100;
let energy = maxEnergy;
let timeScale = 1;
const slowTimeScale = 0.1;
const energyDrain = 100 / (3 * 60);
const energyRegen = 0.4;
let bullets = [];
let trail = [];
let particles = [];
let floatTexts = [];
let stars = [];
const keys = {};

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const body = document.body;

const mainMenu = document.getElementById("mainMenu");
const muteBtn = document.getElementById("muteBtn");
const pauseMenu = document.getElementById("pauseMenu");
const pauseVolumeSlider = document.getElementById("pauseVolumeSlider");
const pauseVolText = document.getElementById("pauseVolText");
const gameOverMenu = document.getElementById("gameOverMenu");
const finalScore = document.getElementById("finalScore");
const finalHighScore = document.getElementById("finalHighScore");
const scoreDisplay = document.getElementById("scoreDisplay");
const highScoreDisplay = document.getElementById("highScoreDisplay");
const energyDisplay = document.getElementById("energyDisplay");
const energyFill = document.getElementById("energyFill");
const hudEnergy = document.querySelector(".hud-energy");
const deathFlash = document.getElementById("deathFlash");

const bgMusic = new Audio();
bgMusic.loop = true;
bgMusic.volume = 0.5;

const hitSound = new Audio("https://actions.google.com/sounds/v1/cartoon/wood_plank_flicks.ogg");
let audioContext;
let moveOscillator;
let moveGain;
let moveFilter;
let audioUnlocked = false;

const player = {
  x: 0,
  y: 0,
  size: 20,
  speed: 4
};

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  if (gameState === "menu") {
    centerPlayer();
  } else {
    player.x = Math.min(player.x, canvas.width - player.size);
    player.y = Math.min(player.y, canvas.height - player.size);
  }

  stars = Array.from({ length: 80 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    speed: Math.random() * 0.5 + 0.2
  }));
}

function centerPlayer() {
  player.x = canvas.width / 2 - player.size / 2;
  player.y = canvas.height / 2 - player.size / 2;
}

function isSpacePress(event) {
  return event.code === "Space" || event.key === " " || event.key === "Spacebar";
}

function getAudioContext() {
  if (!audioUnlocked) {
    return null;
  }

  if (!audioContext) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      audioContext = new AudioCtx();
    }
  }

  return audioContext;
}

function unlockAudio() {
  audioUnlocked = true;
  const context = getAudioContext();
  if (context && context.state === "suspended") {
    context.resume().catch(() => {});
  }
}

function playNearMissBeep() {
  const context = getAudioContext();
  if (!context) {
    return;
  }

  if (context.state === "suspended") {
    context.resume().catch(() => {});
  }

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(740, context.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(420, context.currentTime + 0.08);
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.04, context.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.09);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.1);
}

function ensureMovementAudio() {
  const context = getAudioContext();
  if (!context) {
    return null;
  }

  if (!moveOscillator || !moveGain) {
    moveOscillator = context.createOscillator();
    moveGain = context.createGain();
    moveFilter = context.createBiquadFilter();
    moveFilter.type = "lowpass";
    moveFilter.frequency.setValueAtTime(520, context.currentTime);
    moveOscillator.type = "triangle";
    moveOscillator.frequency.setValueAtTime(180, context.currentTime);
    moveGain.gain.setValueAtTime(0.0001, context.currentTime);
    moveOscillator.connect(moveFilter);
    moveFilter.connect(moveGain);
    moveGain.connect(context.destination);
    moveOscillator.start();
  }

  return context;
}

function updateMovementAudio(isMoving, isSlowed) {
  const context = ensureMovementAudio();
  if (!context || !moveOscillator || !moveGain) {
    return;
  }

  if (context.state === "suspended") {
    context.resume().catch(() => {});
  }

  const targetFrequency = isSlowed ? 110 : 165;
  const targetGain = isMoving ? (isSlowed ? 0.01 : 0.016) : 0.0001;
  const targetFilter = isSlowed ? 360 : 620;
  moveOscillator.frequency.cancelScheduledValues(context.currentTime);
  moveOscillator.frequency.linearRampToValueAtTime(targetFrequency, context.currentTime + 0.08);
  moveFilter.frequency.cancelScheduledValues(context.currentTime);
  moveFilter.frequency.linearRampToValueAtTime(targetFilter, context.currentTime + 0.08);
  moveGain.gain.cancelScheduledValues(context.currentTime);
  moveGain.gain.linearRampToValueAtTime(targetGain, context.currentTime + 0.06);
}

function syncVolume(value) {
  const numericValue = Number(value);
  bgMusic.volume = numericValue;
  pauseVolumeSlider.value = String(numericValue);
  pauseVolText.innerText = `${Math.floor(numericValue * 100)}%`;
  muteBtn.innerText = numericValue === 0 ? "Unmute" : "Mute";
}

function updateTimeVisuals(isSlowed) {
  body.classList.toggle("time-slowed", isSlowed);
  bgMusic.playbackRate += ((isSlowed ? 0.92 : 1) - bgMusic.playbackRate) * 0.12;
}

function updateBodyState() {
  body.classList.toggle("game-paused", gameState === "paused");
  body.classList.toggle("game-over", gameState === "gameOver");
}

function formatEnergy(value) {
  return value.toFixed(2);
}

function updateHud() {
  scoreDisplay.innerText = `Score: ${Math.floor(score)}`;
  highScoreDisplay.innerText = `High Score: ${highScore}`;
  energyDisplay.innerText = formatEnergy(energy);
  energyFill.style.transform = `scaleX(${Math.max(0, Math.min(1, energy / maxEnergy))})`;
  energyFill.classList.toggle("low", energy <= 25);
}

function updateScreens() {
  mainMenu.classList.toggle("hidden", gameState !== "menu");
  pauseMenu.classList.toggle("hidden", gameState !== "paused");
  gameOverMenu.classList.toggle("hidden", gameState !== "gameOver");
  updateBodyState();
}

function togglePause() {
  if (gameState === "menu" || gameState === "gameOver") {
    return;
  }

  pause = !pause;
  gameState = pause ? "paused" : "playing";
  updateScreens();
}

function showGameOverUI() {
  finalScore.innerText = `Score: ${Math.floor(score)}`;
  finalHighScore.innerText = `High: ${highScore}`;
  gameState = "gameOver";
  updateScreens();
}

function spawnBullet() {
  const side = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;

  if (side === 0) {
    x = Math.random() * canvas.width;
    y = -10;
  } else if (side === 1) {
    x = -10;
    y = Math.random() * canvas.height;
  } else if (side === 2) {
    x = canvas.width + 10;
    y = Math.random() * canvas.height;
  } else {
    x = Math.random() * canvas.width;
    y = canvas.height + 10;
  }

  const dx = player.x - x;
  const dy = player.y - y;
  const dist = Math.hypot(dx, dy) || 1;
  const baseSpeed = 1.85 + score * 0.018;
  const roll = Math.random();
  let variant = "normal";
  let speedMultiplier = 1;
  let size = 10;
  let hue = "#ff4d5a";
  let turnRate = 0;
  let grace = 18;

  if (roll > 0.92) {
    variant = "heavy";
    speedMultiplier = 0.72;
    size = 16;
    hue = "#ff7f50";
    grace = 24;
  } else if (roll > 0.76) {
    variant = "swift";
    speedMultiplier = 1.22;
    size = 8;
    hue = "#ff3366";
    grace = 14;
  } else if (roll > 0.66) {
    variant = "curved";
    speedMultiplier = 0.98;
    size = 10;
    hue = "#ff5f8a";
    turnRate = 0.006 + Math.random() * 0.006;
    grace = 28;
  }

  bullets.push({
    x,
    y,
    size,
    vx: (dx / dist) * baseSpeed * speedMultiplier,
    vy: (dy / dist) * baseSpeed * speedMultiplier,
    nearMissed: false,
    variant,
    color: hue,
    turnRate,
    age: 0,
    grace
  });
}

function spawnWave() {
  const count = 1 + Math.min(2, Math.floor(score / 60));
  for (let index = 0; index < count; index += 1) {
    spawnBullet();
  }
}

function createExplosion(x, y) {
  for (let index = 0; index < 8; index += 1) {
    const angle = (Math.PI * 2 * index) / 8 + Math.random() * 0.4;
    const speed = 1.2 + Math.random() * 2.2;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 20 + Math.random() * 10,
      alpha: 1,
      size: 3 + Math.random() * 3
    });
  }
}

function addFloatText(x, y, text, color) {
  floatTexts.push({
    x,
    y,
    text,
    color,
    alpha: 1,
    life: 34
  });
}

function pulseEnergyHud() {
  hudEnergy.classList.remove("pulse");
  void hudEnergy.offsetWidth;
  hudEnergy.classList.add("pulse");
}

function createDeathBurst() {
  createExplosion(player.x + player.size / 2, player.y + player.size / 2);
  createExplosion(player.x + player.size / 2, player.y + player.size / 2);
}

function resetGame() {
  centerPlayer();
  bullets = [];
  trail = [];
  particles = [];
  floatTexts = [];
  spawnTimer = 0;
  score = 0;
  energy = maxEnergy;
  timeScale = 1;
  gameOver = false;
  pause = false;
  gameState = "playing";
  shake = 0;
  hitStopFrames = 0;
  deathFlashTimer = 0;
  deathFlash.classList.add("hidden");
  deathFlash.classList.remove("active");
  updateMovementAudio(false, false);

  updateScreens();
  updateHud();

  if (bgMusic.paused) {
    bgMusic.play().catch(() => {});
  }
}

function updateStars() {
  for (const star of stars) {
    star.y += star.speed;
    if (star.y > canvas.height) {
      star.y = 0;
      star.x = Math.random() * canvas.width;
    }
  }
}

function update() {
  score += 0.05;
  updateStars();

  const wantsSlowTime = keys[" "] || keys.Spacebar || keys.Space;
  let slowingTime = false;

  if (wantsSlowTime && energy > 0) {
    energy = Math.max(0, energy - energyDrain);
    slowingTime = energy > 0;
  }

  if (slowingTime) {
    timeScale = slowTimeScale;
  } else {
    timeScale += (1 - timeScale) * 0.14;
    energy = Math.min(maxEnergy, energy + energyRegen);
  }

  if (!slowingTime && Math.abs(timeScale - 1) < 0.01) {
    timeScale = 1;
  }

  updateTimeVisuals(slowingTime);
  const moveScale = slowingTime ? timeScale : 1;
  const isMoving =
    keys.w || keys.W || keys.ArrowUp ||
    keys.s || keys.S || keys.ArrowDown ||
    keys.a || keys.A || keys.ArrowLeft ||
    keys.d || keys.D || keys.ArrowRight;
  updateMovementAudio(Boolean(isMoving), slowingTime);

  if (keys.w || keys.W || keys.ArrowUp) {
    player.y -= player.speed * moveScale;
  }
  if (keys.s || keys.S || keys.ArrowDown) {
    player.y += player.speed * moveScale;
  }
  if (keys.a || keys.A || keys.ArrowLeft) {
    player.x -= player.speed * moveScale;
  }
  if (keys.d || keys.D || keys.ArrowRight) {
    player.x += player.speed * moveScale;
  }

  player.x = Math.max(0, Math.min(canvas.width - player.size, player.x));
  player.y = Math.max(0, Math.min(canvas.height - player.size, player.y));

  trail.push({
    x: player.x,
    y: player.y,
    alpha: slowingTime ? 0.68 : 0.42
  });

  if (trail.length > 20) {
    trail.shift();
  }

  for (const segment of trail) {
    segment.alpha *= 0.95;
  }

  spawnTimer += 1;
  const spawnRate = Math.max(24, 72 - score * 0.18);
  if (spawnTimer >= spawnRate) {
    spawnTimer = 0;
    spawnWave();
  }

  for (const bullet of bullets) {
    bullet.age += 1;

    if (bullet.variant === "curved" && bullet.age > bullet.grace) {
      const playerCenterX = player.x + player.size / 2;
      const playerCenterY = player.y + player.size / 2;
      const bulletCenterX = bullet.x + bullet.size / 2;
      const bulletCenterY = bullet.y + bullet.size / 2;
      const targetAngle = Math.atan2(playerCenterY - bulletCenterY, playerCenterX - bulletCenterX);
      const currentAngle = Math.atan2(bullet.vy, bullet.vx);
      let delta = targetAngle - currentAngle;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      const nextAngle = currentAngle + Math.max(-bullet.turnRate, Math.min(bullet.turnRate, delta));
      const speed = Math.hypot(bullet.vx, bullet.vy);
      bullet.vx = Math.cos(nextAngle) * speed;
      bullet.vy = Math.sin(nextAngle) * speed;
    }

    bullet.x += bullet.vx * timeScale;
    bullet.y += bullet.vy * timeScale;

    const bulletCenterX = bullet.x + bullet.size / 2;
    const bulletCenterY = bullet.y + bullet.size / 2;
    const playerCenterX = player.x + player.size / 2;
    const playerCenterY = player.y + player.size / 2;
    const distanceToPlayer = Math.hypot(bulletCenterX - playerCenterX, bulletCenterY - playerCenterY);

    if (!bullet.nearMissed && distanceToPlayer >= 15 && distanceToPlayer <= 35) {
      bullet.nearMissed = true;
      shake = Math.max(shake, 8);
      energy = Math.min(maxEnergy, energy + 4);
      score += 1.5;
      addFloatText(player.x + player.size / 2, player.y - 8, "+4 energy", "#7dd3fc");
      addFloatText(player.x + player.size / 2, player.y + 12, "+1.5", "#fef08a");
      pulseEnergyHud();
      playNearMissBeep();
    }
  }

  for (let index = particles.length - 1; index >= 0; index -= 1) {
    const particle = particles[index];
    particle.x += particle.vx * timeScale;
    particle.y += particle.vy * timeScale;
    particle.life -= 1;
    particle.alpha *= 0.92;
    if (particle.life <= 0 || particle.alpha <= 0.03) {
      particles.splice(index, 1);
    }
  }

  for (let index = floatTexts.length - 1; index >= 0; index -= 1) {
    const floatText = floatTexts[index];
    floatText.y -= 0.75;
    floatText.life -= 1;
    floatText.alpha *= 0.95;
    if (floatText.life <= 0 || floatText.alpha <= 0.04) {
      floatTexts.splice(index, 1);
    }
  }

  for (let index = bullets.length - 1; index >= 0; index -= 1) {
    if (!bullets[index]) {
      continue;
    }

    for (let inner = index - 1; inner >= 0; inner -= 1) {
      const a = bullets[index];
      const b = bullets[inner];
      if (!a || !b) {
        continue;
      }

      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance <= 8) {
        createExplosion((a.x + b.x) / 2, (a.y + b.y) / 2);
        bullets.splice(index, 1);
        bullets.splice(inner, 1);
        break;
      }
    }
  }

  for (const bullet of bullets) {
    const hit =
      player.x < bullet.x + bullet.size &&
      player.x + player.size > bullet.x &&
      player.y < bullet.y + bullet.size &&
      player.y + player.size > bullet.y;

    if (hit && !gameOver) {
      gameOver = true;
      deathTime = Date.now();
      pause = false;
      hitStopFrames = 10;
      deathFlashTimer = 12;
      deathFlash.classList.remove("hidden");
      deathFlash.classList.add("active");
      updateTimeVisuals(false);
      updateMovementAudio(false, false);
      hitSound.currentTime = 0;
      hitSound.play().catch(() => {});
      createDeathBurst();
      shake = 16;

      if (score > highScore) {
        highScore = Math.floor(score);
        localStorage.setItem("highScore", String(highScore));
      }

      pauseMenu.classList.add("hidden");
      showGameOverUI();
      break;
    }
  }
}

function drawStars() {
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  for (const star of stars) {
    ctx.fillRect(star.x, star.y, 2, 2);
  }
}

function drawArena() {
  ctx.save();
  ctx.strokeStyle = "rgba(120, 200, 255, 0.08)";
  ctx.lineWidth = 1;
  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;

  for (let radius = 120; radius < Math.max(canvas.width, canvas.height); radius += 120) {
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let x = 0; x < canvas.width; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }

  for (let y = 0; y < canvas.height; y += 120) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  ctx.restore();
}

function drawHud() {
  updateHud();
}

function draw() {
  const offsetX = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  const offsetY = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  shake *= 0.84;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.fillStyle = "#06111f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawStars();
  drawArena();

  for (let index = 0; index < trail.length; index += 1) {
    const segment = trail[index];
    const size = player.size * (0.35 + index / (trail.length * 1.9));
    const offset = (player.size - size) / 2;
    const trailColor = timeScale < 0.5 ? "130, 245, 255" : "0, 229, 255";
    ctx.fillStyle = `rgba(${trailColor}, ${segment.alpha})`;
    ctx.fillRect(segment.x + offset, segment.y + offset, size, size);
  }

  ctx.shadowBlur = 16;
  for (const bullet of bullets) {
    ctx.shadowColor = bullet.color;
    ctx.fillStyle = bullet.color;
    ctx.fillRect(bullet.x, bullet.y, bullet.size, bullet.size);
  }

  ctx.shadowBlur = 14;
  ctx.shadowColor = "rgba(0, 229, 255, 0.9)";
  ctx.fillStyle = "#00e5ff";
  ctx.fillRect(player.x, player.y, player.size, player.size);

  ctx.shadowBlur = 10;
  ctx.shadowColor = "rgba(255, 80, 80, 0.9)";
  for (const particle of particles) {
    ctx.fillStyle = `rgba(255, 90, 90, ${particle.alpha})`;
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
  }

  ctx.shadowBlur = 0;
  ctx.textAlign = "center";
  ctx.font = "18px Orbitron";
  for (const floatText of floatTexts) {
    ctx.fillStyle = `${floatText.color}${Math.round(floatText.alpha * 255).toString(16).padStart(2, "0")}`;
    ctx.fillText(floatText.text, floatText.x, floatText.y);
  }
  ctx.textAlign = "left";

  ctx.restore();
  ctx.shadowBlur = 0;
  drawHud();
}

function gameLoop() {
  if (hitStopFrames > 0) {
    hitStopFrames -= 1;
  } else if (gameState === "playing" && !gameOver && !pause) {
    update();
  } else {
    updateStars();
    updateTimeVisuals(false);
    updateMovementAudio(false, false);
  }

  if (deathFlashTimer > 0) {
    deathFlashTimer -= 1;
    if (deathFlashTimer === 0) {
      deathFlash.classList.remove("active");
      window.setTimeout(() => deathFlash.classList.add("hidden"), 160);
    }
  }

  draw();
  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", (event) => {
  unlockAudio();
  keys[event.key] = true;
  if (event.code) {
    keys[event.code] = true;
  }

  if (isSpacePress(event)) {
    event.preventDefault();
    if (gameState === "menu") {
      resetGame();
    } else if (gameState === "gameOver" && Date.now() - deathTime > 300) {
      resetGame();
    }
  }

  if (event.key === "Escape") {
    togglePause();
  }
});

window.addEventListener("keyup", (event) => {
  keys[event.key] = false;
  if (event.code) {
    keys[event.code] = false;
  }
});

window.addEventListener("resize", resizeCanvas);

pauseVolumeSlider.addEventListener("input", () => syncVolume(pauseVolumeSlider.value));
muteBtn.addEventListener("click", () => {
  syncVolume(bgMusic.volume === 0 ? 0.5 : 0);
});

mainMenu.addEventListener("click", () => {
  unlockAudio();
  if (gameState === "menu") {
    resetGame();
  }
});

gameOverMenu.addEventListener("click", () => {
  unlockAudio();
  if (gameState === "gameOver" && Date.now() - deathTime > 300) {
    resetGame();
  }
});

resizeCanvas();
centerPlayer();
syncVolume(0.5);
updateHud();
updateScreens();
gameLoop();
