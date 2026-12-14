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

let currentGameState = GAME_STATES.MENU;
let context = null;
let simulationTime = 0;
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
    const y = 435 + wave * 30 + Math.sin(simulationTime * 0.8 + wave) * 4;
    context.beginPath();
    context.moveTo(0, y);
    context.bezierCurveTo(180, y - 17, 310, y + 15, 480, y);
    context.bezierCurveTo(650, y - 15, 790, y + 16, GAME_WIDTH, y - 2);
    context.stroke();
  }

  const bubbles = [
    [104, 120, 3, 10],
    [824, 153, 4, 8],
    [770, 337, 2, 12],
    [169, 365, 2, 9],
    [705, 91, 2, 7],
    [280, 272, 3, 11],
  ];
  for (const [x, baseY, radius, speed] of bubbles) {
    const y = (baseY - (simulationTime * speed) % GAME_HEIGHT + GAME_HEIGHT) % GAME_HEIGHT;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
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
  drawOceanEnvironment();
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
