"use strict";

const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const status = document.querySelector("#game-status");

const scene = {
  title: "THE DECKS BELOW",
  subtitle: "A new voyage begins",
};

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;

  canvas.width = Math.round(bounds.width * pixelRatio);
  canvas.height = Math.round(bounds.height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawScene(bounds.width, bounds.height);
}

function drawScene(width, height) {
  const background = context.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, "#102e35");
  background.addColorStop(1, "#07171e");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  context.save();
  context.globalAlpha = 0.16;
  context.strokeStyle = "#b3a06f";
  context.lineWidth = 1;
  for (let x = 0; x < width; x += 48) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 0; y < height; y += 48) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.restore();

  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * 0.22;

  context.strokeStyle = "rgba(211, 183, 125, 0.68)";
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

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
status.textContent = "The galleon awaits, navigator.";
