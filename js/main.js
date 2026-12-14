"use strict";

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;
const canvas = document.getElementById("gameCanvas");
const status = document.getElementById("game-status");
const scene = {
  title: "THE DECKS BELOW",
  subtitle: "A new voyage begins",
};
const gameObjects = [];

function showCanvasFallback(message) {
  const container = canvas ? canvas.parentElement : document.getElementById("gameContainer");
  if (!container || container.querySelector(".canvas-error")) {
    return;
  }

  const fallback = document.createElement("p");
  fallback.className = "canvas-error";
  fallback.setAttribute("role", "alert");
  fallback.textContent = message;
  container.appendChild(fallback);
}

function clearCanvas(renderContext, targetCanvas) {
  renderContext.save();
  renderContext.setTransform(1, 0, 0, 1, 0, 0);
  renderContext.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  renderContext.restore();
}

function drawBackground(renderContext) {
  const background = renderContext.createLinearGradient(0, 0, 0, GAME_HEIGHT);
  background.addColorStop(0, "#103a43");
  background.addColorStop(0.52, "#092630");
  background.addColorStop(1, "#04151e");
  renderContext.fillStyle = background;
  renderContext.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  const light = renderContext.createRadialGradient(480, 65, 12, 480, 65, 470);
  light.addColorStop(0, "rgba(91, 174, 160, 0.19)");
  light.addColorStop(1, "rgba(20, 72, 81, 0)");
  renderContext.fillStyle = light;
  renderContext.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  renderContext.save();
  renderContext.globalAlpha = 0.12;
  renderContext.strokeStyle = "#a0c9b7";
  renderContext.lineWidth = 1;
  for (let x = 0; x <= GAME_WIDTH; x += 48) {
    renderContext.beginPath();
    renderContext.moveTo(x, 0);
    renderContext.lineTo(x, GAME_HEIGHT);
    renderContext.stroke();
  }
  for (let y = 0; y <= GAME_HEIGHT; y += 48) {
    renderContext.beginPath();
    renderContext.moveTo(0, y);
    renderContext.lineTo(GAME_WIDTH, y);
    renderContext.stroke();
  }
  renderContext.restore();
}

function drawOceanEnvironment(renderContext) {
  const floor = renderContext.createLinearGradient(0, 420, 0, GAME_HEIGHT);
  floor.addColorStop(0, "rgba(19, 75, 74, 0)");
  floor.addColorStop(1, "rgba(5, 24, 28, 0.82)");
  renderContext.fillStyle = floor;
  renderContext.fillRect(0, 405, GAME_WIDTH, 135);

  renderContext.save();
  renderContext.strokeStyle = "rgba(94, 169, 153, 0.25)";
  renderContext.lineWidth = 2;
  for (let wave = 0; wave < 3; wave += 1) {
    const y = 435 + wave * 30;
    renderContext.beginPath();
    renderContext.moveTo(0, y);
    renderContext.bezierCurveTo(180, y - 17, 310, y + 15, 480, y);
    renderContext.bezierCurveTo(650, y - 15, 790, y + 16, GAME_WIDTH, y - 2);
    renderContext.stroke();
  }

  const bubbles = [
    [104, 120, 3],
    [824, 153, 4],
    [770, 337, 2],
    [169, 365, 2],
    [705, 91, 2],
    [280, 272, 3],
  ];
  for (const [x, y, radius] of bubbles) {
    renderContext.beginPath();
    renderContext.arc(x, y, radius, 0, Math.PI * 2);
    renderContext.stroke();
  }
  renderContext.restore();
}

function drawPlanisphere(renderContext) {
  const centerX = GAME_WIDTH / 2;
  const centerY = GAME_HEIGHT / 2;
  const radius = 118;

  renderContext.strokeStyle = "rgba(211, 183, 125, 0.75)";
  renderContext.lineWidth = 2;
  renderContext.beginPath();
  renderContext.arc(centerX, centerY, radius, 0, Math.PI * 2);
  renderContext.stroke();
  renderContext.beginPath();
  renderContext.arc(centerX, centerY, radius * 0.72, 0, Math.PI * 2);
  renderContext.stroke();

  for (let point = 0; point < 8; point += 1) {
    const angle = (Math.PI * 2 * point) / 8 - Math.PI / 2;
    const x = centerX + Math.cos(angle) * radius;
    const y = centerY + Math.sin(angle) * radius;
    renderContext.fillStyle = "#e0c58e";
    renderContext.beginPath();
    renderContext.arc(x, y, 3, 0, Math.PI * 2);
    renderContext.fill();
  }

  renderContext.textAlign = "center";
  renderContext.fillStyle = "#f0dfb8";
  renderContext.font = "600 12px system-ui, sans-serif";
  renderContext.letterSpacing = "3px";
  renderContext.fillText(scene.title, centerX, centerY - 5);
  renderContext.fillStyle = "#9bb6a8";
  renderContext.font = "14px Georgia, serif";
  renderContext.letterSpacing = "0px";
  renderContext.fillText(scene.subtitle, centerX, centerY + 22);
}

function renderGameObjects(renderContext, objects) {
  for (const object of objects) {
    if (typeof object.draw === "function") {
      object.draw(renderContext);
    }
  }
}

function drawScene(renderContext) {
  drawBackground(renderContext);
  drawOceanEnvironment(renderContext);
  drawPlanisphere(renderContext);
  renderGameObjects(renderContext, gameObjects);
}

function initializeCanvas() {
  if (!(canvas instanceof HTMLCanvasElement)) {
    console.error('Canvas initialization failed: element "#gameCanvas" was not found.');
    showCanvasFallback("The game canvas could not be found. Please reload the page.");
    return;
  }

  const renderContext = canvas.getContext("2d");
  if (!renderContext) {
    console.error("Canvas initialization failed: a 2D rendering context is unavailable.");
    showCanvasFallback("Canvas rendering is unavailable in this browser.");
    if (status) {
      status.textContent = "Canvas rendering is unavailable in this browser.";
    }
    return;
  }

  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let hasRendered = false;

  function renderFrame() {
    clearCanvas(renderContext, canvas);
    renderContext.save();
    renderContext.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    drawScene(renderContext);
    renderContext.restore();
    hasRendered = true;
  }

  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      return;
    }

    const pixelRatio = window.devicePixelRatio || 1;
    const pixelWidth = Math.max(1, Math.round(bounds.width * pixelRatio));
    const pixelHeight = Math.max(1, Math.round(bounds.height * pixelRatio));

    if (hasRendered && pixelWidth === canvas.width && pixelHeight === canvas.height) {
      return;
    }

    if (pixelWidth !== canvas.width) {
      canvas.width = pixelWidth;
    }
    if (pixelHeight !== canvas.height) {
      canvas.height = pixelHeight;
    }

    scale = Math.min(pixelWidth / GAME_WIDTH, pixelHeight / GAME_HEIGHT);
    offsetX = (pixelWidth - GAME_WIDTH * scale) / 2;
    offsetY = (pixelHeight - GAME_HEIGHT * scale) / 2;
    renderFrame();
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  if (status) {
    status.textContent = "The galleon awaits, navigator.";
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeCanvas, { once: true });
} else {
  initializeCanvas();
}
