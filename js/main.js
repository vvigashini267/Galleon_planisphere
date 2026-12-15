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
const pressedKeys = new Set();
const movementKeys = new Set([
  "w", "a", "s", "d",
  "arrowup", "arrowleft", "arrowdown", "arrowright",
]);
const walkableDecks = [
  [[187, 259], [780, 259], [764, 294], [205, 294]],
  [[332, 307], [642, 307], [615, 400], [356, 400]],
  [[566, 286], [646, 286], [636, 339], [555, 339]],
];
const solidObstacles = [
  // Upper-deck barrels and crate
  { left: 223, top: 263, right: 253, bottom: 286 },
  { left: 271, top: 269, right: 293, bottom: 290 },
  { left: 543, top: 269, right: 565, bottom: 286 },
  // Mast bases and cabin walls/door
  { left: 322, top: 260, right: 342, bottom: 276 },
  { left: 468, top: 260, right: 492, bottom: 276 },
  { left: 625, top: 201, right: 775, bottom: 266 },
  { left: 645, top: 266, right: 775, bottom: 271 },
  { left: 748, top: 271, right: 775, bottom: 276 },
  { left: 636, top: 246, right: 659, bottom: 283 },
  // The upper-deck beam leaves a clear opening where the stairs descend.
  { left: 333, top: 304, right: 608, bottom: 314 },
  { left: 638, top: 304, right: 641, bottom: 314 },
  // Lower-hold support posts and crate
  { left: 367, top: 381, right: 379, bottom: 390 },
  { left: 590, top: 381, right: 602, bottom: 390 },
  { left: 384, top: 364, right: 407, bottom: 387 },
];
const interactiveObjects = [
  {
    id: "ancient-control-panel",
    label: "Ancient Control Panel",
    x: 432,
    y: 281,
    range: 42,
    message: "The ancient control panel hums softly. Its symbols are waiting to be aligned.",
  },
  {
    id: "star-wheel",
    label: "Star-Wheel Mechanism",
    x: 330,
    y: 275,
    range: 42,
    message: "The star-wheel turns a fraction, but its celestial lock still holds.",
  },
  {
    id: "planisphere",
    label: "Planisphere Device",
    x: 587,
    y: 359,
    range: 44,
    message: "The planisphere glows with unfinished constellations.",
  },
  {
    id: "treasure-chest",
    label: "Locked Treasure Chest",
    x: 396,
    y: 375,
    range: 40,
    message: "The treasure chest is locked tight. It may need a key or a clever solution.",
  },
  {
    id: "ship-control-lever",
    label: "Ship Control Lever",
    x: 580,
    y: 284,
    range: 40,
    message: "The ship's control lever is jammed by the shifting ballast.",
  },
];
const starWheel = {
  type: "star-wheel",
  open: false,
  selectedRing: 0,
  draggingRing: null,
  draggingPointerId: null,
  lastPointerAngle: null,
  rotationFlashTime: 0,
  rotationFlashDirection: 1,
  rings: [
    { name: "Outer Ring", radius: 138, angle: 0, targetAngle: 0, markings: 12, symbolSize: 8 },
    { name: "Middle Ring", radius: 100, angle: 0, targetAngle: 0, markings: 10, symbolSize: 7 },
    { name: "Inner Ring", radius: 62, angle: 0, targetAngle: 0, markings: 8, symbolSize: 6 },
  ],
};
const planispherePuzzle = {
  type: "planisphere",
  open: false,
  selectedRing: 0,
  draggingRing: null,
  draggingPointerId: null,
  lastPointerAngle: null,
  rotationFlashTime: 0,
  rotationFlashDirection: 1,
  rings: [
    {
      name: "Zodiac Ring",
      radius: 138,
      angle: 0,
      targetAngle: 0,
      markings: 12,
      glyphs: ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"],
    },
    { name: "Ecliptic Ring", radius: 100, angle: 0, targetAngle: 0, markings: 10, symbolSize: 7 },
    { name: "Declination Ring", radius: 62, angle: 0, targetAngle: 0, markings: 8, symbolSize: 6 },
  ],
};
const CELESTIAL_PUZZLE_CENTER = Object.freeze({ x: 455, y: 275 });
const player = {
  x: 614,
  y: 293,
  spawnX: 614,
  spawnY: 293,
  width: 36,
  height: 58,
  collisionRadius: 12,
  // The foot-level box avoids treating background rigging as a deck obstacle.
  collisionBox: { width: 20, height: 16 },
  velocityX: 0,
  velocityY: 0,
  speed: 120,
  facing: 1,
  moving: false,
  animationMode: "idle",
  animationWeights: { idle: 1, walk: 0, swim: 0 },
  animationTarget: { idle: 1, walk: 0, swim: 0 },
  animationDirectionX: 0,
  animationDirectionY: 0,
  animationTime: 0,
  animationPhase: 0.8,
  updateAmbient(deltaTime) {
    if (currentGameState === GAME_STATES.PAUSED) {
      return;
    }

    this.animationTime += deltaTime;
    const blend = 1 - Math.exp(-deltaTime * 9);
    for (const mode of ["idle", "walk", "swim"]) {
      this.animationWeights[mode] +=
        (this.animationTarget[mode] - this.animationWeights[mode]) * blend;
    }
  },
  update(deltaTime) {
    const horizontal = Number(pressedKeys.has("d") || pressedKeys.has("arrowright")) -
      Number(pressedKeys.has("a") || pressedKeys.has("arrowleft"));
    const vertical = Number(pressedKeys.has("s") || pressedKeys.has("arrowdown")) -
      Number(pressedKeys.has("w") || pressedKeys.has("arrowup"));
    const magnitude = Math.hypot(horizontal, vertical);
    this.velocityX = magnitude ? (horizontal / magnitude) * this.speed : 0;
    this.velocityY = magnitude ? (vertical / magnitude) * this.speed : 0;
    if (!magnitude) {
      this.moving = false;
      this.animationDirectionX = 0;
      this.animationDirectionY = 0;
      this.animationMode = "idle";
      this.animationTarget.idle = 1;
      this.animationTarget.walk = 0;
      this.animationTarget.swim = 0;
      return;
    }

    const previousX = this.x;
    const previousY = this.y;
    const stepX = this.velocityX * deltaTime;
    const stepY = this.velocityY * deltaTime;
    movePlayerAxis(this, "x", stepX);
    movePlayerAxis(this, "y", stepY);

    const movedX = this.x - previousX;
    const movedY = this.y - previousY;
    const movedDistance = Math.hypot(movedX, movedY);
    this.moving = movedDistance > 0.001;
    this.animationDirectionX = this.moving ? movedX / movedDistance : 0;
    this.animationDirectionY = this.moving ? movedY / movedDistance : 0;

    if (!this.moving) {
      this.animationMode = "idle";
      this.animationTarget.idle = 1;
      this.animationTarget.walk = 0;
      this.animationTarget.swim = 0;
      return;
    }

    if (movedX !== 0) {
      this.facing = Math.sign(movedX);
    }
    const axisDistance = Math.abs(movedX) + Math.abs(movedY);
    this.animationTarget.idle = 0;
    this.animationTarget.walk = Math.abs(movedX) / axisDistance;
    this.animationTarget.swim = Math.abs(movedY) / axisDistance;
    this.animationMode = this.animationTarget.swim > this.animationTarget.walk ? "swim" : "walk";
  },
  reset() {
    this.x = this.spawnX;
    this.y = this.spawnY;
    this.velocityX = 0;
    this.velocityY = 0;
    this.facing = 1;
    this.moving = false;
    this.animationMode = "idle";
    this.animationWeights.idle = 1;
    this.animationWeights.walk = 0;
    this.animationWeights.swim = 0;
    this.animationTarget.idle = 1;
    this.animationTarget.walk = 0;
    this.animationTarget.swim = 0;
    this.animationDirectionX = 0;
    this.animationDirectionY = 0;
    this.animationTime = 0;
  },
  draw(target) {
    drawExplorerCharacter(target, this);
  },
};
gameObjects.push(player);
const lightRays = [
  { x: 54, drift: 92, topWidth: 12, bottomWidth: 132, depth: 0.76, phase: 0.4, opacity: 0.8 },
  { x: 208, drift: -66, topWidth: 18, bottomWidth: 118, depth: 0.68, phase: 1.8, opacity: 0.55 },
  { x: 405, drift: 34, topWidth: 15, bottomWidth: 154, depth: 0.82, phase: 2.7, opacity: 0.66 },
  { x: 642, drift: -58, topWidth: 20, bottomWidth: 142, depth: 0.72, phase: 3.9, opacity: 0.58 },
  { x: 825, drift: 42, topWidth: 14, bottomWidth: 126, depth: 0.8, phase: 5.2, opacity: 0.7 },
];
const ENVIRONMENT_LIMITS = Object.freeze({
  dust: 48,
  lightMotes: 12,
  bubbles: 24,
  debris: 8,
  initialBubbles: 12,
});
const environment = {
  dust: [],
  lightMotes: [],
  bubbles: [],
  debris: [],
  emitters: [
    { x: 226, y: 418, interval: 1.25, timer: 0.15, foreground: true },
    { x: 753, y: 409, interval: 1.6, timer: 0.7, foreground: false },
    { x: 510, y: 436, interval: 1.45, timer: 0.35, foreground: true },
  ],
  currentX: 0,
  initialized: false,
};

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
let nearbyInteractable = null;
let interactionFeedbackText = "";
let interactionFeedbackTime = 0;
let interactionKeyDown = false;

const stateMessages = {
  [GAME_STATES.MENU]: "The galleon awaits, navigator.",
  [GAME_STATES.PLAYING]: "The voyage begins. Explore the decks, navigator.",
  [GAME_STATES.PAUSED]: "Voyage paused. Resume when you are ready.",
  [GAME_STATES.GAME_OVER]: "Your voyage has ended. Regroup and try again.",
  [GAME_STATES.VICTORY]: "The portal is open. The galleon has yielded its secret.",
};

function randomBetween(minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function wrapPosition(value, minimum, maximum) {
  const range = maximum - minimum;
  return ((value - minimum) % range + range) % range + minimum;
}

function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let current = 0, previous = polygon.length - 1; current < polygon.length; previous = current, current += 1) {
    const [currentX, currentY] = polygon[current];
    const [previousX, previousY] = polygon[previous];
    const crosses = (currentY > y) !== (previousY > y) &&
      x < ((previousX - currentX) * (y - currentY)) / (previousY - currentY) + currentX;
    if (crosses) {
      inside = !inside;
    }
  }
  return inside;
}

function getPlayerCollisionBounds(x, y) {
  const halfWidth = player.collisionBox.width / 2;
  return {
    left: x - halfWidth,
    top: y - player.collisionBox.height,
    right: x + halfWidth,
    bottom: y,
  };
}

function rectanglesOverlap(first, second) {
  return first.left < second.right &&
    first.right > second.left &&
    first.top < second.bottom &&
    first.bottom > second.top;
}

function isPlayerPositionWalkable(x, y) {
  const bounds = getPlayerCollisionBounds(x, y);
  if (bounds.left < 0 || bounds.right > GAME_WIDTH ||
      bounds.top < 0 || bounds.bottom > GAME_HEIGHT) {
    return false;
  }

  const footOffset = player.collisionBox.width / 2;
  return [x - footOffset, x + footOffset].every(footX =>
    walkableDecks.some(deck => pointInPolygon(footX, y, deck))
  );
}

function canPlayerOccupyPosition(x, y) {
  if (!isPlayerPositionWalkable(x, y)) {
    return false;
  }

  const bounds = getPlayerCollisionBounds(x, y);
  return !solidObstacles.some(obstacle => rectanglesOverlap(bounds, obstacle));
}

function movePlayerAxis(actor, axis, distance) {
  const steps = Math.ceil(Math.abs(distance));
  if (steps === 0) {
    return;
  }

  const step = distance / steps;
  for (let index = 0; index < steps; index += 1) {
    const nextX = actor.x + (axis === "x" ? step : 0);
    const nextY = actor.y + (axis === "y" ? step : 0);
    if (!canPlayerOccupyPosition(nextX, nextY)) {
      break;
    }
    actor.x = nextX;
    actor.y = nextY;
  }
}

function findNearbyInteractiveObject() {
  let closestObject = null;
  let closestDistance = Infinity;
  for (const object of interactiveObjects) {
    const distance = Math.hypot(player.x - object.x, player.y - object.y);
    if (distance <= object.range && distance < closestDistance) {
      closestObject = object;
      closestDistance = distance;
    }
  }
  return closestObject;
}

function getOpenCelestialPuzzle() {
  if (starWheel.open) {
    return starWheel;
  }
  return planispherePuzzle.open ? planispherePuzzle : null;
}

function isCelestialPuzzleOpen() {
  return getOpenCelestialPuzzle() !== null;
}

function refreshInteractionStatus() {
  if (!status || currentGameState !== GAME_STATES.PLAYING) {
    return;
  }
  const puzzle = getOpenCelestialPuzzle();
  if (puzzle) {
    const rotationStatus = puzzle.rotationFlashTime > 0
      ? ` Rotating ${puzzle.rotationFlashDirection > 0 ? "clockwise" : "counterclockwise"}.`
      : "";
    const closeInstructions = puzzle === planispherePuzzle
      ? "Escape closes."
      : "E or Esc closes.";
    status.textContent =
      `${puzzle === planispherePuzzle ? "Planisphere" : "Star-Wheel"}: ` +
      `${puzzle.rings[puzzle.selectedRing].name} selected. ` +
      `Up/Down select; Left/Right rotate; ${closeInstructions}${rotationStatus}`;
  } else if (interactionFeedbackTime > 0) {
    status.textContent = interactionFeedbackText;
  } else if (nearbyInteractable) {
    status.textContent = `Press E to Interact: ${nearbyInteractable.label}`;
  } else {
    status.textContent = stateMessages[GAME_STATES.PLAYING];
  }
}

function updateInteractionSystem(deltaTime) {
  if (currentGameState !== GAME_STATES.PLAYING) {
    nearbyInteractable = null;
    return;
  }
  if (isCelestialPuzzleOpen()) {
    refreshInteractionStatus();
    return;
  }

  const previousObjectId = nearbyInteractable ? nearbyInteractable.id : null;
  const nextInteractable = findNearbyInteractiveObject();
  const nextObjectId = nextInteractable ? nextInteractable.id : null;
  if (nextObjectId !== previousObjectId) {
    interactionFeedbackText = "";
    interactionFeedbackTime = 0;
  }
  nearbyInteractable = nextInteractable;
  interactionFeedbackTime = Math.max(0, interactionFeedbackTime - deltaTime);
  if (interactionFeedbackTime === 0) {
    interactionFeedbackText = "";
  }
  refreshInteractionStatus();
}

function interactWithNearbyObject() {
  if (currentGameState !== GAME_STATES.PLAYING || isCelestialPuzzleOpen()) {
    return;
  }

  nearbyInteractable = findNearbyInteractiveObject();
  if (!nearbyInteractable) {
    return;
  }

  if (nearbyInteractable.id === "star-wheel") {
    openStarWheel();
    return;
  }
  if (nearbyInteractable.id === "planisphere") {
    openPlanisphere();
    return;
  }

  interactionFeedbackText = nearbyInteractable.message;
  interactionFeedbackTime = 3;
  refreshInteractionStatus();
  render();
}

function updateCelestialPuzzle(puzzle, deltaTime) {
  if (!puzzle.open) {
    return;
  }

  puzzle.rotationFlashTime = Math.max(0, puzzle.rotationFlashTime - deltaTime);
  const blend = 1 - Math.exp(-deltaTime * 12);
  for (const ring of puzzle.rings) {
    ring.angle += (ring.targetAngle - ring.angle) * blend;
    if (Math.abs(ring.targetAngle - ring.angle) < 0.001) {
      ring.angle = ring.targetAngle;
    }
  }
}

function openCelestialPuzzle(puzzle) {
  starWheel.open = puzzle === starWheel;
  planispherePuzzle.open = puzzle === planispherePuzzle;
  const interactionKeyWasPressed = interactionKeyDown;
  clearMovementInput();
  interactionKeyDown = interactionKeyWasPressed;
  canvas.style.touchAction = "none";
  canvas.style.cursor = "default";
  interactionFeedbackText = "";
  interactionFeedbackTime = 0;
  refreshInteractionStatus();
  render();
}

function openStarWheel() {
  openCelestialPuzzle(starWheel);
}

function openPlanisphere() {
  openCelestialPuzzle(planispherePuzzle);
}

function closeCelestialPuzzle(puzzle) {
  puzzle.open = false;
  puzzle.draggingRing = null;
  puzzle.draggingPointerId = null;
  puzzle.lastPointerAngle = null;
  puzzle.rotationFlashTime = 0;
  canvas.style.cursor = "";
  canvas.style.touchAction = "";
  interactionFeedbackText = puzzle === planispherePuzzle
    ? "The planisphere's rings settle against the fixed pole-star marker."
    : "The star-wheel settles into place.";
  interactionFeedbackTime = 1.5;
  nearbyInteractable = findNearbyInteractiveObject();
  refreshInteractionStatus();
  render();
}

function resetCelestialPuzzle(puzzle) {
  puzzle.open = false;
  puzzle.selectedRing = 0;
  puzzle.draggingRing = null;
  puzzle.draggingPointerId = null;
  puzzle.lastPointerAngle = null;
  puzzle.rotationFlashTime = 0;
  puzzle.rotationFlashDirection = 1;
  for (const ring of puzzle.rings) {
    ring.angle = 0;
    ring.targetAngle = 0;
  }
}

function resetStarWheel() {
  resetCelestialPuzzle(starWheel);
}

function rotateCelestialRing(puzzle, ringIndex, angleDelta) {
  if (!puzzle.rings[ringIndex] || angleDelta === 0) {
    return;
  }
  puzzle.rings[ringIndex].targetAngle += angleDelta;
  puzzle.rotationFlashTime = 0.32;
  puzzle.rotationFlashDirection = Math.sign(angleDelta);
}

function getStarWheelPointerPosition(event) {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) {
    return null;
  }
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * GAME_WIDTH,
    y: ((event.clientY - bounds.top) / bounds.height) * GAME_HEIGHT,
  };
}

function findPuzzleRingAtPoint(x, y, puzzle) {
  const distance = Math.hypot(
    x - CELESTIAL_PUZZLE_CENTER.x,
    y - CELESTIAL_PUZZLE_CENTER.y
  );
  let closestRing = null;
  let closestDifference = Infinity;

  puzzle.rings.forEach((ring, index) => {
    const halfWidth = index === 0 ? 10 : 9;
    const difference = Math.abs(distance - ring.radius);
    if (difference <= halfWidth + 4 && difference < closestDifference) {
      closestRing = index;
      closestDifference = difference;
    }
  });
  return closestRing;
}

function handlePuzzlePointerDown(event) {
  const puzzle = getOpenCelestialPuzzle();
  if (!puzzle || event.button !== 0) {
    return;
  }
  const point = getStarWheelPointerPosition(event);
  if (!point) {
    return;
  }

  const ringIndex = findPuzzleRingAtPoint(point.x, point.y, puzzle);
  if (ringIndex === null) {
    puzzle.draggingRing = null;
    puzzle.draggingPointerId = null;
    puzzle.lastPointerAngle = null;
    canvas.style.cursor = "default";
    return;
  }

  event.preventDefault();
  puzzle.selectedRing = ringIndex;
  puzzle.draggingRing = ringIndex;
  puzzle.draggingPointerId = event.pointerId;
  puzzle.lastPointerAngle = Math.atan2(
    point.y - CELESTIAL_PUZZLE_CENTER.y,
    point.x - CELESTIAL_PUZZLE_CENTER.x
  );
  canvas.style.cursor = "grabbing";
  if (canvas.setPointerCapture) {
    canvas.setPointerCapture(event.pointerId);
  }
  refreshInteractionStatus();
  render();
}

function handlePuzzlePointerMove(event) {
  const puzzle = getOpenCelestialPuzzle();
  if (!puzzle) {
    return;
  }
  const point = getStarWheelPointerPosition(event);
  if (!point) {
    return;
  }

  if (puzzle.draggingRing !== null &&
      puzzle.draggingPointerId === event.pointerId) {
    event.preventDefault();
    const angle = Math.atan2(
      point.y - CELESTIAL_PUZZLE_CENTER.y,
      point.x - CELESTIAL_PUZZLE_CENTER.x
    );
    let angleDelta = angle - puzzle.lastPointerAngle;
    if (angleDelta > Math.PI) {
      angleDelta -= Math.PI * 2;
    } else if (angleDelta < -Math.PI) {
      angleDelta += Math.PI * 2;
    }
    rotateCelestialRing(puzzle, puzzle.draggingRing, angleDelta);
    puzzle.lastPointerAngle = angle;
    refreshInteractionStatus();
    return;
  }

  canvas.style.cursor = findPuzzleRingAtPoint(point.x, point.y, puzzle) === null
    ? "default"
    : "pointer";
}

function handlePuzzlePointerUp(event) {
  const puzzle = getOpenCelestialPuzzle();
  if (!puzzle || puzzle.draggingPointerId !== event.pointerId) {
    return;
  }
  puzzle.draggingRing = null;
  puzzle.draggingPointerId = null;
  puzzle.lastPointerAngle = null;
  const point = getStarWheelPointerPosition(event);
  canvas.style.cursor = point && findPuzzleRingAtPoint(point.x, point.y, puzzle) !== null
    ? "pointer"
    : "default";
}

function handleCelestialPuzzleKeyDown(event) {
  const puzzle = getOpenCelestialPuzzle();
  if (!puzzle) {
    return;
  }
  const key = event.key.toLowerCase();
  if (key.startsWith("arrow") || key === " ") {
    event.preventDefault();
  }
  if (event.repeat && key !== "escape") {
    return;
  }

  if (key === "escape") {
    closeCelestialPuzzle(puzzle);
    return;
  }
  if (key === "e") {
    if (puzzle === starWheel && !interactionKeyDown) {
      interactionKeyDown = true;
      closeCelestialPuzzle(puzzle);
    }
    return;
  }

  if (key === "arrowup" || key === "w") {
    puzzle.selectedRing =
      (puzzle.selectedRing + puzzle.rings.length - 1) % puzzle.rings.length;
  } else if (key === "arrowdown" || key === "s") {
    puzzle.selectedRing = (puzzle.selectedRing + 1) % puzzle.rings.length;
  } else if (key === "arrowleft" || key === "a") {
    rotateCelestialRing(puzzle, puzzle.selectedRing, -Math.PI / 4);
  } else if (key === "arrowright" || key === "d") {
    rotateCelestialRing(puzzle, puzzle.selectedRing, Math.PI / 4);
  } else {
    return;
  }

  refreshInteractionStatus();
  render();
}

function createDustParticle() {
  return {
    x: randomBetween(4, GAME_WIDTH - 4),
    y: randomBetween(4, GAME_HEIGHT - 4),
    radius: randomBetween(0.65, 1.65),
    driftX: randomBetween(-3, 3),
    driftY: randomBetween(-2.2, 1.2),
    sway: randomBetween(1.5, 5),
    phase: randomBetween(0, Math.PI * 2),
    alpha: randomBetween(0.12, 0.3),
    foreground: Math.random() < 0.34,
  };
}

function createLightMote() {
  return {
    x: randomBetween(12, GAME_WIDTH - 12),
    y: randomBetween(12, GAME_HEIGHT - 12),
    radius: randomBetween(1.1, 2.2),
    speedX: randomBetween(-4, 4),
    speedY: randomBetween(-3, 2),
    phase: randomBetween(0, Math.PI * 2),
    twinkleSpeed: randomBetween(0.6, 1.5),
    foreground: Math.random() < 0.5,
  };
}

function resetBubble(bubble, emitter = null, randomStart = false) {
  bubble.active = true;
  bubble.radius = randomBetween(1.6, 5.8);
  bubble.sourceX = emitter ? emitter.x : null;
  bubble.sourceY = emitter ? emitter.y : null;
  bubble.foreground = emitter ? emitter.foreground : Math.random() < 0.38;
  bubble.x = emitter
    ? wrapPosition(emitter.x + randomBetween(-8, 8), bubble.radius, GAME_WIDTH - bubble.radius)
    : randomBetween(bubble.radius, GAME_WIDTH - bubble.radius);
  bubble.y = randomStart
    ? randomBetween(bubble.radius, GAME_HEIGHT - bubble.radius)
    : emitter
      ? wrapPosition(emitter.y + randomBetween(-5, 5), bubble.radius, GAME_HEIGHT - bubble.radius)
      : GAME_HEIGHT - bubble.radius;
  bubble.riseSpeed = randomBetween(10, 28);
  bubble.driftSpeed = randomBetween(-3, 3);
  bubble.phase = randomBetween(0, Math.PI * 2);
}

function createDebrisPiece() {
  return {
    x: randomBetween(20, GAME_WIDTH - 20),
    y: randomBetween(110, GAME_HEIGHT - 45),
    length: randomBetween(8, 20),
    width: randomBetween(2, 5),
    speedX: randomBetween(-5, 5),
    speedY: randomBetween(-1.4, 1.4),
    rotation: randomBetween(-Math.PI, Math.PI),
    rotationSpeed: randomBetween(-0.12, 0.12),
    phase: randomBetween(0, Math.PI * 2),
    alpha: randomBetween(0.12, 0.27),
    foreground: Math.random() < 0.4,
  };
}

function initializeEnvironment() {
  if (environment.initialized) {
    return;
  }

  environment.dust = Array.from({ length: ENVIRONMENT_LIMITS.dust }, createDustParticle);
  environment.lightMotes = Array.from({ length: ENVIRONMENT_LIMITS.lightMotes }, createLightMote);
  environment.bubbles = Array.from({ length: ENVIRONMENT_LIMITS.bubbles }, () => ({ active: false }));
  for (let bubble = 0; bubble < ENVIRONMENT_LIMITS.initialBubbles; bubble += 1) {
    resetBubble(environment.bubbles[bubble], null, true);
  }
  environment.debris = Array.from({ length: ENVIRONMENT_LIMITS.debris }, createDebrisPiece);
  environment.initialized = true;
}

function updateEnvironment(deltaTime) {
  ambientTime += deltaTime;
  environment.currentX = Math.sin(ambientTime * 0.24) * 4.5 +
    Math.sin(ambientTime * 0.11 + 1.7) * 2;

  for (const particle of environment.dust) {
    particle.phase += deltaTime * 0.7;
    particle.x = wrapPosition(
      particle.x + (particle.driftX + environment.currentX) * deltaTime,
      particle.radius,
      GAME_WIDTH - particle.radius
    );
    particle.y = wrapPosition(
      particle.y + (particle.driftY + Math.sin(particle.phase) * particle.sway) * deltaTime,
      particle.radius,
      GAME_HEIGHT - particle.radius
    );
  }

  for (const mote of environment.lightMotes) {
    mote.phase += deltaTime * mote.twinkleSpeed;
    mote.x = wrapPosition(mote.x + (mote.speedX + environment.currentX * 0.65) * deltaTime, mote.radius, GAME_WIDTH - mote.radius);
    mote.y = wrapPosition(mote.y + (mote.speedY + Math.sin(mote.phase) * 2) * deltaTime, mote.radius, GAME_HEIGHT - mote.radius);
  }

  for (const bubble of environment.bubbles) {
    if (!bubble.active) {
      continue;
    }

    bubble.phase += deltaTime;
    bubble.y -= bubble.riseSpeed * deltaTime;
    bubble.x = wrapPosition(
      bubble.x + (environment.currentX * 0.35 + Math.sin(bubble.phase * 1.4) * bubble.driftSpeed) * deltaTime,
      bubble.radius,
      GAME_WIDTH - bubble.radius
    );
    if (bubble.y < -bubble.radius) {
      const emitter = bubble.sourceX === null
        ? null
        : { x: bubble.sourceX, y: bubble.sourceY, foreground: bubble.foreground };
      resetBubble(bubble, emitter);
    }
  }

  for (const emitter of environment.emitters) {
    emitter.timer += deltaTime;
    while (emitter.timer >= emitter.interval) {
      emitter.timer -= emitter.interval;
      const inactiveBubble = environment.bubbles.find(bubble => !bubble.active);
      if (!inactiveBubble) {
        break;
      }
      resetBubble(inactiveBubble, emitter);
    }
  }

  for (const piece of environment.debris) {
    piece.phase += deltaTime;
    piece.x += (piece.speedX + environment.currentX * 0.4) * deltaTime;
    piece.y = wrapPosition(
      piece.y + (piece.speedY + Math.sin(piece.phase) * 1.2) * deltaTime,
      20,
      GAME_HEIGHT - 20
    );
    piece.rotation += piece.rotationSpeed * deltaTime;
    if (piece.x < -piece.length) {
      piece.x = GAME_WIDTH + piece.length;
    } else if (piece.x > GAME_WIDTH + piece.length) {
      piece.x = -piece.length;
    }
  }
}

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

function drawEllipticalLight(x, y, radiusX, radiusY, innerColor, edgeColor, operation = "screen", opacity = 1) {
  context.save();
  context.globalCompositeOperation = operation;
  context.globalAlpha = opacity;
  context.translate(x, y);
  context.scale(radiusX, radiusY);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, innerColor);
  gradient.addColorStop(1, edgeColor);
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(0, 0, 1, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawSoftShadow(x, y, radiusX, radiusY, opacity = 0.55) {
  drawEllipticalLight(
    x,
    y,
    radiusX,
    radiusY,
    `rgba(0, 0, 0, ${opacity})`,
    "rgba(0, 0, 0, 0)",
    "multiply"
  );
}

function drawGlow(x, y, radiusX, radiusY, color, opacity = 1) {
  drawEllipticalLight(
    x,
    y,
    radiusX,
    radiusY,
    color,
    "rgba(90, 190, 190, 0)",
    "screen",
    opacity
  );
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

    const waterPulse = 0.84 + Math.sin(ambientTime * 0.42 + ray.phase) * 0.16;
    context.globalAlpha = ray.opacity * waterPulse;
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
  drawGlow(
    480 + Math.sin(ambientTime * 0.12) * 18,
    92,
    340,
    210,
    "rgba(80, 177, 174, 0.12)",
    0.82
  );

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

function drawWaterCurrents() {
  const streaks = [
    { y: 112, width: 76, speed: 10, phase: 24 },
    { y: 176, width: 48, speed: 15, phase: 231 },
    { y: 238, width: 92, speed: 8, phase: 510 },
    { y: 322, width: 62, speed: 12, phase: 371 },
    { y: 447, width: 84, speed: 9, phase: 92 },
    { y: 385, width: 54, speed: 14, phase: 640 },
  ];

  context.save();
  context.lineWidth = 1;
  for (const streak of streaks) {
    const xRange = GAME_WIDTH - streak.width;
    const x = (ambientTime * streak.speed + streak.phase) % xRange;
    const drift = Math.sin(ambientTime * 0.45 + streak.phase) * 3;
    context.globalAlpha = 0.12 + Math.sin(ambientTime * 0.7 + streak.phase) * 0.035;
    context.strokeStyle = "#78bcb0";
    context.beginPath();
    context.moveTo(x, streak.y);
    context.bezierCurveTo(
      x + streak.width * 0.32,
      streak.y - 2 + drift,
      x + streak.width * 0.68,
      streak.y + 2 - drift,
      x + streak.width,
      streak.y
    );
    context.stroke();
  }
  context.restore();
}

function drawDustParticles(foreground) {
  context.save();
  for (const particle of environment.dust) {
    if (particle.foreground !== foreground) {
      continue;
    }

    context.globalAlpha = particle.alpha * 0.18;
    context.fillStyle = "#aad6cf";
    context.beginPath();
    context.arc(particle.x, particle.y, particle.radius * 2.8, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = particle.alpha;
    context.beginPath();
    context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawLightParticles(foreground) {
  context.save();
  context.globalCompositeOperation = "screen";
  for (const mote of environment.lightMotes) {
    if (mote.foreground !== foreground) {
      continue;
    }

    const pulse = 0.38 + (Math.sin(mote.phase) + 1) * 0.22;
    context.globalAlpha = pulse * 0.18;
    context.fillStyle = "#70d9c4";
    context.beginPath();
    context.arc(mote.x, mote.y, mote.radius * 3.6, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = pulse;
    context.beginPath();
    context.arc(mote.x, mote.y, mote.radius * 0.7, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawBubbles(foreground) {
  context.save();
  for (const bubble of environment.bubbles) {
    if (!bubble.active || bubble.foreground !== foreground) {
      continue;
    }

    const shimmer = 0.34 + (Math.sin(bubble.phase * 2.2) + 1) * 0.09;
    context.globalAlpha = shimmer * 0.22;
    context.fillStyle = "#79d6c6";
    context.beginPath();
    context.arc(bubble.x, bubble.y, bubble.radius * 2.5, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = shimmer;
    context.strokeStyle = "#8fc7bd";
    context.lineWidth = 1;
    context.beginPath();
    context.arc(bubble.x, bubble.y, bubble.radius, 0, Math.PI * 2);
    context.stroke();

    context.globalAlpha = shimmer * 0.8;
    context.fillStyle = "#d5eee0";
    context.beginPath();
    context.arc(
      bubble.x - bubble.radius * 0.28,
      bubble.y - bubble.radius * 0.3,
      Math.max(0.7, bubble.radius * 0.18),
      0,
      Math.PI * 2
    );
    context.fill();
  }
  context.restore();
}

function drawFloatingDebris(foreground) {
  context.save();
  for (const piece of environment.debris) {
    if (piece.foreground !== foreground) {
      continue;
    }

    context.save();
    context.translate(piece.x, piece.y);
    context.rotate(piece.rotation);
    context.globalAlpha = piece.alpha;
    context.fillStyle = "#896b48";
    context.beginPath();
    context.moveTo(-piece.length / 2, -piece.width / 2);
    context.lineTo(piece.length * 0.28, -piece.width / 2);
    context.lineTo(piece.length / 2, 0);
    context.lineTo(piece.length * 0.18, piece.width / 2);
    context.lineTo(-piece.length / 2, piece.width / 2);
    context.closePath();
    context.fill();
    context.restore();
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
    const y = 405 + wave * 28 + Math.sin(ambientTime * 0.8 + wave) * 4;
    context.beginPath();
    context.moveTo(0, y);
    context.bezierCurveTo(180, y - 17, 310, y + 15, 480, y);
    context.bezierCurveTo(650, y - 15, 790, y + 16, GAME_WIDTH, y - 2);
    context.stroke();
  }
  context.restore();

  drawWaterCurrents();
  drawDustParticles(false);
  drawLightParticles(false);
  drawBubbles(false);
  drawFloatingDebris(false);
}

function drawForegroundEnvironment() {
  drawDustParticles(true);
  drawLightParticles(true);
  drawBubbles(true);
  drawFloatingDebris(true);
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
    const sway = Math.sin(ambientTime * 0.6 + phase) * 7 + environment.currentX * 0.35;
    context.strokeStyle = "rgba(54, 111, 87, 0.56)";
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + sway * 0.45, y - height * 0.48, x + sway, y - height);
    context.stroke();
  }
  context.restore();
}

function traceHullPath() {
  context.beginPath();
  context.moveTo(164, 278);
  context.lineTo(795, 278);
  context.lineTo(779, 324);
  context.lineTo(742, 359);
  context.lineTo(676, 391);
  context.lineTo(588, 418);
  context.lineTo(485, 433);
  context.lineTo(374, 426);
  context.lineTo(279, 400);
  context.lineTo(211, 367);
  context.lineTo(178, 328);
  context.closePath();
}

function drawHull() {
  drawSoftShadow(480, 432, 348, 36, 0.62);
  context.save();
  context.shadowColor = "rgba(0, 0, 0, 0.6)";
  context.shadowBlur = 22;
  context.shadowOffsetY = 13;
  traceHullPath();
  const hullGradient = context.createLinearGradient(0, 276, 0, 436);
  hullGradient.addColorStop(0, "#705438");
  hullGradient.addColorStop(0.35, "#493723");
  hullGradient.addColorStop(1, "#211d19");
  context.fillStyle = hullGradient;
  context.fill();
  context.restore();

  context.save();
  traceHullPath();
  context.clip();
  const plankColors = [
    "rgba(139, 103, 63, 0.5)",
    "rgba(66, 52, 36, 0.32)",
    "rgba(120, 83, 53, 0.38)",
    "rgba(51, 45, 34, 0.4)",
    "rgba(107, 76, 48, 0.36)",
    "rgba(42, 42, 34, 0.44)",
    "rgba(91, 67, 45, 0.42)",
    "rgba(37, 39, 33, 0.48)",
  ];

  context.lineWidth = 1.4;
  for (let plank = 0; plank < plankColors.length; plank += 1) {
    const y = 282 + plank * 19;
    context.fillStyle = plankColors[plank];
    context.fillRect(150, y, 670, 18);
    context.strokeStyle = "rgba(14, 19, 17, 0.62)";
    context.beginPath();
    context.moveTo(145, y + 18);
    context.bezierCurveTo(340, y + 14, 570, y + 22, 820, y + 16);
    context.stroke();

    const seam = 204 + ((plank * 113) % 500);
    context.strokeStyle = "rgba(20, 23, 19, 0.56)";
    context.beginPath();
    context.moveTo(seam, y + 2);
    context.lineTo(seam - 2, y + 16);
    context.stroke();

    context.fillStyle = "rgba(207, 165, 104, 0.28)";
    for (const boltX of [seam - 13, seam + 13]) {
      context.beginPath();
      context.arc(boltX, y + 9, 1.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  context.fillStyle = "rgba(8, 21, 22, 0.82)";
  context.beginPath();
  context.ellipse(282, 356, 18, 10, -0.18, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(688, 377, 13, 8, 0.25, 0, Math.PI * 2);
  context.fill();
  context.restore();

  traceHullPath();
  context.lineWidth = 4;
  context.strokeStyle = "#34291f";
  context.stroke();
  traceHullPath();
  context.lineWidth = 1;
  context.strokeStyle = "rgba(176, 138, 91, 0.65)";
  context.stroke();

  context.save();
  context.strokeStyle = "rgba(21, 20, 17, 0.8)";
  context.lineWidth = 2;
  for (const [x, y] of [[225, 344], [307, 385], [650, 388], [729, 350]]) {
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 9, y + 4);
    context.lineTo(x + 5, y + 11);
    context.lineTo(x + 15, y + 17);
    context.stroke();
  }

  context.strokeStyle = "rgba(170, 130, 82, 0.62)";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(170, 305);
  context.lineTo(150, 316);
  context.lineTo(179, 320);
  context.lineTo(161, 331);
  context.stroke();
  context.beginPath();
  context.moveTo(780, 302);
  context.lineTo(805, 293);
  context.lineTo(784, 315);
  context.lineTo(812, 319);
  context.stroke();
  context.restore();
}

function drawLowerDeck() {
  context.save();
  context.beginPath();
  context.moveTo(332, 307);
  context.lineTo(642, 307);
  context.lineTo(615, 400);
  context.lineTo(356, 400);
  context.closePath();
  context.clip();

  const interior = context.createLinearGradient(0, 307, 0, 400);
  interior.addColorStop(0, "rgba(12, 24, 25, 0.96)");
  interior.addColorStop(0.55, "rgba(28, 35, 29, 0.97)");
  interior.addColorStop(1, "rgba(77, 55, 33, 0.98)");
  context.fillStyle = interior;
  context.fillRect(328, 304, 318, 100);

  context.fillStyle = "rgba(92, 75, 50, 0.6)";
  context.beginPath();
  context.moveTo(342, 309);
  context.lineTo(632, 309);
  context.lineTo(622, 350);
  context.lineTo(349, 350);
  context.closePath();
  context.fill();

  for (let board = 0; board < 6; board += 1) {
    const y = 357 + board * 7;
    const inset = Math.max(0, board - 1) * 2;
    context.fillStyle = board % 2 === 0
      ? "rgba(116, 83, 49, 0.48)"
      : "rgba(65, 53, 38, 0.56)";
    context.fillRect(350 + inset, y, 275 - inset * 2, 6);
    context.strokeStyle = "rgba(17, 22, 20, 0.68)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(348 + inset, y + 6);
    context.lineTo(627 - inset, y + 6);
    context.stroke();
  }

  context.fillStyle = "rgba(5, 16, 20, 0.94)";
  context.beginPath();
  context.roundRect(458, 316, 58, 45, 16);
  context.fill();
  context.strokeStyle = "rgba(145, 111, 69, 0.75)";
  context.lineWidth = 3;
  context.stroke();
  context.strokeStyle = "rgba(173, 135, 82, 0.58)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(468, 355);
  context.lineTo(468, 328);
  context.quadraticCurveTo(487, 312, 506, 328);
  context.lineTo(506, 355);
  context.stroke();

  context.strokeStyle = "rgba(133, 100, 63, 0.78)";
  context.lineWidth = 9;
  for (const x of [373, 596]) {
    context.beginPath();
    context.moveTo(x, 309);
    context.lineTo(x, 389);
    context.stroke();
    context.strokeStyle = "rgba(28, 24, 19, 0.85)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x + 6, 312);
    context.lineTo(x + 6, 389);
    context.stroke();
    context.strokeStyle = "rgba(133, 100, 63, 0.78)";
    context.lineWidth = 9;
  }

  context.fillStyle = "rgba(5, 15, 17, 0.72)";
  context.beginPath();
  context.moveTo(392, 374);
  context.lineTo(410, 366);
  context.lineTo(431, 372);
  context.lineTo(424, 388);
  context.lineTo(397, 390);
  context.closePath();
  context.fill();
  context.restore();

  context.strokeStyle = "rgba(20, 18, 15, 0.96)";
  context.lineWidth = 10;
  context.beginPath();
  context.moveTo(333, 309);
  context.lineTo(641, 309);
  context.moveTo(337, 314);
  context.lineTo(358, 398);
  context.moveTo(637, 314);
  context.lineTo(614, 398);
  context.stroke();
  context.strokeStyle = "rgba(153, 114, 70, 0.78)";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(337, 309);
  context.lineTo(638, 309);
  context.stroke();

  context.textAlign = "center";
  context.fillStyle = "rgba(217, 191, 139, 0.78)";
  context.font = "600 8px system-ui, sans-serif";
  context.letterSpacing = "1px";
  context.fillText("LOWER HOLD", 486, 394);
}

function drawUpperDeck() {
  context.save();
  context.beginPath();
  context.moveTo(187, 259);
  context.lineTo(780, 259);
  context.lineTo(764, 294);
  context.lineTo(205, 294);
  context.closePath();
  context.clip();

  const deck = context.createLinearGradient(0, 258, 0, 296);
  deck.addColorStop(0, "#806342");
  deck.addColorStop(0.48, "#5e482f");
  deck.addColorStop(1, "#392c20");
  context.fillStyle = deck;
  context.fillRect(180, 256, 610, 42);

  for (let plank = 0; plank < 7; plank += 1) {
    const y = 259 + plank * 5;
    context.fillStyle = plank % 2 === 0
      ? "rgba(176, 132, 79, 0.16)"
      : "rgba(35, 29, 21, 0.17)";
    context.fillRect(185, y, 600, 4);
    context.strokeStyle = "rgba(27, 24, 19, 0.58)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(180, y + 4);
    context.lineTo(790, y + 4);
    context.stroke();

    const seam = 225 + ((plank * 91) % 475);
    context.strokeStyle = "rgba(24, 22, 18, 0.5)";
    context.beginPath();
    context.moveTo(seam, y + 1);
    context.lineTo(seam + 1, y + 4);
    context.stroke();
  }
  context.restore();

  context.strokeStyle = "rgba(182, 143, 92, 0.8)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(187, 259);
  context.lineTo(780, 259);
  context.stroke();
  context.strokeStyle = "rgba(30, 25, 18, 0.88)";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(205, 294);
  context.lineTo(764, 294);
  context.stroke();

  context.textAlign = "center";
  context.fillStyle = "rgba(218, 187, 131, 0.78)";
  context.font = "600 7px system-ui, sans-serif";
  context.letterSpacing = "0.8px";
  context.fillText("UPPER DECK", 260, 304);
}

function drawDeckAndRailings() {
  context.strokeStyle = "rgba(24, 22, 17, 0.85)";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(204, 282);
  context.lineTo(765, 282);
  context.stroke();
  context.strokeStyle = "rgba(185, 143, 88, 0.75)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(210, 269);
  context.lineTo(756, 269);
  context.stroke();

  context.strokeStyle = "#553e28";
  context.lineWidth = 5;
  for (const x of [226, 263, 302, 354, 390, 568, 612, 669, 716, 751]) {
    const railHeight = x > 680 ? 23 : 15;
    context.beginPath();
    context.moveTo(x, 281);
    context.lineTo(x, 281 - railHeight);
    context.stroke();
  }

  context.strokeStyle = "#80613d";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(218, 263);
  context.lineTo(390, 263);
  context.stroke();
  context.beginPath();
  context.moveTo(568, 263);
  context.lineTo(755, 263);
  context.stroke();

  context.strokeStyle = "rgba(34, 27, 19, 0.8)";
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(282, 292);
  context.lineTo(308, 328);
  context.moveTo(711, 292);
  context.lineTo(685, 330);
  context.stroke();

  context.save();
  context.setLineDash([7, 5]);
  context.strokeStyle = "rgba(34, 27, 19, 0.8)";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(394, 263);
  context.lineTo(417, 263);
  context.moveTo(536, 263);
  context.lineTo(562, 263);
  context.stroke();
  context.restore();
}

function drawDeckConnections() {
  context.save();
  context.strokeStyle = "#392c20";
  context.lineCap = "square";
  context.lineWidth = 6;
  context.beginPath();
  context.moveTo(615, 286);
  context.lineTo(583, 335);
  context.moveTo(630, 286);
  context.lineTo(598, 335);
  context.stroke();

  context.strokeStyle = "rgba(173, 132, 79, 0.9)";
  context.lineWidth = 3;
  for (let step = 0; step < 7; step += 1) {
    const progress = step / 7;
    const centerX = 622 - progress * 32;
    const y = 289 + progress * 43;
    context.beginPath();
    context.moveTo(centerX - 7, y);
    context.lineTo(centerX + 8, y);
    context.stroke();
  }

  context.strokeStyle = "#493622";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(359, 333);
  context.lineTo(359, 382);
  context.moveTo(376, 333);
  context.lineTo(376, 382);
  context.stroke();
  context.strokeStyle = "rgba(178, 139, 85, 0.82)";
  context.lineWidth = 2;
  for (let rung = 0; rung < 6; rung += 1) {
    const y = 338 + rung * 8;
    context.beginPath();
    context.moveTo(359, y);
    context.lineTo(376, y);
    context.stroke();
  }

  context.strokeStyle = "rgba(20, 18, 16, 0.75)";
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(333, 318);
  context.lineTo(349, 313);
  context.moveTo(612, 321);
  context.lineTo(630, 316);
  context.stroke();
  context.restore();
}

function drawBarrel(x, y, scale) {
  const width = 25 * scale;
  const height = 28 * scale;
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  const barrel = context.createLinearGradient(-width, 0, width, 0);
  barrel.addColorStop(0, "#30251a");
  barrel.addColorStop(0.42, "#80603a");
  barrel.addColorStop(0.7, "#5e452b");
  barrel.addColorStop(1, "#261f18");
  context.fillStyle = barrel;
  context.beginPath();
  context.moveTo(-width * 0.72, -height);
  context.quadraticCurveTo(-width, -height * 0.45, -width * 0.75, 0);
  context.lineTo(width * 0.75, 0);
  context.quadraticCurveTo(width, -height * 0.45, width * 0.72, -height);
  context.closePath();
  context.fill();
  context.strokeStyle = "#241d16";
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = "rgba(176, 139, 87, 0.82)";
  context.lineWidth = 2;
  for (const bandY of [-height * 0.78, -height * 0.25]) {
    context.beginPath();
    context.ellipse(0, bandY, width * 0.83, 3, 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.strokeStyle = "rgba(201, 164, 107, 0.42)";
  context.lineWidth = 1;
  for (const staveX of [-8, 0, 8]) {
    context.beginPath();
    context.moveTo(staveX, -height + 3);
    context.quadraticCurveTo(staveX * 0.75, -height * 0.45, staveX, -2);
    context.stroke();
  }
  context.restore();
}

function drawCrate(x, y, size) {
  context.save();
  context.fillStyle = "#493724";
  context.fillRect(x, y - size, size, size);
  context.strokeStyle = "#241d16";
  context.lineWidth = 3;
  context.strokeRect(x, y - size, size, size);
  context.strokeStyle = "rgba(170, 129, 76, 0.75)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x + 3, y - size + 3);
  context.lineTo(x + size - 3, y - 3);
  context.moveTo(x + size - 3, y - size + 3);
  context.lineTo(x + 3, y - 3);
  context.stroke();
  context.restore();
}

function drawDeckDecorations() {
  drawSoftShadow(238, 282, 20, 6, 0.44);
  drawBarrel(238, 282, 0.78);
  drawSoftShadow(282, 289, 16, 5, 0.42);
  drawCrate(273, 288, 18);
  drawSoftShadow(554, 283, 17, 5, 0.4);
  drawBarrel(554, 283, 0.65);

  context.save();
  context.strokeStyle = "rgba(179, 143, 91, 0.9)";
  context.lineWidth = 2;
  for (let coil = 0; coil < 3; coil += 1) {
    context.beginPath();
    context.ellipse(528, 285, 9 + coil * 2, 3 + coil * 0.6, 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();

  drawSoftShadow(396, 386, 17, 5, 0.5);
  drawCrate(386, 385, 19);
}

function drawPuzzleArea(x, y, label, radius) {
  const glowPulse = 0.82 + Math.sin(ambientTime * 1.1 + x * 0.01) * 0.14;
  drawGlow(x, y, radius * 3.2, radius * 2.8, "rgba(83, 218, 198, 0.28)", glowPulse);
  context.save();
  context.globalAlpha = 0.82;
  context.strokeStyle = "rgba(118, 213, 192, 0.9)";
  context.lineWidth = 1.5;
  context.setLineDash([3, 3]);
  context.beginPath();
  context.arc(x, y, radius + 5, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);

  context.strokeStyle = "rgba(225, 194, 123, 0.95)";
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.stroke();
  for (let point = 0; point < 8; point += 1) {
    const angle = point * Math.PI / 4;
    const inner = radius - 2;
    const outer = radius + 2;
    context.beginPath();
    context.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    context.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
    context.stroke();
  }
  context.fillStyle = "rgba(7, 27, 31, 0.9)";
  context.beginPath();
  context.arc(x, y, radius * 0.35, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#e5ca86";
  context.beginPath();
  context.arc(x, y, 2, 0, Math.PI * 2);
  context.fill();

  context.textAlign = "center";
  context.fillStyle = "#c8e3cf";
  context.font = "600 7px system-ui, sans-serif";
  context.letterSpacing = "0.8px";
  context.fillText(label, x, y + radius + 13);
  context.restore();
}

function drawPuzzleAreas() {
  drawPuzzleArea(330, 275, "STAR-WHEEL", 10);
  drawPuzzleArea(587, 359, "PLANISPHERE", 13);
}

function drawCabin() {
  const cabinGradient = context.createLinearGradient(0, 202, 0, 280);
  cabinGradient.addColorStop(0, "#796044");
  cabinGradient.addColorStop(1, "#35291d");
  context.fillStyle = cabinGradient;
  context.beginPath();
  context.moveTo(625, 271);
  context.lineTo(637, 226);
  context.lineTo(658, 216);
  context.lineTo(659, 201);
  context.lineTo(681, 217);
  context.lineTo(705, 207);
  context.lineTo(724, 219);
  context.lineTo(750, 215);
  context.lineTo(773, 239);
  context.lineTo(773, 278);
  context.closePath();
  context.fill();
  context.strokeStyle = "rgba(28, 23, 17, 0.95)";
  context.lineWidth = 4;
  context.stroke();

  context.strokeStyle = "rgba(169, 131, 84, 0.55)";
  context.lineWidth = 2;
  for (const y of [239, 251]) {
    context.beginPath();
    context.moveTo(642, y);
    context.lineTo(768, y + 2);
    context.stroke();
  }

  for (const x of [665, 700, 735]) {
    context.fillStyle = "#132a2b";
    context.beginPath();
    context.roundRect(x, 228, 15, 20, 6);
    context.fill();
    context.strokeStyle = "#a17c4d";
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = "rgba(123, 177, 154, 0.45)";
    context.fillRect(x + 3, 232, 9, 11);
    context.strokeStyle = "rgba(37, 28, 19, 0.9)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x + 7.5, 229);
    context.lineTo(x + 7.5, 247);
    context.moveTo(x, 238);
    context.lineTo(x + 15, 238);
    context.stroke();
  }

  context.fillStyle = "#241d17";
  context.beginPath();
  context.roundRect(637, 246, 21, 36, 8);
  context.fill();
  context.strokeStyle = "#a98553";
  context.lineWidth = 2;
  context.stroke();
  context.fillStyle = "#c29b5d";
  context.beginPath();
  context.arc(652, 265, 1.8, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = "rgba(28, 22, 17, 0.9)";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(648, 204);
  context.lineTo(645, 194);
  context.lineTo(655, 199);
  context.moveTo(725, 218);
  context.lineTo(736, 202);
  context.lineTo(743, 222);
  context.stroke();
}

function drawRopesAndSails() {
  context.save();
  context.lineWidth = 1.5;
  context.strokeStyle = "rgba(145, 128, 94, 0.62)";
  for (const [startX, startY, endX, endY] of [
    [331, 154, 224, 270],
    [331, 154, 414, 274],
    [482, 93, 362, 270],
    [482, 93, 595, 271],
    [625, 145, 572, 270],
    [625, 145, 755, 266],
  ]) {
    context.beginPath();
    context.moveTo(startX, startY);
    context.quadraticCurveTo((startX + endX) / 2 + 12, (startY + endY) / 2, endX, endY);
    context.stroke();
  }

  context.fillStyle = "rgba(137, 160, 143, 0.17)";
  context.strokeStyle = "rgba(143, 160, 137, 0.24)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(345, 169);
  context.lineTo(412, 178);
  context.lineTo(400, 213);
  context.lineTo(388, 204);
  context.lineTo(378, 220);
  context.lineTo(366, 207);
  context.lineTo(354, 215);
  context.closePath();
  context.fill();
  context.stroke();

  context.beginPath();
  context.moveTo(500, 143);
  context.lineTo(584, 150);
  context.lineTo(570, 190);
  context.lineTo(559, 183);
  context.lineTo(547, 198);
  context.lineTo(535, 184);
  context.lineTo(522, 193);
  context.closePath();
  context.fill();
  context.stroke();

  context.setLineDash([5, 5]);
  context.strokeStyle = "rgba(165, 139, 94, 0.7)";
  context.beginPath();
  context.moveTo(390, 177);
  context.lineTo(402, 151);
  context.moveTo(545, 150);
  context.lineTo(558, 127);
  context.stroke();
  context.restore();
}

function drawMasts() {
  context.save();
  context.lineCap = "square";
  for (const [x1, y1, x2, y2, width] of [
    [331, 272, 335, 152, 13],
    [482, 274, 477, 101, 18],
    [625, 272, 629, 145, 13],
  ]) {
    context.strokeStyle = "rgba(18, 18, 15, 0.9)";
    context.lineWidth = width + 5;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
    context.strokeStyle = "#60452b";
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
    context.strokeStyle = "rgba(188, 145, 89, 0.56)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x1 - width * 0.23, y1);
    context.lineTo(x2 - width * 0.23, y2);
    context.stroke();
  }

  for (const [x1, y1, x2, y2] of [
    [285, 184, 389, 188],
    [427, 135, 536, 141],
    [576, 178, 679, 181],
  ]) {
    context.strokeStyle = "#523c29";
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
    context.strokeStyle = "rgba(183, 142, 91, 0.48)";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(x1, y1 - 2);
    context.lineTo(x2, y2 - 2);
    context.stroke();
  }

  context.strokeStyle = "#372b20";
  context.lineWidth = 9;
  context.beginPath();
  context.moveTo(477, 102);
  context.lineTo(469, 84);
  context.lineTo(480, 73);
  context.lineTo(471, 63);
  context.stroke();
  context.strokeStyle = "rgba(150, 119, 78, 0.8)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(477, 92);
  context.lineTo(464, 88);
  context.stroke();
  context.restore();
}

function drawPortholesAndHatches() {
  for (const [x, y, radius] of [
    [239, 352, 8],
    [335, 384, 7],
    [413, 402, 8],
    [556, 399, 7],
    [641, 377, 8],
    [727, 344, 7],
  ]) {
    drawGlow(x, y, radius * 2.8, radius * 2.8, "rgba(67, 194, 193, 0.2)", 0.48);
    context.fillStyle = "#241d16";
    context.beginPath();
    context.arc(x, y, radius + 3, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#99754a";
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = "rgba(58, 112, 111, 0.72)";
    context.beginPath();
    context.arc(x, y, radius - 1, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "rgba(185, 214, 188, 0.55)";
    context.beginPath();
    context.arc(x - radius * 0.3, y - radius * 0.35, 1.8, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = "#35271b";
  context.beginPath();
  context.roundRect(441, 277, 43, 19, 5);
  context.fill();
  context.strokeStyle = "#a07a4b";
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = "rgba(12, 19, 17, 0.82)";
  context.lineWidth = 1;
  for (let plank = 1; plank < 4; plank += 1) {
    context.beginPath();
    context.moveTo(443, 278 + plank * 4);
    context.lineTo(482, 278 + plank * 4);
    context.stroke();
  }
}

function drawHangingChains() {
  context.save();
  for (const [x, startY, links] of [[224, 284, 15], [752, 282, 13]]) {
    for (let link = 0; link < links; link += 1) {
      const y = startY + link * 8;
      context.strokeStyle = link % 2 === 0
        ? "rgba(63, 58, 42, 0.88)"
        : "rgba(135, 111, 71, 0.8)";
      context.lineWidth = 2;
      context.beginPath();
      context.ellipse(x + Math.sin(link * 0.45) * 1.5, y, 3, 5, link % 2 ? 0.3 : -0.3, 0, Math.PI * 2);
      context.stroke();
    }
  }
  context.restore();
}

function drawSeaGrowth() {
  context.save();
  context.lineCap = "round";
  for (const [x, baseY, height, phase] of [
    [192, 390, 47, 0.4],
    [265, 415, 34, 1.8],
    [703, 405, 42, 2.6],
    [785, 375, 53, 4.1],
    [841, 503, 60, 2.2],
    [124, 506, 47, 5.2],
  ]) {
    const sway = Math.sin(ambientTime * 0.7 + phase) * 8 + environment.currentX * 0.55;
    context.strokeStyle = "rgba(58, 127, 91, 0.76)";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x, baseY);
    context.bezierCurveTo(x + sway, baseY - height * 0.4, x - sway, baseY - height * 0.7, x + sway, baseY - height);
    context.stroke();

    context.strokeStyle = "rgba(77, 148, 105, 0.62)";
    context.lineWidth = 2;
    for (const side of [-1, 1]) {
      for (let leaf = 1; leaf <= 3; leaf += 1) {
        const leafY = baseY - height * (leaf / 4);
        context.beginPath();
        context.moveTo(x, leafY);
        context.quadraticCurveTo(x + side * 8, leafY - 5, x + side * 14 + sway * 0.2, leafY - 9);
        context.stroke();
      }
    }
  }
  context.restore();
}

function drawCoral() {
  context.save();
  context.lineCap = "round";
  for (const [x, y, scale, hue] of [
    [70, 503, 1, "#a86e67"],
    [294, 507, 0.78, "#8d7863"],
    [671, 510, 0.86, "#b27668"],
    [898, 499, 1.12, "#9a6e78"],
  ]) {
    context.strokeStyle = hue;
    context.lineWidth = 4 * scale;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x, y - 25 * scale);
    context.moveTo(x, y - 11 * scale);
    context.lineTo(x - 11 * scale, y - 22 * scale);
    context.lineTo(x - 13 * scale, y - 34 * scale);
    context.moveTo(x, y - 16 * scale);
    context.lineTo(x + 12 * scale, y - 26 * scale);
    context.lineTo(x + 14 * scale, y - 39 * scale);
    context.moveTo(x - 11 * scale, y - 22 * scale);
    context.lineTo(x - 20 * scale, y - 28 * scale);
    context.moveTo(x + 12 * scale, y - 26 * scale);
    context.lineTo(x + 22 * scale, y - 33 * scale);
    context.stroke();

    context.fillStyle = "rgba(202, 157, 121, 0.78)";
    for (const [tipX, tipY] of [
      [x, y - 25 * scale],
      [x - 13 * scale, y - 34 * scale],
      [x + 14 * scale, y - 39 * scale],
      [x - 20 * scale, y - 28 * scale],
      [x + 22 * scale, y - 33 * scale],
    ]) {
      context.beginPath();
      context.arc(tipX, tipY, 2.2 * scale, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}

function drawGalleon() {
  drawHull();
  drawLowerDeck();
  drawUpperDeck();
  drawDeckAndRailings();
  drawDeckConnections();
  drawCabin();
  drawRopesAndSails();
  drawMasts();
  drawPortholesAndHatches();
  drawDeckDecorations();
  drawPuzzleAreas();
  drawHangingChains();
}

function drawShipHighlights() {
  context.save();
  context.globalCompositeOperation = "screen";
  context.globalAlpha = 0.42;
  context.strokeStyle = "rgba(228, 194, 133, 0.3)";
  context.lineWidth = 1;

  context.beginPath();
  context.moveTo(187, 260);
  context.lineTo(780, 260);
  context.moveTo(210, 268);
  context.lineTo(390, 268);
  context.moveTo(568, 268);
  context.lineTo(755, 268);
  context.stroke();

  for (const y of [286, 305, 324, 343, 362]) {
    context.beginPath();
    context.moveTo(208, y);
    context.bezierCurveTo(340, y + 3, 565, y + 1, 745, y - 3);
    context.stroke();
  }
  context.restore();
}

function drawShipLighting() {
  const pulse = 0.9 + Math.sin(ambientTime * 0.38) * 0.1;
  drawGlow(480, 332, 365, 186, "rgba(55, 152, 165, 0.16)", pulse * 0.58);
  drawGlow(
    470 + Math.sin(ambientTime * 0.16) * 12,
    182,
    132,
    205,
    "rgba(102, 190, 185, 0.13)",
    pulse * 0.65
  );
  drawGlow(698, 250, 112, 82, "rgba(220, 174, 99, 0.12)", pulse * 0.62);
  drawGlow(330, 275, 48, 34, "rgba(91, 214, 194, 0.18)", pulse);
  drawGlow(587, 359, 54, 42, "rgba(91, 214, 194, 0.18)", pulse);
  drawShipHighlights();
}

function drawPlanisphere() {
  const centerX = 587;
  const centerY = 359;
  const gearTurn = ambientTime * 0.22;

  drawSoftShadow(centerX, centerY + 15, 41, 12, 0.42);
  context.save();
  context.lineCap = "round";
  context.strokeStyle = "rgba(121, 106, 72, 0.92)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(581, 297);
  context.quadraticCurveTo(591, 315, centerX, 337);
  context.stroke();
  for (let link = 0; link < 6; link += 1) {
    const progress = (link + 1) / 7;
    const linkX = 581 + (centerX - 581) * progress + Math.sin(progress * Math.PI) * 4;
    const linkY = 297 + (337 - 297) * progress;
    context.strokeStyle = link % 2 ? "#b4935c" : "#554b38";
    context.beginPath();
    context.ellipse(linkX, linkY, 2, 3.5, 0.35, 0, Math.PI * 2);
    context.stroke();
  }

  context.fillStyle = "#392e21";
  context.beginPath();
  context.roundRect(centerX - 36, centerY + 13, 72, 8, 3);
  context.fill();
  context.strokeStyle = "#a9854e";
  context.lineWidth = 1.5;
  context.stroke();

  for (const side of [-1, 1]) {
    const gearX = centerX + side * 31;
    const ballastX = centerX + side * 43;
    drawPlanisphereGear(gearX, centerY - 1, 8, side * gearTurn);
    context.strokeStyle = "rgba(169, 141, 91, 0.86)";
    context.lineWidth = 1.6;
    context.beginPath();
    context.moveTo(gearX, centerY + 8);
    context.lineTo(ballastX, centerY + 24);
    context.stroke();
    context.fillStyle = "#4a4434";
    context.beginPath();
    context.moveTo(ballastX - 5, centerY + 23);
    context.lineTo(ballastX + 5, centerY + 23);
    context.lineTo(ballastX + 3, centerY + 33);
    context.lineTo(ballastX - 3, centerY + 33);
    context.closePath();
    context.fill();
    context.strokeStyle = "#b09560";
    context.lineWidth = 1;
    context.stroke();
  }

  context.fillStyle = "#4c3924";
  context.beginPath();
  context.ellipse(centerX, centerY + 5, 29, 12, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#c29e5f";
  context.lineWidth = 2;
  context.stroke();
  context.fillStyle = "#152e31";
  context.beginPath();
  context.arc(centerX, centerY - 1, 22, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "rgba(107, 214, 196, 0.88)";
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(centerX, centerY - 1, 19, 0, Math.PI * 2);
  context.stroke();
  context.save();
  context.translate(centerX, centerY - 1);
  context.rotate(gearTurn);
  for (let ring = 0; ring < 3; ring += 1) {
    context.strokeStyle = ring === 0
      ? "rgba(230, 200, 132, 0.95)"
      : "rgba(93, 196, 184, 0.8)";
    context.lineWidth = ring === 0 ? 1.3 : 0.8;
    context.beginPath();
    context.ellipse(0, 0, 7 + ring * 5, 3 + ring * 4, ring * 0.5, 0, Math.PI * 2);
    context.stroke();
  }
  context.fillStyle = "#e9d596";
  context.beginPath();
  context.arc(-4, -4, 1.6, 0, Math.PI * 2);
  context.arc(5, 2, 1.4, 0, Math.PI * 2);
  context.arc(1, 7, 1.2, 0, Math.PI * 2);
  context.fill();
  context.restore();

  context.fillStyle = "#c7a86c";
  context.beginPath();
  context.arc(centerX, centerY - 1, 3, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawPlanisphereGear(x, y, radius, rotation) {
  context.save();
  context.translate(x, y);
  context.rotate(rotation);
  context.fillStyle = "#56452e";
  context.strokeStyle = "#bc995c";
  context.lineWidth = 1;
  for (let tooth = 0; tooth < 8; tooth += 1) {
    context.save();
    context.rotate((tooth * Math.PI * 2) / 8);
    context.fillRect(-1.5, -radius - 2, 3, 4);
    context.restore();
  }
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.strokeStyle = "rgba(224, 194, 131, 0.85)";
  for (let spoke = 0; spoke < 4; spoke += 1) {
    const angle = spoke * Math.PI / 2;
    context.beginPath();
    context.moveTo(Math.cos(angle) * 2, Math.sin(angle) * 2);
    context.lineTo(Math.cos(angle) * (radius - 2), Math.sin(angle) * (radius - 2));
    context.stroke();
  }
  context.fillStyle = "#263033";
  context.beginPath();
  context.arc(0, 0, 2, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawInteractiveProps() {
  drawSoftShadow(432, 287, 15, 4, 0.4);
  const panelGradient = context.createLinearGradient(0, 270, 0, 286);
  panelGradient.addColorStop(0, "#806543");
  panelGradient.addColorStop(1, "#352c24");
  context.fillStyle = panelGradient;
  context.beginPath();
  context.roundRect(421, 270, 22, 15, 3);
  context.fill();
  context.strokeStyle = "#c5a261";
  context.lineWidth = 1.4;
  context.stroke();
  context.fillStyle = "rgba(91, 220, 199, 0.82)";
  context.fillRect(425, 273, 14, 6);
  context.fillStyle = "#f0d08a";
  for (const x of [426, 432, 438]) {
    context.beginPath();
    context.arc(x, 282, 1, 0, Math.PI * 2);
    context.fill();
  }

  drawSoftShadow(580, 292, 12, 4, 0.4);
  context.strokeStyle = "#795c38";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(580, 291);
  context.lineTo(580, 281);
  context.stroke();
  context.strokeStyle = "#d1b16e";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(580, 289);
  context.lineTo(584, 283);
  context.stroke();
  context.fillStyle = "#e0c17a";
  context.beginPath();
  context.arc(584, 282, 2.7, 0, Math.PI * 2);
  context.fill();

  context.save();
  context.strokeStyle = "rgba(210, 174, 103, 0.92)";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(387, 370);
  context.lineTo(405, 370);
  context.moveTo(396, 366);
  context.lineTo(396, 384);
  context.stroke();
  context.fillStyle = "#d9b866";
  context.beginPath();
  context.roundRect(393, 373, 6, 8, 2);
  context.fill();
  context.fillStyle = "#47351f";
  context.beginPath();
  context.arc(396, 376, 1, 0, Math.PI * 2);
  context.fill();
  context.restore();

  if (!nearbyInteractable || currentGameState !== GAME_STATES.PLAYING) {
    return;
  }

  const pulse = 0.8 + Math.sin(ambientTime * 4) * 0.16;
  drawGlow(
    nearbyInteractable.x,
    nearbyInteractable.y,
    28,
    22,
    "rgba(100, 235, 205, 0.34)",
    pulse
  );
  context.save();
  context.strokeStyle = `rgba(169, 244, 215, ${pulse})`;
  context.lineWidth = 1.7;
  context.setLineDash([4, 3]);
  context.beginPath();
  context.arc(
    nearbyInteractable.x,
    nearbyInteractable.y,
    21 + Math.sin(ambientTime * 3) * 1.5,
    0,
    Math.PI * 2
  );
  context.stroke();
  context.restore();
}

function drawStarGlyph(target, x, y, radius, rotation = -Math.PI / 2) {
  const innerRadius = radius * 0.43;
  target.beginPath();
  for (let point = 0; point < 10; point += 1) {
    const pointRadius = point % 2 === 0 ? radius : innerRadius;
    const angle = rotation + (point * Math.PI) / 5;
    const pointX = x + Math.cos(angle) * pointRadius;
    const pointY = y + Math.sin(angle) * pointRadius;
    if (point === 0) {
      target.moveTo(pointX, pointY);
    } else {
      target.lineTo(pointX, pointY);
    }
  }
  target.closePath();
  target.fill();
}

function drawCelestialRing(ring, index, centerX, centerY, puzzle, planisphereStyle = false) {
  const selected = puzzle.selectedRing === index;
  const color = planisphereStyle
    ? selected ? "#f3d991" : index === 1 ? "#78d8c6" : "#b99b63"
    : selected ? "#f3d991" : index === 1 ? "#83d4c4" : "#c2a16b";
  const opacity = selected ? 1 : 0.7;
  const halfWidth = index === 0 ? 10 : 9;
  const pulse = 0.75 + Math.sin(ambientTime * 3.2) * 0.12;
  const rotationFlash = selected ? puzzle.rotationFlashTime / 0.32 : 0;

  if (selected) {
    drawGlow(
      centerX,
      centerY,
      ring.radius + 22,
      ring.radius + 22,
      `rgba(107, 226, 202, ${0.2 + rotationFlash * 0.18})`,
      pulse + rotationFlash * 0.25
    );
  }

  context.save();
  context.translate(centerX, centerY);
  context.rotate(ring.angle);
  context.globalAlpha = opacity;
  context.strokeStyle = color;
  context.lineWidth = selected ? 3.2 : 2;
  context.beginPath();
  context.arc(0, 0, ring.radius - halfWidth, 0, Math.PI * 2);
  context.arc(0, 0, ring.radius + halfWidth, 0, Math.PI * 2);
  context.stroke();

  context.lineWidth = selected ? 1.7 : 1;
  context.beginPath();
  context.arc(0, 0, ring.radius, 0, Math.PI * 2);
  context.stroke();

  const tickCount = ring.markings * 2;
  for (let tick = 0; tick < tickCount; tick += 1) {
    const angle = (tick * Math.PI * 2) / tickCount;
    const major = tick % 2 === 0;
    const inner = ring.radius + (major ? halfWidth - 3 : halfWidth);
    const outer = ring.radius + halfWidth + (major ? 5 : 2);
    context.lineWidth = major ? 1.5 : 0.8;
    context.beginPath();
    context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    context.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    context.stroke();
  }

  context.fillStyle = selected ? "#f4dfa5" : "#d4bd8e";
  for (let mark = 0; mark < ring.markings; mark += 1) {
    const angle = (mark * Math.PI * 2) / ring.markings;
    const markRadius = ring.radius;
    const markX = Math.cos(angle) * markRadius;
    const markY = Math.sin(angle) * markRadius;
    if (ring.glyphs) {
      context.save();
      context.font = "11px Georgia, serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(ring.glyphs[mark % ring.glyphs.length], markX, markY);
      context.restore();
    } else {
      drawStarGlyph(
        context,
        markX,
        markY,
        ring.symbolSize,
        angle - Math.PI / 2
      );
    }
  }

  context.strokeStyle = selected
    ? "rgba(244, 221, 160, 0.78)"
    : "rgba(126, 202, 188, 0.48)";
  context.lineWidth = 1.2;
  context.beginPath();
  for (const mark of [0, Math.floor(ring.markings * 0.34), Math.floor(ring.markings * 0.68)]) {
    const angle = (mark * Math.PI * 2) / ring.markings;
    const markX = Math.cos(angle) * ring.radius;
    const markY = Math.sin(angle) * ring.radius;
    if (mark === 0) {
      context.moveTo(markX, markY);
    } else {
      context.lineTo(markX, markY);
    }
  }
  context.closePath();
  context.stroke();
  if (selected && rotationFlash > 0) {
    const direction = puzzle.rotationFlashDirection;
    const sweepStart = direction > 0 ? -0.75 : 0.75;
    context.globalAlpha = rotationFlash;
    context.strokeStyle = "#b5fff0";
    context.lineWidth = 3;
    context.beginPath();
    context.arc(
      0,
      0,
      ring.radius + halfWidth + 7,
      sweepStart,
      sweepStart + direction * Math.PI * 0.9
    );
    context.stroke();
  }
  context.restore();
}

function drawStarWheelRing(ring, index, centerX, centerY) {
  drawCelestialRing(ring, index, centerX, centerY, starWheel);
}

function drawStarWheelInterface() {
  if (!starWheel.open || currentGameState !== GAME_STATES.PLAYING) {
    return;
  }

  context.save();
  context.fillStyle = "rgba(2, 13, 19, 0.86)";
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  const panelGradient = context.createLinearGradient(0, 35, 0, 505);
  panelGradient.addColorStop(0, "rgba(12, 42, 48, 0.98)");
  panelGradient.addColorStop(0.52, "rgba(7, 29, 37, 0.99)");
  panelGradient.addColorStop(1, "rgba(5, 20, 28, 0.98)");
  context.fillStyle = panelGradient;
  context.beginPath();
  context.roundRect(174, 30, 612, 480, 18);
  context.fill();
  context.strokeStyle = "rgba(211, 183, 125, 0.78)";
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = "rgba(103, 185, 173, 0.34)";
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(182, 38, 596, 464, 13);
  context.stroke();

  context.textAlign = "center";
  context.fillStyle = "#f1d99e";
  context.font = "600 21px Georgia, serif";
  context.letterSpacing = "2px";
  context.fillText("ANCIENT STAR-WHEEL", GAME_WIDTH / 2, 70);
  context.fillStyle = "#9ecfc0";
  context.font = "12px system-ui, sans-serif";
  context.letterSpacing = "0.5px";
  context.fillText("Turn the rings to read the galleon's celestial chart", GAME_WIDTH / 2, 91);

  const { x: centerX, y: centerY } = CELESTIAL_PUZZLE_CENTER;
  const outerGlow = context.createRadialGradient(centerX, centerY, 20, centerX, centerY, 175);
  outerGlow.addColorStop(0, "rgba(71, 155, 151, 0.11)");
  outerGlow.addColorStop(0.68, "rgba(44, 121, 127, 0.08)");
  outerGlow.addColorStop(1, "rgba(44, 121, 127, 0)");
  context.fillStyle = outerGlow;
  context.beginPath();
  context.arc(centerX, centerY, 175, 0, Math.PI * 2);
  context.fill();

  for (let point = 0; point < 16; point += 1) {
    const angle = (point * Math.PI * 2) / 16;
    const inner = 148;
    const outer = point % 2 === 0 ? 164 : 155;
    context.strokeStyle = point % 4 === 0
      ? "rgba(226, 199, 139, 0.75)"
      : "rgba(105, 181, 170, 0.4)";
    context.lineWidth = point % 4 === 0 ? 1.5 : 1;
    context.beginPath();
    context.moveTo(centerX + Math.cos(angle) * inner, centerY + Math.sin(angle) * inner);
    context.lineTo(centerX + Math.cos(angle) * outer, centerY + Math.sin(angle) * outer);
    context.stroke();
  }

  for (let ring = 0; ring < starWheel.rings.length; ring += 1) {
    drawStarWheelRing(starWheel.rings[ring], ring, centerX, centerY);
  }

  const hubGradient = context.createRadialGradient(centerX - 7, centerY - 8, 2, centerX, centerY, 34);
  hubGradient.addColorStop(0, "#d5bb78");
  hubGradient.addColorStop(0.36, "#806842");
  hubGradient.addColorStop(0.72, "#273d3a");
  hubGradient.addColorStop(1, "#142629");
  context.fillStyle = hubGradient;
  context.beginPath();
  context.arc(centerX, centerY, 31, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#ead18c";
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = "rgba(243, 224, 171, 0.8)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(centerX - 21, centerY);
  context.lineTo(centerX + 21, centerY);
  context.moveTo(centerX, centerY - 21);
  context.lineTo(centerX, centerY + 21);
  context.moveTo(centerX - 15, centerY - 15);
  context.lineTo(centerX + 15, centerY + 15);
  context.moveTo(centerX + 15, centerY - 15);
  context.lineTo(centerX - 15, centerY + 15);
  context.stroke();
  context.fillStyle = "#f2dfaa";
  drawStarGlyph(context, centerX, centerY, 12);

  context.textAlign = "left";
  context.fillStyle = "#b5d8c8";
  context.font = "600 11px system-ui, sans-serif";
  context.letterSpacing = "1px";
  context.fillText("SELECTED RING", 655, 177);
  context.fillStyle = "#f1d99e";
  context.font = "600 15px Georgia, serif";
  context.letterSpacing = "0.5px";
  context.fillText(starWheel.rings[starWheel.selectedRing].name, 655, 200);

  for (let ring = 0; ring < starWheel.rings.length; ring += 1) {
    const selected = starWheel.selectedRing === ring;
    const y = 238 + ring * 38;
    context.fillStyle = selected ? "#f1d99e" : "rgba(147, 190, 174, 0.68)";
    context.beginPath();
    context.arc(661, y - 4, selected ? 4 : 3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = selected ? "#f1d99e" : "#9cb9ad";
    context.font = selected ? "600 12px system-ui, sans-serif" : "11px system-ui, sans-serif";
    context.letterSpacing = "0px";
    context.fillText(starWheel.rings[ring].name, 673, y);
  }

  context.textAlign = "center";
  context.fillStyle = "#d6c99f";
  context.font = "12px system-ui, sans-serif";
  context.letterSpacing = "0px";
  context.fillText("↑ / ↓  Select ring     ← / →  Rotate     E / Esc  Close", GAME_WIDTH / 2, 462);
  context.fillStyle = "#7fa89e";
  context.font = "10px system-ui, sans-serif";
  context.fillText("Each ring turns independently. The star map is waiting to be aligned.", GAME_WIDTH / 2, 482);
  context.restore();
}

function drawPlanisphereSphere(centerX, centerY, rotation) {
  const radius = 37;
  context.save();
  context.translate(centerX, centerY);
  const sphereGradient = context.createRadialGradient(-12, -14, 2, 0, 0, radius);
  sphereGradient.addColorStop(0, "rgba(36, 82, 82, 0.96)");
  sphereGradient.addColorStop(0.7, "rgba(11, 42, 48, 0.98)");
  sphereGradient.addColorStop(1, "rgba(5, 23, 31, 1)");
  context.fillStyle = sphereGradient;
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fill();
  context.save();
  context.beginPath();
  context.arc(0, 0, radius - 1, 0, Math.PI * 2);
  context.clip();
  context.rotate(rotation);

  context.strokeStyle = "rgba(110, 190, 177, 0.46)";
  context.lineWidth = 0.8;
  for (const width of [0.35, 0.68]) {
    context.beginPath();
    context.ellipse(0, 0, radius * width, radius - 2, 0, 0, Math.PI * 2);
    context.stroke();
  }
  for (const height of [-17, 0, 17]) {
    context.beginPath();
    context.ellipse(0, height, radius - 2, 8, 0, 0, Math.PI * 2);
    context.stroke();
  }

  const constellations = [
    [[-26, -14], [-15, -24], [-3, -11], [10, -20], [24, -12]],
    [[-21, 12], [-8, 3], [4, 14], [18, 8], [25, 22]],
  ];
  context.strokeStyle = "rgba(175, 229, 211, 0.8)";
  context.lineWidth = 1;
  for (const constellation of constellations) {
    context.beginPath();
    constellation.forEach(([x, y], index) => {
      if (index === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    });
    context.stroke();
    for (const [x, y] of constellation) {
      drawGlow(x, y, 7, 7, "rgba(125, 235, 208, 0.32)", 0.8);
      context.fillStyle = "#e9f2cf";
      drawStarGlyph(context, x, y, 2.4);
    }
  }
  context.restore();

  context.strokeStyle = "#d7bd7d";
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

function drawPlanisphereInterface() {
  if (!planispherePuzzle.open || currentGameState !== GAME_STATES.PLAYING) {
    return;
  }

  context.save();
  context.fillStyle = "rgba(2, 13, 19, 0.88)";
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  const panelGradient = context.createLinearGradient(0, 30, 0, 510);
  panelGradient.addColorStop(0, "rgba(24, 45, 45, 0.99)");
  panelGradient.addColorStop(0.55, "rgba(8, 31, 38, 0.99)");
  panelGradient.addColorStop(1, "rgba(5, 19, 28, 0.99)");
  context.fillStyle = panelGradient;
  context.beginPath();
  context.roundRect(174, 30, 612, 480, 18);
  context.fill();
  context.strokeStyle = "rgba(219, 186, 121, 0.86)";
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = "rgba(108, 199, 183, 0.36)";
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(182, 38, 596, 464, 13);
  context.stroke();

  context.textAlign = "center";
  context.fillStyle = "#f1d99e";
  context.font = "600 18px Georgia, serif";
  context.letterSpacing = "1.5px";
  context.fillText("RIGGING-BALLAST PLANISPHERE", GAME_WIDTH / 2, 70);
  context.fillStyle = "#a9d8c8";
  context.font = "12px system-ui, sans-serif";
  context.letterSpacing = "0.4px";
  context.fillText("Turn the brass sky rings against the fixed pole-star bearing", GAME_WIDTH / 2, 91);

  const { x: centerX, y: centerY } = CELESTIAL_PUZZLE_CENTER;
  drawGlow(centerX, centerY, 177, 177, "rgba(74, 178, 170, 0.12)", 0.82);
  for (let point = 0; point < 24; point += 1) {
    const angle = (point * Math.PI * 2) / 24;
    const inner = 148;
    const outer = point % 2 === 0 ? 164 : 157;
    context.strokeStyle = point % 6 === 0
      ? "rgba(229, 201, 140, 0.9)"
      : "rgba(119, 191, 176, 0.48)";
    context.lineWidth = point % 6 === 0 ? 1.7 : 0.8;
    context.beginPath();
    context.moveTo(centerX + Math.cos(angle) * inner, centerY + Math.sin(angle) * inner);
    context.lineTo(centerX + Math.cos(angle) * outer, centerY + Math.sin(angle) * outer);
    context.stroke();
  }

  for (let index = 0; index < planispherePuzzle.rings.length; index += 1) {
    drawCelestialRing(
      planispherePuzzle.rings[index],
      index,
      centerX,
      centerY,
      planispherePuzzle,
      true
    );
  }
  drawPlanisphereSphere(
    centerX,
    centerY,
    planispherePuzzle.rings[2].angle
  );

  context.save();
  context.setLineDash([4, 5]);
  context.strokeStyle = "rgba(244, 222, 169, 0.72)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(centerX, centerY - 157);
  context.lineTo(centerX, centerY - 40);
  context.stroke();
  context.setLineDash([]);
  context.fillStyle = "#f4dfa5";
  context.beginPath();
  context.moveTo(centerX, centerY - 168);
  context.lineTo(centerX - 6, centerY - 157);
  context.lineTo(centerX + 6, centerY - 157);
  context.closePath();
  context.fill();
  context.font = "600 10px Georgia, serif";
  context.textAlign = "center";
  context.fillText("N", centerX, centerY - 174);
  context.strokeStyle = "#f1d99e";
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(centerX, centerY, 7, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = "#f3dfa8";
  drawStarGlyph(context, centerX, centerY, 4);
  context.restore();

  context.textAlign = "left";
  context.fillStyle = "#b5d8c8";
  context.font = "600 10px system-ui, sans-serif";
  context.letterSpacing = "0.8px";
  context.fillText("CELESTIAL BEARING", 655, 168);
  const selectedRing = planispherePuzzle.rings[planispherePuzzle.selectedRing];
  const bearing = ((selectedRing.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  context.fillStyle = "#f1d99e";
  context.font = "600 16px Georgia, serif";
  context.letterSpacing = "0.4px";
  context.fillText(`${selectedRing.name}`, 655, 192);
  context.fillStyle = "#a9d8c8";
  context.font = "12px system-ui, sans-serif";
  context.letterSpacing = "0px";
  context.fillText(`Bearing ${Math.round((bearing * 180) / Math.PI)}°`, 655, 214);

  for (let index = 0; index < planispherePuzzle.rings.length; index += 1) {
    const selected = planispherePuzzle.selectedRing === index;
    const y = 247 + index * 34;
    context.fillStyle = selected ? "#f1d99e" : "rgba(147, 190, 174, 0.68)";
    context.beginPath();
    context.arc(660, y - 4, selected ? 4 : 3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = selected ? "#f1d99e" : "#9cb9ad";
    context.font = selected ? "600 11px system-ui, sans-serif" : "10px system-ui, sans-serif";
    context.fillText(planispherePuzzle.rings[index].name, 672, y);
  }

  context.strokeStyle = "rgba(188, 155, 94, 0.72)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(654, 354);
  context.lineTo(766, 354);
  context.stroke();
  drawPlanisphereGear(690, 382, 12, ambientTime * 0.3);
  drawPlanisphereGear(727, 390, 8, -ambientTime * 0.4);
  context.strokeStyle = "rgba(188, 155, 94, 0.72)";
  context.beginPath();
  context.moveTo(702, 382);
  context.lineTo(719, 390);
  context.stroke();
  context.fillStyle = "#a9d8c8";
  context.font = "10px system-ui, sans-serif";
  context.fillText("GEARED TO THE BALLAST", 655, 420);

  context.textAlign = "center";
  context.fillStyle = "#e0d1a5";
  context.font = "12px system-ui, sans-serif";
  context.fillText("↑ / ↓ Select ring     ← / → Rotate     Click / drag to turn", GAME_WIDTH / 2, 462);
  context.fillStyle = "#86afa3";
  context.font = "10px system-ui, sans-serif";
  context.fillText("The pole-star stays fixed; the constellations travel with the inner sky.", GAME_WIDTH / 2, 482);
  context.restore();
}

function drawOxygenTank(target, sway) {
  target.save();
  target.translate(-11.5, -30);
  target.rotate(sway);
  target.translate(11.5, 30);

  const tankGradient = target.createLinearGradient(-18, 0, -6, 0);
  tankGradient.addColorStop(0, "#443a2b");
  tankGradient.addColorStop(0.35, "#c29b59");
  tankGradient.addColorStop(0.62, "#80643c");
  tankGradient.addColorStop(1, "#382d24");
  target.fillStyle = tankGradient;
  target.beginPath();
  target.roundRect(-17, -43, 11, 27, 4);
  target.fill();
  target.strokeStyle = "#302a23";
  target.lineWidth = 1.5;
  target.stroke();

  target.fillStyle = "#d1b16e";
  target.fillRect(-14, -46, 5, 4);
  target.fillRect(-13, -48, 3, 2);
  target.strokeStyle = "rgba(35, 38, 34, 0.9)";
  target.lineWidth = 1.5;
  target.beginPath();
  target.moveTo(-17, -37);
  target.lineTo(-6, -37);
  target.moveTo(-17, -23);
  target.lineTo(-6, -23);
  target.stroke();

  target.fillStyle = "#172b2d";
  target.beginPath();
  target.arc(-11.5, -31, 2.3, 0, Math.PI * 2);
  target.fill();
  target.strokeStyle = "#d2b778";
  target.lineWidth = 0.8;
  target.stroke();
  target.beginPath();
  target.moveTo(-11.5, -31);
  target.lineTo(-10.4, -32);
  target.stroke();
  target.restore();
}

function drawExplorerLeg(target, side, swing) {
  target.save();
  target.translate(side * 4, -18);
  target.rotate(swing);
  target.fillStyle = "#182d30";
  target.beginPath();
  target.roundRect(-3.2, -2, 6.4, 13, 3);
  target.fill();
  target.fillStyle = "#30291f";
  target.beginPath();
  target.roundRect(-5, 9, 10, 7, 2);
  target.fill();
  target.strokeStyle = "#b68f58";
  target.lineWidth = 1;
  target.beginPath();
  target.moveTo(-4, 12);
  target.lineTo(4, 12);
  target.stroke();
  target.restore();
}

function drawExplorerArm(target, side, swing) {
  target.save();
  target.translate(side * 8, -33);
  target.rotate(swing);
  target.strokeStyle = "#14363a";
  target.lineWidth = 5;
  target.lineCap = "round";
  target.beginPath();
  target.moveTo(0, 0);
  target.lineTo(side * 4, 10);
  target.stroke();
  target.strokeStyle = "#36786f";
  target.lineWidth = 3;
  target.beginPath();
  target.moveTo(0, 0);
  target.lineTo(side * 4, 10);
  target.stroke();
  target.fillStyle = "#c39a5b";
  target.beginPath();
  target.arc(side * 4, 11, 3.2, 0, Math.PI * 2);
  target.fill();
  target.strokeStyle = "#f0d18a";
  target.lineWidth = 0.8;
  target.stroke();
  target.restore();
}

function drawExplorerSuit(target, breathing, motion) {
  const suitGradient = target.createLinearGradient(-10, -35, 10, -13);
  suitGradient.addColorStop(0, "#397e78");
  suitGradient.addColorStop(0.48, "#1c5555");
  suitGradient.addColorStop(1, "#103238");

  const idleSwing = Math.sin(motion.idlePhase) * 0.035 * motion.idle;
  const walkingLegSwing = Math.sin(motion.walkPhase) * 0.4 * motion.walk;
  const swimmingLegSwing = Math.sin(motion.swimPhase) * 0.24 * motion.swim;
  drawExplorerLeg(target, -1, idleSwing + walkingLegSwing + swimmingLegSwing);
  drawExplorerLeg(target, 1, -idleSwing - walkingLegSwing - swimmingLegSwing);

  target.fillStyle = suitGradient;
  target.beginPath();
  target.roundRect(-10, -36, 20, 23, 6);
  target.fill();
  target.strokeStyle = "#172c2e";
  target.lineWidth = 1.6;
  target.stroke();

  target.strokeStyle = "rgba(219, 180, 103, 0.9)";
  target.lineWidth = 1.4;
  target.beginPath();
  target.moveTo(-8, -19);
  target.lineTo(8, -19);
  target.stroke();
  target.fillStyle = "#c5a15e";
  target.fillRect(-2, -21, 4, 3);

  target.fillStyle = "rgba(132, 218, 198, 0.65)";
  target.fillRect(-4, -31, 8, 7);
  target.fillStyle = `rgba(150, 237, 215, ${0.18 + breathing * 0.2})`;
  target.beginPath();
  target.arc(0, -27.5, 5.2, 0, Math.PI * 2);
  target.fill();
  target.strokeStyle = "rgba(224, 192, 119, 0.88)";
  target.lineWidth = 1;
  target.strokeRect(-4, -31, 8, 7);

  const walkingArmSwing = Math.sin(motion.walkPhase) * 0.42 * motion.walk;
  const swimmingArmStroke = Math.sin(motion.swimPhase + Math.PI / 2) * 0.58 * motion.swim;
  const swimDirectionBias = -motion.directionY * 0.2 * motion.swim;
  drawExplorerArm(
    target,
    -1,
    idleSwing - walkingArmSwing - swimmingArmStroke + swimDirectionBias
  );
  drawExplorerArm(
    target,
    1,
    -idleSwing + walkingArmSwing + swimmingArmStroke + swimDirectionBias
  );
}

function drawDivingHelmet(target, breathing) {
  target.fillStyle = "#392e22";
  target.beginPath();
  target.arc(1, -45, 13.4, 0, Math.PI * 2);
  target.fill();

  const faceGradient = target.createRadialGradient(-1, -48, 1, 2, -44, 10);
  faceGradient.addColorStop(0, "#e1b58a");
  faceGradient.addColorStop(1, "#986e58");
  target.fillStyle = faceGradient;
  target.beginPath();
  target.ellipse(2, -45, 8.5, 9.2, 0, 0, Math.PI * 2);
  target.fill();

  target.fillStyle = "#26383a";
  target.beginPath();
  target.arc(5, -47, 1, 0, Math.PI * 2);
  target.fill();
  target.strokeStyle = "rgba(89, 57, 43, 0.8)";
  target.lineWidth = 1;
  target.beginPath();
  target.moveTo(8, -43);
  target.quadraticCurveTo(10, -41, 7, -40);
  target.stroke();

  const glassGradient = target.createRadialGradient(-4, -52, 1, 1, -45, 13);
  glassGradient.addColorStop(0, `rgba(191, 245, 232, ${0.25 + breathing * 0.08})`);
  glassGradient.addColorStop(0.5, "rgba(104, 190, 196, 0.14)");
  glassGradient.addColorStop(1, "rgba(30, 78, 91, 0.34)");
  target.fillStyle = glassGradient;
  target.beginPath();
  target.arc(1, -45, 10.8, 0, Math.PI * 2);
  target.fill();

  target.strokeStyle = "#d3b16d";
  target.lineWidth = 2.8;
  target.beginPath();
  target.arc(1, -45, 12.1, 0, Math.PI * 2);
  target.stroke();
  target.strokeStyle = "rgba(255, 232, 174, 0.84)";
  target.lineWidth = 0.9;
  target.beginPath();
  target.arc(1, -45, 10.5, -2.35, -1.1);
  target.stroke();

  target.fillStyle = "#b99056";
  target.beginPath();
  target.arc(-11.6, -45, 2.1, 0, Math.PI * 2);
  target.arc(13.6, -45, 2.1, 0, Math.PI * 2);
  target.fill();
  target.fillStyle = "#f2d896";
  target.beginPath();
  target.arc(-11.6, -45, 0.7, 0, Math.PI * 2);
  target.arc(13.6, -45, 0.7, 0, Math.PI * 2);
  target.fill();
}

function drawExplorerCharacter(target, explorer) {
  const breathing = (Math.sin(explorer.animationTime * 2.2 + explorer.animationPhase) + 1) / 2;
  const weights = explorer.animationWeights;
  const idlePhase = explorer.animationTime * 1.45 + explorer.animationPhase;
  const walkPhase = explorer.animationTime * 8.5;
  const swimPhase = explorer.animationTime * 5.2;
  const bob =
    Math.sin(idlePhase) * 1.4 * weights.idle +
    Math.sin(walkPhase * 2) * 0.75 * weights.walk +
    Math.sin(swimPhase) * 2.2 * weights.swim;
  const motion = {
    idle: weights.idle,
    walk: weights.walk,
    swim: weights.swim,
    idlePhase: explorer.animationTime * 2 + explorer.animationPhase,
    walkPhase,
    swimPhase,
    directionY: explorer.animationDirectionY,
  };
  const equipmentSway =
    Math.sin(walkPhase) * 0.035 * weights.walk +
    Math.sin(swimPhase) * 0.05 * weights.swim;

  drawSoftShadow(explorer.x, explorer.y + 1, 17, 4, 0.32);
  target.save();
  target.translate(explorer.x, explorer.y + bob);
  target.scale(explorer.facing, 1);

  drawOxygenTank(target, equipmentSway);
  target.strokeStyle = "#c2a266";
  target.lineWidth = 2;
  target.beginPath();
  target.moveTo(-13, -40);
  target.bezierCurveTo(-8, -43, -9, -34, -6, -32);
  target.stroke();

  drawExplorerSuit(target, breathing, motion);
  drawDivingHelmet(target, breathing);

  target.strokeStyle = "rgba(221, 193, 128, 0.82)";
  target.lineWidth = 1.2;
  target.beginPath();
  target.moveTo(-7, -34);
  target.lineTo(-3, -18);
  target.moveTo(7, -34);
  target.lineTo(3, -18);
  target.stroke();
  target.fillStyle = "#d3ad68";
  target.beginPath();
  target.arc(0, -16, 1.5, 0, Math.PI * 2);
  target.fill();

  target.restore();
}

function renderGameObjects() {
  for (const object of gameObjects) {
    if (typeof object.draw === "function") {
      object.draw(context);
    }
  }
}

function update(deltaTime) {
  updateEnvironment(deltaTime);
  for (const object of gameObjects) {
    if (typeof object.updateAmbient === "function") {
      object.updateAmbient(deltaTime);
    }
  }

  if (currentGameState !== GAME_STATES.PLAYING) {
    return;
  }

  simulationTime += deltaTime;
  updateCelestialPuzzle(starWheel, deltaTime);
  updateCelestialPuzzle(planispherePuzzle, deltaTime);
  if (!isCelestialPuzzleOpen()) {
    for (const object of gameObjects) {
      if (typeof object.update === "function") {
        object.update(deltaTime);
      }
    }
  }
  updateInteractionSystem(deltaTime);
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
  drawGalleon();
  drawShipLighting();
  drawSeafloor();
  drawSeaGrowth();
  drawCoral();
  drawForegroundEnvironment();
  drawPlanisphere();
  drawInteractiveProps();
  renderGameObjects();
  drawStateOverlay();
  drawStarWheelInterface();
  drawPlanisphereInterface();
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

function clearMovementInput() {
  pressedKeys.clear();
  interactionKeyDown = false;
  for (const puzzle of [starWheel, planispherePuzzle]) {
    puzzle.draggingRing = null;
    puzzle.draggingPointerId = null;
    puzzle.lastPointerAngle = null;
  }
  canvas.style.cursor = "";
  canvas.style.touchAction = "";
  player.velocityX = 0;
  player.velocityY = 0;
  player.moving = false;
  player.animationTarget.idle = 1;
  player.animationTarget.walk = 0;
  player.animationTarget.swim = 0;
}

function handleMovementKeyDown(event) {
  const key = event.key.toLowerCase();
  if (isCelestialPuzzleOpen()) {
    handleCelestialPuzzleKeyDown(event);
    return;
  }
  if (key === "e") {
    if (!interactionKeyDown) {
      interactionKeyDown = true;
      interactWithNearbyObject();
    }
    return;
  }
  if (!movementKeys.has(key)) {
    return;
  }
  if (key.startsWith("arrow")) {
    event.preventDefault();
  }
  if (currentGameState === GAME_STATES.PLAYING) {
    pressedKeys.add(key);
  }
}

function handleMovementKeyUp(event) {
  const key = event.key.toLowerCase();
  if (key === "e") {
    interactionKeyDown = false;
    return;
  }
  if (!movementKeys.has(key)) {
    return;
  }
  if (key.startsWith("arrow")) {
    event.preventDefault();
  }
  pressedKeys.delete(key);
}

function setGameState(nextState) {
  if (!Object.values(GAME_STATES).includes(nextState)) {
    throw new Error(`Unknown game state: ${nextState}`);
  }

  clearMovementInput();
  if (nextState !== GAME_STATES.PLAYING) {
    starWheel.open = false;
    planispherePuzzle.open = false;
    starWheel.rotationFlashTime = 0;
    planispherePuzzle.rotationFlashTime = 0;
  }
  nearbyInteractable = null;
  interactionFeedbackText = "";
  interactionFeedbackTime = 0;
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
  resetStarWheel();
  resetCelestialPuzzle(planispherePuzzle);
  nearbyInteractable = null;
  interactionFeedbackText = "";
  interactionFeedbackTime = 0;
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
  clearMovementInput();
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

  initializeEnvironment();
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
  canvas.addEventListener("pointerdown", handlePuzzlePointerDown);
  canvas.addEventListener("pointermove", handlePuzzlePointerMove);
  canvas.addEventListener("pointerup", handlePuzzlePointerUp);
  canvas.addEventListener("pointercancel", handlePuzzlePointerUp);
  canvas.addEventListener("lostpointercapture", handlePuzzlePointerUp);
  window.addEventListener("keydown", handleMovementKeyDown);
  window.addEventListener("keyup", handleMovementKeyUp);
  window.addEventListener("blur", clearMovementInput);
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
  get playerPosition() {
    return { x: player.x, y: player.y };
  },
  get playerAnimation() {
    return {
      mode: player.animationMode,
      facing: player.facing,
      directionX: player.animationDirectionX,
      directionY: player.animationDirectionY,
      time: player.animationTime,
      weights: { ...player.animationWeights },
    };
  },
  get starWheelState() {
    return {
      open: starWheel.open,
      selectedRing: starWheel.selectedRing,
      rings: starWheel.rings.map(ring => ({
        name: ring.name,
        angle: ring.angle,
        targetAngle: ring.targetAngle,
      })),
    };
  },
  get planisphereState() {
    return {
      open: planispherePuzzle.open,
      selectedRing: planispherePuzzle.selectedRing,
      rings: planispherePuzzle.rings.map(ring => ({
        name: ring.name,
        angle: ring.angle,
        targetAngle: ring.targetAngle,
      })),
    };
  },
  get environmentCounts() {
    return {
      dust: environment.dust.length,
      lightMotes: environment.lightMotes.length,
      activeBubbles: environment.bubbles.filter(bubble => bubble.active).length,
      bubbleCapacity: ENVIRONMENT_LIMITS.bubbles,
      debris: environment.debris.length,
    };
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
