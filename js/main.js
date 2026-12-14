"use strict";

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;
const MAX_DELTA_TIME = 0.1;
const GAME_STATES = Object.freeze({
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  GAME_OVER: "GAME_OVER",
  VICTORY: "VICTORY",
});

const canvas = document.getElementById("gameCanvas");
const status = document.getElementById("game-status");
const gameContainer = document.getElementById("gameContainer");
const mainMenu = document.getElementById("mainMenu");
const gameOverPanel = document.getElementById("gameOverPanel");
const victoryPanel = document.getElementById("victoryPanel");
const pauseButton = document.getElementById("pauseButton");
const scene = {
  title: "THE DECKS BELOW",
  subtitle: "A new voyage begins",
};
const gameObjects = [];
const lightRays = [
  { x: 54, drift: 92, topWidth: 12, bottomWidth: 132, depth: 0.76, phase: 0.4, opacity: 0.8 },
  { x: 208, drift: -66, topWidth: 18, bottomWidth: 118, depth: 0.68, phase: 1.8, opacity: 0.55 },
  { x: 405, drift: 34, topWidth: 15, bottomWidth: 154, depth: 0.82, phase: 2.7, opacity: 0.66 },
  { x: 642, drift: -58, topWidth: 20, bottomWidth: 142, depth: 0.72, phase: 3.9, opacity: 0.58 },
  { x: 825, drift: 42, topWidth: 14, bottomWidth: 126, depth: 0.8, phase: 5.2, opacity: 0.7 },
];
const oceanParticles = Array.from({ length: 48 }, (_, index) => ({
  x: 18 + ((index * 197 + 73) % (GAME_WIDTH - 36)),
  y: 12 + ((index * 173 + 59) % (GAME_HEIGHT - 24)),
  radius: 0.7 + (index % 4) * 0.42,
  speed: 5 + (index % 7) * 1.7,
  sway: 3 + (index % 5) * 2,
  phase: index * 2.399,
  opacity: 0.16 + (index % 4) * 0.06,
}));
const bubbles = [
  { x: 104, y: 120, radius: 3, speed: 10, phase: 0 },
  { x: 824, y: 153, radius: 5, speed: 8, phase: 33 },
  { x: 770, y: 337, radius: 2, speed: 14, phase: 110 },
  { x: 169, y: 365, radius: 4, speed: 9, phase: 180 },
  { x: 705, y: 91, radius: 2, speed: 7, phase: 255 },
  { x: 280, y: 272, radius: 6, speed: 11, phase: 310 },
  { x: 505, y: 448, radius: 3, speed: 16, phase: 425 },
  { x: 914, y: 402, radius: 4, speed: 12, phase: 495 },
  { x: 390, y: 185, radius: 2, speed: 19, phase: 570 },
];

let currentGameState = GAME_STATES.MENU;
let context = null;
let simulationTime = 0;
let ambientTime = 0;
let drawingScale = 1;
let drawingOffsetX = 0;
let drawingOffsetY = 0;
let previousFrameTime = null;
let animationFrameId = null;
let engineInitialized = false;
let resumeAfterVisibility = false;

const stateMessages = {
  [GAME_STATES.MENU]: "The galleon awaits, navigator.",
  [GAME_STATES.PLAYING]: "The voyage begins. Explore the decks, navigator.",
  [GAME_STATES.PAUSED]: "Voyage paused. Resume when you are ready.",
  [GAME_STATES.GAME_OVER]: "Your voyage has ended. Regroup and try again.",
  [GAME_STATES.VICTORY]: "The portal is open. The galleon has yielded its secret.",
};

function showCanvasFallback(message) {
  const container = canvas ? canvas.parentElement : gameContainer;
  if (!container || container.querySelector(".canvas-error")) {
    return;
  }

  const fallback = document.createElement("p");
  fallback.className = "canvas-error";
  fallback.setAttribute("role", "alert");
  fallback.textContent = message;
  container.appendChild(fallback);
}

function clearCanvas() {
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.restore();
}

function drawLightRays() {
  context.save();
  context.globalCompositeOperation = "screen";
  context.globalAlpha = 0.46;

  for (const ray of lightRays) {
    const drift = Math.sin(ambientTime * 0.18 + ray.phase) * 16;
    const topX = ray.x + Math.sin(ambientTime * 0.12 + ray.phase) * 7;
    const bottomX = topX + ray.drift + drift;
    const endY = GAME_HEIGHT * ray.depth;
    const gradient = context.createLinearGradient(0, 0, 0, endY);
    gradient.addColorStop(0, "rgba(142, 223, 204, 0.12)");
    gradient.addColorStop(0.55, "rgba(93, 185, 171, 0.055)");
    gradient.addColorStop(1, "rgba(62, 139, 137, 0)");

    context.globalAlpha = ray.opacity;
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(topX - ray.topWidth / 2, 0);
    context.lineTo(topX + ray.topWidth / 2, 0);
    context.lineTo(bottomX + ray.bottomWidth / 2, endY);
    context.lineTo(bottomX - ray.bottomWidth / 2, endY);
    context.closePath();
    context.fill();
  }
  context.restore();
}

function drawBackground() {
  const background = context.createLinearGradient(0, 0, 0, GAME_HEIGHT);
  background.addColorStop(0, "#103a43");
  background.addColorStop(0.52, "#092630");
  background.addColorStop(1, "#04151e");
  context.fillStyle = background;
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  const light = context.createRadialGradient(480, 65, 12, 480, 65, 470);
  light.addColorStop(0, "rgba(91, 174, 160, 0.19)");
  light.addColorStop(1, "rgba(20, 72, 81, 0)");
  context.fillStyle = light;
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  const deepHaze = context.createLinearGradient(0, 175, 0, GAME_HEIGHT);
  deepHaze.addColorStop(0, "rgba(15, 58, 68, 0)");
  deepHaze.addColorStop(0.58, "rgba(4, 28, 38, 0.2)");
  deepHaze.addColorStop(1, "rgba(2, 15, 23, 0.52)");
  context.fillStyle = deepHaze;
  context.fillRect(0, 175, GAME_WIDTH, GAME_HEIGHT - 175);
  drawLightRays();

  context.save();
  context.globalAlpha = 0.12;
  context.strokeStyle = "#a0c9b7";
  context.lineWidth = 1;
  for (let x = 0; x <= GAME_WIDTH; x += 48) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, GAME_HEIGHT);
    context.stroke();
  }
  for (let y = 0; y <= GAME_HEIGHT; y += 48) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(GAME_WIDTH, y);
    context.stroke();
  }
  context.restore();
}

function drawDistantSilhouettes() {
  context.save();
  context.fillStyle = "rgba(4, 24, 31, 0.48)";

  context.beginPath();
  context.moveTo(0, 386);
  context.lineTo(72, 348);
  context.lineTo(108, 367);
  context.lineTo(156, 330);
  context.lineTo(205, 376);
  context.lineTo(267, 358);
  context.lineTo(324, 399);
  context.lineTo(324, 475);
  context.lineTo(0, 475);
  context.closePath();
  context.fill();

  context.beginPath();
  context.moveTo(686, 402);
  context.lineTo(742, 366);
  context.lineTo(788, 383);
  context.lineTo(834, 342);
  context.lineTo(879, 370);
  context.lineTo(930, 350);
  context.lineTo(GAME_WIDTH, 376);
  context.lineTo(GAME_WIDTH, 478);
  context.lineTo(686, 478);
  context.closePath();
  context.fill();

  context.strokeStyle = "rgba(5, 25, 31, 0.55)";
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(208, 365);
  context.lineTo(208, 302);
  context.lineTo(224, 341);
  context.stroke();
  context.beginPath();
  context.moveTo(778, 377);
  context.lineTo(778, 318);
  context.lineTo(793, 358);
  context.stroke();
  context.restore();
}

function drawOceanEnvironment() {
  const floor = context.createLinearGradient(0, 420, 0, GAME_HEIGHT);
  floor.addColorStop(0, "rgba(19, 75, 74, 0)");
  floor.addColorStop(1, "rgba(5, 24, 28, 0.82)");
  context.fillStyle = floor;
  context.fillRect(0, 405, GAME_WIDTH, 135);

  context.save();
  context.strokeStyle = "rgba(94, 169, 153, 0.25)";
  context.lineWidth = 2;
  for (let wave = 0; wave < 3; wave += 1) {
    const y = 405 + wave * 28 + Math.sin(ambientTime * 0.8 + wave) * 4;
    context.beginPath();
    context.moveTo(0, y);
    context.bezierCurveTo(180, y - 17, 310, y + 15, 480, y);
    context.bezierCurveTo(650, y - 15, 790, y + 16, GAME_WIDTH, y - 2);
    context.stroke();
  }

  for (const particle of oceanParticles) {
    const travelRange = GAME_HEIGHT - particle.radius * 2;
    const y = particle.radius + (
      (particle.y - particle.radius - ambientTime * particle.speed % travelRange + travelRange) % travelRange
    );
    const x = particle.x + Math.sin(ambientTime * 0.32 + particle.phase) * particle.sway;
    context.globalAlpha = particle.opacity;
    context.fillStyle = "#b5d8c8";
    context.beginPath();
    context.arc(x, y, particle.radius, 0, Math.PI * 2);
    context.fill();
  }

  for (const bubble of bubbles) {
    const travel = (ambientTime * bubble.speed + bubble.phase) % (GAME_HEIGHT - bubble.radius * 2);
    const y = GAME_HEIGHT - bubble.radius - travel;
    const x = bubble.x + Math.sin(ambientTime * 0.55 + bubble.phase) * 5;
    context.globalAlpha = 0.42 + Math.sin(ambientTime * 0.7 + bubble.phase) * 0.12;
    context.strokeStyle = "#8fc7bd";
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, bubble.radius, 0, Math.PI * 2);
    context.stroke();

    context.globalAlpha = 0.35;
    context.fillStyle = "#d5eee0";
    context.beginPath();
    context.arc(x - bubble.radius * 0.28, y - bubble.radius * 0.3, Math.max(0.7, bubble.radius * 0.18), 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawSeafloor() {
  const floor = context.createLinearGradient(0, 468, 0, GAME_HEIGHT);
  floor.addColorStop(0, "rgba(10, 48, 48, 0.3)");
  floor.addColorStop(1, "rgba(3, 17, 21, 0.94)");
  context.fillStyle = floor;
  context.beginPath();
  context.moveTo(0, 494);
  context.bezierCurveTo(154, 471, 222, 512, 363, 493);
  context.bezierCurveTo(548, 470, 654, 513, 812, 487);
  context.bezierCurveTo(872, 480, 918, 491, GAME_WIDTH, 478);
  context.lineTo(GAME_WIDTH, GAME_HEIGHT);
  context.lineTo(0, GAME_HEIGHT);
  context.closePath();
  context.fill();

  const rocks = [
    [35, 505, 22, 10],
    [112, 512, 31, 14],
    [326, 511, 25, 12],
    [604, 508, 35, 15],
    [844, 509, 27, 12],
    [930, 500, 35, 16],
  ];
  context.fillStyle = "rgba(22, 57, 55, 0.72)";
  for (const [x, y, width, height] of rocks) {
    context.beginPath();
    context.ellipse(x, y, width, height, 0, Math.PI, Math.PI * 2);
    context.fill();
  }

  context.save();
  context.lineWidth = 2;
  context.lineCap = "round";
  for (const [x, y, height, phase] of [
    [71, 508, 26, 0.2],
    [258, 505, 34, 1.4],
    [512, 513, 23, 2.1],
    [742, 505, 32, 3.3],
    [886, 508, 27, 4.7],
  ]) {
    const sway = Math.sin(ambientTime * 0.6 + phase) * 7;
    context.strokeStyle = "rgba(54, 111, 87, 0.56)";
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + sway * 0.45, y - height * 0.48, x + sway, y - height);
    context.stroke();
  }
  context.restore();
}

function drawPlanisphere() {
  const centerX = GAME_WIDTH / 2;
  const centerY = GAME_HEIGHT / 2;
  const radius = 118;

  context.strokeStyle = "rgba(211, 183, 125, 0.75)";
  context.lineWidth = 2;
  context.beginPath();
  context.arc(centerX, centerY, radius, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(centerX, centerY, radius * 0.72, 0, Math.PI * 2);
  context.stroke();

  for (let point = 0; point < 8; point += 1) {
    const angle = (Math.PI * 2 * point) / 8 - Math.PI / 2;
    const x = centerX + Math.cos(angle) * radius;
    const y = centerY + Math.sin(angle) * radius;
    context.fillStyle = "#e0c58e";
    context.beginPath();
    context.arc(x, y, 3, 0, Math.PI * 2);
    context.fill();
  }

  context.textAlign = "center";
  context.fillStyle = "#f0dfb8";
  context.font = "600 12px system-ui, sans-serif";
  context.letterSpacing = "3px";
  context.fillText(scene.title, centerX, centerY - 5);
  context.fillStyle = "#9bb6a8";
  context.font = "14px Georgia, serif";
  context.letterSpacing = "0px";
  context.fillText(scene.subtitle, centerX, centerY + 22);
}

function renderGameObjects() {
  for (const object of gameObjects) {
    if (typeof object.draw === "function") {
      object.draw(context);
    }
  }
}

function update(deltaTime) {
  ambientTime += deltaTime;
  if (currentGameState !== GAME_STATES.PLAYING) {
    return;
  }

  simulationTime += deltaTime;
  for (const object of gameObjects) {
    if (typeof object.update === "function") {
      object.update(deltaTime);
    }
  }
}

function drawStateOverlay() {
  if (currentGameState !== GAME_STATES.PAUSED &&
      currentGameState !== GAME_STATES.GAME_OVER &&
      currentGameState !== GAME_STATES.VICTORY) {
    return;
  }

  const titleByState = {
    [GAME_STATES.PAUSED]: "VOYAGE PAUSED",
    [GAME_STATES.GAME_OVER]: "VOYAGE OVER",
    [GAME_STATES.VICTORY]: "CONSTELLATION REVEALED",
  };

  context.fillStyle = "rgba(3, 16, 22, 0.68)";
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  context.textAlign = "center";
  context.fillStyle = "#f1d99e";
  context.font = "600 26px Georgia, serif";
  context.letterSpacing = "2px";
  context.fillText(titleByState[currentGameState], GAME_WIDTH / 2, GAME_HEIGHT / 2 - 7);
  context.fillStyle = "#c2d2c8";
  context.font = "15px system-ui, sans-serif";
  context.letterSpacing = "0px";
  context.fillText(stateMessages[currentGameState], GAME_WIDTH / 2, GAME_HEIGHT / 2 + 25);
}

function render() {
  if (!context) {
    return;
  }

  clearCanvas();
  context.save();
  context.setTransform(drawingScale, 0, 0, drawingScale, drawingOffsetX, drawingOffsetY);
  drawBackground();
  drawDistantSilhouettes();
  drawOceanEnvironment();
  drawSeafloor();
  drawPlanisphere();
  renderGameObjects();
  drawStateOverlay();
  context.restore();
}

function synchronizeInterface() {
  if (mainMenu) {
    mainMenu.hidden = currentGameState !== GAME_STATES.MENU;
  }
  if (gameOverPanel) {
    gameOverPanel.hidden = currentGameState !== GAME_STATES.GAME_OVER;
  }
  if (victoryPanel) {
    victoryPanel.hidden = currentGameState !== GAME_STATES.VICTORY;
  }
  if (pauseButton) {
    const isPaused = currentGameState === GAME_STATES.PAUSED;
    pauseButton.textContent = isPaused ? "Resume" : "Pause";
    pauseButton.setAttribute("aria-label", isPaused ? "Resume game" : "Pause game");
    pauseButton.disabled = currentGameState !== GAME_STATES.PLAYING && !isPaused;
  }
  if (status) {
    status.textContent = stateMessages[currentGameState];
  }
  if (gameContainer) {
    gameContainer.dataset.gameState = currentGameState;
  }
}

function setGameState(nextState) {
  if (!Object.values(GAME_STATES).includes(nextState)) {
    throw new Error(`Unknown game state: ${nextState}`);
  }

  currentGameState = nextState;
  previousFrameTime = null;
  synchronizeInterface();
  render();
}

function startGame() {
  if (currentGameState === GAME_STATES.MENU) {
    setGameState(GAME_STATES.PLAYING);
  }
}

function pauseGame() {
  if (currentGameState === GAME_STATES.PLAYING) {
    setGameState(GAME_STATES.PAUSED);
  }
}

function resumeGame() {
  if (currentGameState === GAME_STATES.PAUSED) {
    setGameState(GAME_STATES.PLAYING);
  }
}

function resetGame() {
  simulationTime = 0;
  for (const object of gameObjects) {
    if (typeof object.reset === "function") {
      object.reset();
    }
  }

  const healthDisplay = document.getElementById("healthDisplay");
  const scoreDisplay = document.getElementById("scoreDisplay");
  const levelDisplay = document.getElementById("levelDisplay");
  const progressDisplay = document.getElementById("puzzleProgressDisplay");
  if (healthDisplay) healthDisplay.value = "100";
  if (scoreDisplay) scoreDisplay.value = "0";
  if (levelDisplay) levelDisplay.value = "1";
  if (progressDisplay) progressDisplay.value = "0%";
}

function restartGame() {
  resetGame();
  setGameState(GAME_STATES.PLAYING);
}

function showGameOver() {
  setGameState(GAME_STATES.GAME_OVER);
}

function showVictory() {
  setGameState(GAME_STATES.VICTORY);
}

function resizeCanvas() {
  if (!context) {
    return;
  }

  const bounds = canvas.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) {
    return;
  }

  const pixelRatio = window.devicePixelRatio || 1;
  const pixelWidth = Math.max(1, Math.round(bounds.width * pixelRatio));
  const pixelHeight = Math.max(1, Math.round(bounds.height * pixelRatio));
  if (pixelWidth === canvas.width && pixelHeight === canvas.height) {
    return;
  }

  if (pixelWidth !== canvas.width) {
    canvas.width = pixelWidth;
  }
  if (pixelHeight !== canvas.height) {
    canvas.height = pixelHeight;
  }

  drawingScale = Math.min(pixelWidth / GAME_WIDTH, pixelHeight / GAME_HEIGHT);
  drawingOffsetX = (pixelWidth - GAME_WIDTH * drawingScale) / 2;
  drawingOffsetY = (pixelHeight - GAME_HEIGHT * drawingScale) / 2;
  render();
}

function gameLoop(timestamp) {
  const deltaTime = previousFrameTime === null
    ? 0
    : Math.min((timestamp - previousFrameTime) / 1000, MAX_DELTA_TIME);
  previousFrameTime = timestamp;

  update(deltaTime);
  render();
  animationFrameId = window.requestAnimationFrame(gameLoop);
}

function startGameLoop() {
  if (animationFrameId !== null) {
    return;
  }

  animationFrameId = window.requestAnimationFrame(gameLoop);
}

function handleVisibilityChange() {
  previousFrameTime = null;
  if (document.hidden && currentGameState === GAME_STATES.PLAYING) {
    resumeAfterVisibility = true;
    pauseGame();
    return;
  }

  if (!document.hidden && resumeAfterVisibility) {
    resumeAfterVisibility = false;
    resumeGame();
  }
}

function initializeGame() {
  if (engineInitialized) {
    return;
  }
  engineInitialized = true;

  if (!(canvas instanceof HTMLCanvasElement)) {
    console.error('Canvas initialization failed: element "#gameCanvas" was not found.');
    showCanvasFallback("The game canvas could not be found. Please reload the page.");
    return;
  }

  context = canvas.getContext("2d");
  if (!context) {
    console.error("Canvas initialization failed: a 2D rendering context is unavailable.");
    showCanvasFallback("Canvas rendering is unavailable in this browser.");
    if (status) {
      status.textContent = "Canvas rendering is unavailable in this browser.";
    }
    return;
  }

  document.getElementById("playGameButton").addEventListener("click", startGame);
  pauseButton.addEventListener("click", () => {
    if (currentGameState === GAME_STATES.PLAYING) {
      pauseGame();
    } else {
      resumeGame();
    }
  });
  document.getElementById("restartButton").addEventListener("click", restartGame);
  document.getElementById("playAgainButton").addEventListener("click", restartGame);
  window.addEventListener("resize", resizeCanvas);
  document.addEventListener("visibilitychange", handleVisibilityChange);

  resizeCanvas();
  synchronizeInterface();
  render();
  startGameLoop();
}

window.SunkenGalleonGame = Object.freeze({
  states: GAME_STATES,
  get state() {
    return currentGameState;
  },
  get elapsedSeconds() {
    return simulationTime;
  },
  get ambientSeconds() {
    return ambientTime;
  },
  start: startGame,
  pause: pauseGame,
  resume: resumeGame,
  restart: restartGame,
  showGameOver,
  showVictory,
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeGame, { once: true });
} else {
  initializeGame();
}
