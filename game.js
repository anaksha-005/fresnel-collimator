
"use strict";

// ============================================================
// G1027 - FRESNEL COLLIMATOR
// 2D LIGHTHOUSE OPTICAL ALIGNMENT ADVENTURE
// ============================================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const $ = (id) => document.getElementById(id);

const CONFIG = {
  1: {
    name: "The First Beacon",
    duration: 150,
    targetY: 300,
    fog: false,
    spotlight: false,
    requiredAlignment: 94,
    description: "Align both collimator prisms and direct the beam into the target aperture."
  },
  2: {
    name: "The Fogbound Lighthouse",
    duration: 120,
    targetY: 300,
    fog: true,
    spotlight: true,
    requiredAlignment: 94,
    description: "Correct the optical path while moving fog bands and a rotating spotlight challenge your visibility."
  }
};

const W = canvas.width;
const H = canvas.height;

let game = {
  state: "menu",
  level: 1,
  unlockedLevel: 1,
  completedLevels: [],
  score: 0,
  timeLeft: CONFIG[1].duration,
  lastTime: 0,
  elapsed: 0,
  alignment: 0,
  stableTime: 0,
  selectedPrism: 1,
  beamOn: false,
  soundOn: false,
  fogPosition: 0,
  spotlightAngle: -0.7,
  toastTimer: 0,
  particles: []
};

let prisms = [];

const source = { x: 95, y: 300 };
const target = { x: 1000, y: 300 };

const mouse = {
  x: 0,
  y: 0,
  dragging: false,
  draggedPrism: null
};

let animationId = null;

// ============================================================
// DOM ELEMENTS
// ============================================================

const elements = {
  overlay: $("overlay"),
  panelEyebrow: $("panelEyebrow"),
  panelTitle: $("panelTitle"),
  panelText: $("panelText"),
  primaryBtn: $("primaryBtn"),
  secondaryBtn: $("secondaryBtn"),

  currentLevelName: $("currentLevelName"),
  timer: $("timer"),
  alignmentText: $("alignmentText"),
  alignmentMeter: $("alignmentMeter"),
  score: $("score"),
  selectedLabel: $("selectedLabel"),

  levelOneCard: $("levelOneCard"),
  levelTwoCard: $("levelTwoCard"),
  levelOneBtn: $("levelOneBtn"),
  levelTwoBtn: $("levelTwoBtn"),

  selectPrismOne: $("selectPrismOne"),
  selectPrismTwo: $("selectPrismTwo"),
  prismOneAngle: $("prismOneAngle"),
  prismTwoAngle: $("prismTwoAngle"),

  rotateLeft: $("rotateLeft"),
  rotateRight: $("rotateRight"),
  beamToggleBtn: $("beamToggleBtn"),
  pauseBtn: $("pauseBtn"),
  restartBtn: $("restartBtn"),
  menuBtn: $("menuBtn"),
  soundBtn: $("soundBtn"),

  outputCondition: $("outputCondition"),
  apertureResponse: $("apertureResponse"),
  environmentReadout: $("environmentReadout"),
  missionStatus: $("missionStatus"),
  targetStatus: $("targetStatus"),

  toast: $("toast")
};

// ============================================================
// INITIALIZATION
// ============================================================

function createPrisms() {
  prisms = [
    {
      id: 1,
      x: 365,
      y: 390,
      angle: -15,
      width: 30,
      height: 75
    },
    {
      id: 2,
      x: 690,
      y: 210,
      angle: 15,
      width: 30,
      height: 75
    }
  ];
}

function initializeGame() {
  createPrisms();
  updateUI();
  showMenu();

  if (!animationId) {
    animationId = requestAnimationFrame(gameLoop);
  }
}

function resetLevelObjects() {
  createPrisms();

  game.elapsed = 0;
  game.stableTime = 0;
  game.alignment = 0;
  game.beamOn = false;
  game.selectedPrism = 1;
  game.fogPosition = 0;
  game.spotlightAngle = -0.7;
  game.particles = [];
  game.timeLeft = CONFIG[game.level].duration;

  updateUI();
}

// ============================================================
// LEVEL MANAGEMENT
// ============================================================

function startLevel(level) {
  if (level > game.unlockedLevel) {
    showToast("Complete the previous level first.");
    return;
  }

  if (!CONFIG[level]) return;

  game.level = level;
  game.state = "playing";

  resetLevelObjects();
  hideOverlay();

  updateUI();
  showToast("MISSION STARTED — ALIGN THE BEACON");
}

function restartLevel() {
  if (game.state === "menu") {
    startLevel(1);
    return;
  }

  startLevel(game.level);
}

function showMenu() {
  game.state = "menu";
  game.beamOn = false;

  showOverlay(
    "LIGHTHOUSE OPTICAL DIVISION",
    "The Beacon Awaits",
    "You are the lighthouse collimator operator. Direct parallel light rays through two adjustable beacon prisms and into the distant target aperture. Complete Level 1 to unlock the fogbound final mission.",
    "START LEVEL 01",
    "CLOSE",
    () => startLevel(1),
    () => hideOverlay()
  );

  updateUI();
}

function completeLevel() {
  if (game.state !== "playing") return;

  game.state = "completed";
  game.beamOn = false;

  if (!game.completedLevels.includes(game.level)) {
    game.completedLevels.push(game.level);
    game.score += 1000;

    if (game.level === 1) {
      game.unlockedLevel = 2;
    }
  }

  updateUI();

  if (game.level === 1) {
    showOverlay(
      "LEVEL 01 COMPLETE",
      "The First Beacon Is Aligned",
      "Excellent work. Both prism nodes have successfully directed the light into the target aperture. The lighthouse has revealed the next mission. Level 2 is now unlocked.",
      "ENTER LEVEL 02",
      "MAIN MENU",
      () => startLevel(2),
      () => showMenu()
    );
  } else {
    showOverlay(
      "FINAL MISSION COMPLETE",
      "The Lighthouse Is Restored",
      "You successfully mastered the beacon-prism collimator under difficult visibility conditions. Both missions are complete. Your lighthouse is shining across the coast again.",
      "PLAY AGAIN",
      "MAIN MENU",
      () => startLevel(1),
      () => showMenu()
    );
  }
}

function failLevel() {
  if (game.state !== "playing") return;

  game.state = "failed";
  game.beamOn = false;

  updateUI();

  showOverlay(
    "MISSION FAILED",
    "The Beacon Has Lost Alignment",
    "The available operating time has expired. Reposition the prisms, correct their angles, and try again.",
    "RETRY LEVEL",
    "MAIN MENU",
    () => restartLevel(),
    () => showMenu()
  );
}

// ============================================================
// OVERLAY
// ============================================================

function showOverlay(eyebrow, title, text, primary, secondary, primaryAction, secondaryAction) {
  elements.panelEyebrow.textContent = eyebrow;
  elements.panelTitle.textContent = title;
  elements.panelText.textContent = text;

  elements.primaryBtn.textContent = primary;
  elements.secondaryBtn.textContent = secondary;

  elements.primaryBtn.onclick = primaryAction;
  elements.secondaryBtn.onclick = secondaryAction;

  elements.overlay.classList.remove("hidden");
}

function hideOverlay() {
  elements.overlay.classList.add("hidden");
}

// ============================================================
// PAUSE
// ============================================================

function togglePause() {
  if (game.state === "playing") {
    game.state = "paused";
    game.beamOn = false;

    showOverlay(
      "MISSION PAUSED",
      "Take a Moment",
      "Your optical equipment is on standby. Resume when you are ready.",
      "RESUME MISSION",
      "MAIN MENU",
      () => {
        game.state = "playing";
        hideOverlay();
        updateUI();
      },
      () => showMenu()
    );
  } else if (game.state === "paused") {
    game.state = "playing";
    hideOverlay();
  }

  updateUI();
}

// ============================================================
// OPTICAL CALCULATIONS
// ============================================================

function calculateAlignment() {
  const first = prisms[0];
  const second = prisms[1];

  // Ideal optical positions.
  const idealFirstY = 300;
  const idealSecondY = 300;

  // Position error.
  const positionError =
    Math.abs(first.y - idealFirstY) * 0.55 +
    Math.abs(second.y - idealSecondY) * 0.55;

  // Opposing prism angles help produce a parallel output beam.
  const angleError = Math.abs(first.angle + second.angle) * 2.4;

  // Prism spacing should remain within the working range.
  const spacing = second.x - first.x;
  const spacingError = Math.abs(spacing - 325) * 0.06;

  let alignment = 100 - positionError - angleError - spacingError;

  // Environmental challenges.
  const environmentPenalty = getEnvironmentalPenalty();

  alignment -= environmentPenalty;

  return Math.max(0, Math.min(100, alignment));
}

function getEnvironmentalPenalty() {
  if (game.level !== 2) return 0;

  const first = prisms[0];
  const second = prisms[1];

  let penalty = 0;

  // Moving fog band.
  const fogDistance = Math.abs(
    ((first.x + second.x) / 2) - game.fogPosition
  );

  if (fogDistance < 95) {
    penalty += (95 - fogDistance) * 0.12;
  }

  // Rotating spotlight visibility.
  const beamDirection = Math.atan2(
    target.y - source.y,
    target.x - source.x
  );

  const spotlightDifference = Math.abs(
    normalizeAngle(beamDirection - game.spotlightAngle)
  );

  if (spotlightDifference > 0.65) {
    penalty += Math.min(20, (spotlightDifference - 0.65) * 25);
  }

  return penalty;
}

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function getOutputRay() {
  const first = prisms[0];
  const second = prisms[1];

  const totalAngle = (first.angle + second.angle) * Math.PI / 180;

  const outputY =
    second.y + Math.tan(totalAngle) * (target.x - second.x);

  return {
    x: target.x,
    y: outputY
  };
}

function isBeamAligned() {
  const output = getOutputRay();

  return (
    game.alignment >= CONFIG[game.level].requiredAlignment &&
    Math.abs(output.y - target.y) <= 32
  );
}

// ============================================================
// PRISM CONTROLS
// ============================================================

function selectPrism(id) {
  game.selectedPrism = id;
  updateUI();
}

function rotateSelected(direction) {
  if (game.state !== "playing") return;

  const prism = prisms[game.selectedPrism - 1];

  if (!prism) return;

  prism.angle += direction * 2;
  prism.angle = Math.max(-65, Math.min(65, prism.angle));

  updateUI();
}

function movePrism(id, x, y) {
  const prism = prisms[id - 1];

  if (!prism) return;

  prism.x = Math.max(180, Math.min(850, x));
  prism.y = Math.max(100, Math.min(500, y));
}

function toggleBeam() {
  if (game.state !== "playing") return;

  game.beamOn = !game.beamOn;

  elements.beamToggleBtn.textContent = game.beamOn
    ? "DISABLE BEAM"
    : "ACTIVATE BEAM";

  showToast(
    game.beamOn
      ? "COLLIMATOR BEAM ACTIVATED"
      : "COLLIMATOR BEAM DISABLED"
  );
}

// ============================================================
// CANVAS POINTER CONTROLS
// ============================================================

function getCanvasPosition(event) {
  const rect = canvas.getBoundingClientRect();

  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height)
  };
}

canvas.addEventListener("pointerdown", (event) => {
  if (game.state !== "playing") return;

  const position = getCanvasPosition(event);

  for (const prism of prisms) {
    const dx = position.x - prism.x;
    const dy = position.y - prism.y;

    if (Math.abs(dx) < 42 && Math.abs(dy) < 52) {
      mouse.dragging = true;
      mouse.draggedPrism = prism.id;
      game.selectedPrism = prism.id;

      canvas.setPointerCapture(event.pointerId);
      updateUI();
      break;
    }
  }
});

canvas.addEventListener("pointermove", (event) => {
  if (!mouse.dragging || game.state !== "playing") return;

  const position = getCanvasPosition(event);

  movePrism(
    mouse.draggedPrism,
    position.x,
    position.y
  );
});

function stopDragging() {
  mouse.dragging = false;
  mouse.draggedPrism = null;
}

canvas.addEventListener("pointerup", stopDragging);
canvas.addEventListener("pointercancel", stopDragging);
canvas.addEventListener("lostpointercapture", stopDragging);

// ============================================================
// KEYBOARD CONTROLS
// ============================================================

document.addEventListener("keydown", (event) => {
  if (event.repeat) return;

  if (event.key === "Escape") {
    if (game.state === "playing" || game.state === "paused") {
      showMenu();
    }
    return;
  }

  if (game.state !== "playing" && game.state !== "paused") return;

  switch (event.key.toLowerCase()) {
    case "a":
      rotateSelected(-1);
      break;

    case "d":
      rotateSelected(1);
      break;

    case "1":
      selectPrism(1);
      break;

    case "2":
      selectPrism(2);
      break;

    case " ":
      event.preventDefault();
      if (game.state === "playing") toggleBeam();
      break;

    case "p":
      togglePause();
      break;

    case "r":
      restartLevel();
      break;

    case "arrowleft":
      rotateSelected(-1);
      break;

    case "arrowright":
      rotateSelected(1);
      break;
  }
});

// ============================================================
// UI UPDATE
// ============================================================

function updateUI() {
  const config = CONFIG[game.level];

  elements.currentLevelName.textContent = config.name;
  elements.timer.textContent = formatTime(game.timeLeft);

  elements.alignmentText.textContent =
    `${Math.round(game.alignment)}%`;

  elements.alignmentMeter.style.width =
    `${game.alignment}%`;

  elements.score.textContent =
    String(game.score).padStart(5, "0");

  elements.selectedLabel.textContent =
    `PRISM ${game.selectedPrism}`;

  elements.prismOneAngle.textContent =
    `${prisms[0].angle.toFixed(0)}°`;

  elements.prismTwoAngle.textContent =
    `${prisms[1].angle.toFixed(0)}°`;

  elements.selectPrismOne.classList.toggle(
    "selected",
    game.selectedPrism === 1
  );

  elements.selectPrismTwo.classList.toggle(
    "selected",
    game.selectedPrism === 2
  );

  elements.levelOneCard.classList.toggle(
    "active",
    game.level === 1
  );

  elements.levelTwoCard.classList.toggle(
    "active",
    game.level === 2
  );

  elements.levelOneBtn.disabled = false;
  elements.levelTwoBtn.disabled = game.unlockedLevel < 2;

  elements.levelOneBtn.textContent =
    game.completedLevels.includes(1)
      ? "REPLAY LEVEL 01"
      : "OPEN LEVEL 01";

  elements.levelTwoBtn.textContent =
    game.completedLevels.includes(2)
      ? "REPLAY LEVEL 02"
      : game.unlockedLevel >= 2
        ? "OPEN LEVEL 02"
        : "LOCKED";

  elements.beamToggleBtn.textContent = game.beamOn
    ? "DISABLE BEAM"
    : "ACTIVATE BEAM";

  elements.pauseBtn.textContent =
    game.state === "paused" ? "RESUME" : "PAUSE";

  const aligned = isBeamAligned();

  elements.outputCondition.textContent =
    game.alignment >= 85 ? "NEAR COLLIMATION" : "OUT OF COLLIMATION";

  elements.apertureResponse.textContent =
    aligned ? "TARGET RECEIVING" : "NO TARGET LOCK";

  elements.environmentReadout.textContent =
    game.level === 1
      ? "CLEAR COASTAL AIR"
      : "FOG / ROTATING LIGHT";

  elements.missionStatus.textContent =
    game.state === "completed"
      ? "MISSION COMPLETE"
      : game.state === "failed"
        ? "MISSION FAILED"
        : game.state === "paused"
          ? "PAUSED"
          : game.state === "playing"
            ? "IN PROGRESS"
            : "STANDBY";

  elements.targetStatus.textContent =
    aligned ? "APERTURE ALIGNED" : "ALIGNMENT REQUIRED";
}

function formatTime(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safe / 60);
  const remaining = safe % 60;

  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

// ============================================================
// TOAST
// ============================================================

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  game.toastTimer = 2;
}

// ============================================================
// GAME LOOP
// ============================================================

function gameLoop(timestamp) {
  const delta = game.lastTime
    ? Math.min((timestamp - game.lastTime) / 1000, 0.05)
    : 0;

  game.lastTime = timestamp;

  updateGame(delta);
  drawGame();

  animationId = requestAnimationFrame(gameLoop);
}

function updateGame(delta) {
  if (game.toastTimer > 0) {
    game.toastTimer -= delta;

    if (game.toastTimer <= 0) {
      elements.toast.classList.remove("show");
    }
  }

  if (game.state !== "playing") return;

  game.elapsed += delta;
  game.timeLeft -= delta;

  if (game.level === 2) {
    game.fogPosition =
      500 + Math.sin(game.elapsed * 0.65) * 300;

    game.spotlightAngle =
      -0.7 + Math.sin(game.elapsed * 0.45) * 0.75;
  }

  game.alignment = calculateAlignment();

  if (game.beamOn && isBeamAligned()) {
    game.stableTime += delta;
  } else {
    game.stableTime = 0;
  }

  if (game.stableTime >= 2) {
    completeLevel();
  }

  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    failLevel();
  }

  updateUI();
}

// ============================================================
// DRAWING HELPERS
// ============================================================

function drawGame() {
  ctx.clearRect(0, 0, W, H);

  drawBackground();
  drawOcean();
  drawLighthouse();
  drawEnvironment();
  drawOpticalEquipment();
  drawTarget();
  drawSource();
  drawPrisms();
  drawBeam();
  drawLabels();
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, H);

  gradient.addColorStop(0, "#d9d1bd");
  gradient.addColorStop(0.55, "#c8c5b1");
  gradient.addColorStop(1, "#aeb6a3");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  // Distant sky.
  ctx.fillStyle = "rgba(255, 248, 224, 0.45)";
  ctx.fillRect(0, 0, W, 240);

  // Sun.
  ctx.beginPath();
  ctx.arc(900, 105, 39, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(246, 221, 165, 0.75)";
  ctx.fill();

  // Distant coastal silhouettes.
  ctx.fillStyle = "#8d9a85";
  ctx.beginPath();
  ctx.moveTo(0, 270);
  ctx.lineTo(120, 215);
  ctx.lineTo(220, 250);
  ctx.lineTo(350, 195);
  ctx.lineTo(480, 260);
  ctx.lineTo(600, 210);
  ctx.lineTo(760, 255);
  ctx.lineTo(900, 200);
  ctx.lineTo(1100, 250);
  ctx.lineTo(1100, 350);
  ctx.lineTo(0, 350);
  ctx.closePath();
  ctx.fill();

  // Fine atmospheric grid.
  ctx.strokeStyle = "rgba(68, 81, 62, 0.09)";
  ctx.lineWidth = 1;

  for (let x = 0; x < W; x += 55) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
}

function drawOcean() {
  const oceanGradient = ctx.createLinearGradient(0, 350, 0, H);
  oceanGradient.addColorStop(0, "#637c72");
  oceanGradient.addColorStop(1, "#304d47");

  ctx.fillStyle = oceanGradient;
  ctx.fillRect(0, 350, W, H - 350);

  ctx.strokeStyle = "rgba(230, 220, 184, 0.25)";
  ctx.lineWidth = 2;

  for (let i = 0; i < 12; i++) {
    const y = 365 + i * 22;

    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      250, y - 8,
      430, y + 8,
      650, y
    );
    ctx.bezierCurveTo(
      800, y - 5,
      970, y + 5,
      1100, y
    );
    ctx.stroke();
  }
}

function drawLighthouse() {
  // Island platform.
  ctx.fillStyle = "#716c56";
  ctx.beginPath();
  ctx.moveTo(760, 350);
  ctx.lineTo(840, 305);
  ctx.lineTo(1060, 305);
  ctx.lineTo(1100, 360);
  ctx.lineTo(1100, 390);
  ctx.lineTo(760, 390);
  ctx.closePath();
  ctx.fill();

  // Tower.
  ctx.fillStyle = "#eee7d6";
  ctx.beginPath();
  ctx.moveTo(895, 300);
  ctx.lineTo(915, 115);
  ctx.lineTo(965, 115);
  ctx.lineTo(985, 300);
  ctx.closePath();
  ctx.fill();

  // Tower stripes.
  ctx.fillStyle = "#9b5140";
  ctx.fillRect(906, 205, 68, 19);
  ctx.fillRect(913, 270, 61, 13);

  // Lantern room.
  ctx.fillStyle = "#37493b";
  ctx.fillRect(907, 95, 67, 29);

  ctx.fillStyle = "#e7c77f";
  ctx.fillRect(914, 101, 53, 14);

  // Roof.
  ctx.fillStyle = "#5b4934";
  ctx.beginPath();
  ctx.moveTo(899, 95);
  ctx.lineTo(940, 65);
  ctx.lineTo(981, 95);
  ctx.closePath();
  ctx.fill();

  // Small door.
  ctx.fillStyle = "#4e4635";
  ctx.fillRect(927, 272, 24, 28);

  // Tower base.
  ctx.fillStyle = "#5b604d";
  ctx.fillRect(880, 300, 120, 12);
}

function drawEnvironment() {
  if (game.level === 2) {
    drawFogBands();
    drawSpotlight();
  }
}

function drawFogBands() {
  for (let i = 0; i < 3; i++) {
    const x = game.fogPosition + i * 150 - 120;

    const gradient = ctx.createLinearGradient(x, 0, x + 110, 0);
    gradient.addColorStop(0, "rgba(238, 239, 220, 0)");
    gradient.addColorStop(0.5, "rgba(238, 239, 220, 0.48)");
    gradient.addColorStop(1, "rgba(238, 239, 220, 0)");

    ctx.fillStyle = gradient;
    ctx.fillRect(x, 80 + i * 100, 110, 390);
  }

  ctx.fillStyle = "rgba(236, 237, 217, 0.12)";
  ctx.fillRect(0, 250, W, 110);
}

function drawSpotlight() {
  const centerX = 940;
  const centerY = 110;
  const length = 650;
  const spread = 0.24;

  ctx.save();
  ctx.globalAlpha = 0.2;

  ctx.fillStyle = "#fff1b9";
  ctx.beginPath();
  ctx.moveTo(centerX, centerY);
  ctx.lineTo(
    centerX + Math.cos(game.spotlightAngle - spread) * length,
    centerY + Math.sin(game.spotlightAngle - spread) * length
  );
  ctx.lineTo(
    centerX + Math.cos(game.spotlightAngle + spread) * length,
    centerY + Math.sin(game.spotlightAngle + spread) * length
  );
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// ============================================================
// OPTICAL EQUIPMENT
// ============================================================

function drawOpticalEquipment() {
  // Workbench.
  ctx.fillStyle = "#574c3b";
  ctx.fillRect(130, 485, 710, 16);

  ctx.fillStyle = "#806c4b";
  ctx.fillRect(145, 501, 12, 50);
  ctx.fillRect(810, 501, 12, 50);

  // Measuring scale.
  ctx.strokeStyle = "rgba(48, 55, 42, 0.55)";
  ctx.lineWidth = 1;

  for (let x = 150; x <= 820; x += 25) {
    ctx.beginPath();
    ctx.moveTo(x, 485);
    ctx.lineTo(x, x % 50 === 0 ? 470 : 477);
    ctx.stroke();
  }

  // Optical route guide.
  ctx.setLineDash([5, 8]);
  ctx.strokeStyle = "rgba(255, 248, 213, 0.55)";
  ctx.beginPath();
  ctx.moveTo(source.x, source.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

// ============================================================
// PRISM DRAWING
// ============================================================

function drawPrisms() {
  for (const prism of prisms) {
    ctx.save();
    ctx.translate(prism.x, prism.y);
    ctx.rotate(prism.angle * Math.PI / 180);

    // Selected glow.
    if (game.selectedPrism === prism.id) {
      ctx.shadowColor = "#e7b955";
      ctx.shadowBlur = 20;
    }

    // Prism body.
    ctx.fillStyle = "#9c7742";
    ctx.beginPath();
    ctx.moveTo(0, -prism.height / 2);
    ctx.lineTo(prism.width / 2, 0);
    ctx.lineTo(0, prism.height / 2);
    ctx.lineTo(-prism.width / 2, 0);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;

    // Inner glass.
    ctx.fillStyle = "#d8e2c9";
    ctx.beginPath();
    ctx.moveTo(0, -prism.height / 2 + 9);
    ctx.lineTo(prism.width / 2 - 5, 0);
    ctx.lineTo(0, prism.height / 2 - 9);
    ctx.lineTo(-prism.width / 2 + 5, 0);
    ctx.closePath();
    ctx.fill();

    // Highlight.
    ctx.strokeStyle = "rgba(255, 255, 235, 0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -22);
    ctx.lineTo(5, 22);
    ctx.stroke();

    // Center point.
    ctx.fillStyle = "#55432b";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Prism label.
    ctx.fillStyle = "#263d32";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(`P${prism.id}`, prism.x, prism.y - 54);

    // Angle indicator.
    ctx.fillStyle = "#7b6541";
    ctx.font = "10px monospace";
    ctx.fillText(`${prism.angle.toFixed(0)}°`, prism.x, prism.y + 58);

    // Selection ring.
    if (game.selectedPrism === prism.id) {
      ctx.strokeStyle = "rgba(191, 144, 63, 0.85)";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(prism.x, prism.y, 49, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

// ============================================================
// BEAM DRAWING
// ============================================================

function drawBeam() {
  if (!game.beamOn) {
    drawInactiveBeamGuide();
    return;
  }

  const first = prisms[0];
  const second = prisms[1];
  const output = getOutputRay();

  const segments = [
    [source.x, source.y, first.x, first.y],
    [first.x, first.y, second.x, second.y],
    [second.x, second.y, output.x, output.y]
  ];

  ctx.save();

  ctx.lineCap = "round";

  for (const segment of segments) {
    ctx.beginPath();
    ctx.moveTo(segment[0], segment[1]);
    ctx.lineTo(segment[2], segment[3]);

    ctx.strokeStyle = "rgba(255, 229, 148, 0.22)";
    ctx.lineWidth = 17;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(segment[0], segment[1]);
    ctx.lineTo(segment[2], segment[3]);

    ctx.strokeStyle = "#fff1b7";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(segment[0], segment[1]);
    ctx.lineTo(segment[2], segment[3]);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }

  ctx.restore();

  // Output alignment indicator.
  ctx.fillStyle = isBeamAligned() ? "#5d9c64" : "#b85e46";
  ctx.beginPath();
  ctx.arc(output.x, output.y, 7, 0, Math.PI * 2);
  ctx.fill();
}

function drawInactiveBeamGuide() {
  ctx.save();
  ctx.setLineDash([7, 8]);
  ctx.strokeStyle = "rgba(255, 245, 210, 0.45)";
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.moveTo(source.x, source.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();

  ctx.restore();
}

// ============================================================
// SOURCE
// ============================================================

function drawSource() {
  // Beacon base.
  ctx.fillStyle = "#354c3c";
  ctx.fillRect(48, 267, 75, 66);

  ctx.fillStyle = "#b28a49";
  ctx.fillRect(59, 278, 53, 44);

  // Emitter.
  ctx.fillStyle = "#fff0b4";
  ctx.beginPath();
  ctx.arc(source.x, source.y, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#fff4c6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(source.x, source.y, 20, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#263d32";
  ctx.font = "bold 11px monospace";
  ctx.textAlign = "center";
  ctx.fillText("BEACON", source.x, 350);
}

// ============================================================
// TARGET APERTURE
// ============================================================

function drawTarget() {
  ctx.save();

  // Target stand.
  ctx.fillStyle = "#4c4938";
  ctx.fillRect(990, 245, 12, 115);

  // Outer ring.
  ctx.strokeStyle = "#a67c3d";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(target.x, target.y, 27, 55, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Inner ring.
  ctx.strokeStyle = "#f6e6b4";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(target.x, target.y, 17, 42, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Aperture.
  ctx.fillStyle = "#283c31";
  ctx.beginPath();
  ctx.ellipse(target.x, target.y, 9, 32, 0, 0, Math.PI * 2);
  ctx.fill();

  // Target center.
  ctx.strokeStyle = "#e8c77c";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(target.x - 40, target.y);
  ctx.lineTo(target.x + 40, target.y);
  ctx.stroke();

  ctx.restore();

  ctx.fillStyle = "#273c30";
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.fillText("TARGET", target.x, 390);
}

// ============================================================
// CANVAS LABELS
// ============================================================

function drawLabels() {
  ctx.textAlign = "left";

  ctx.fillStyle = "rgba(38, 61, 50, 0.75)";
  ctx.font = "10px monospace";
  ctx.fillText("COASTAL LIGHTHOUSE / OPTICAL WORKBENCH", 22, 25);

  ctx.fillStyle = "rgba(38, 61, 50, 0.75)";
  ctx.fillText(
    game.level === 1
      ? "ENVIRONMENT: CLEAR"
      : "ENVIRONMENT: FOG ACTIVE",
    22,
    43
  );

  ctx.fillStyle = "rgba(255, 248, 222, 0.9)";
  ctx.fillText("OPTICAL PATH", 420, 535);
}

// ============================================================
// BUTTON EVENTS
// ============================================================

elements.levelOneBtn.addEventListener("click", () => {
  startLevel(1);
});

elements.levelTwoBtn.addEventListener("click", () => {
  startLevel(2);
});

elements.selectPrismOne.addEventListener("click", () => {
  selectPrism(1);
});

elements.selectPrismTwo.addEventListener("click", () => {
  selectPrism(2);
});

elements.rotateLeft.addEventListener("click", () => {
  rotateSelected(-1);
});

elements.rotateRight.addEventListener("click", () => {
  rotateSelected(1);
});

elements.beamToggleBtn.addEventListener("click", toggleBeam);

elements.pauseBtn.addEventListener("click", togglePause);

elements.restartBtn.addEventListener("click", restartLevel);

elements.menuBtn.addEventListener("click", showMenu);

elements.soundBtn.addEventListener("click", () => {
  game.soundOn = !game.soundOn;

  elements.soundBtn.textContent =
    game.soundOn ? "SOUND: ON" : "SOUND: OFF";

  showToast(
    game.soundOn
      ? "SOUND ENABLED"
      : "SOUND DISABLED"
  );
});

// ============================================================
// START GAME
// ============================================================

initializeGame();