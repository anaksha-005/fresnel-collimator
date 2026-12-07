
"use strict";

// ============================================================
// G1027 - FRESNEL COLLIMATOR
// 2D HTML5 Canvas Adventure Game
// ============================================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const W = canvas.width;
const H = canvas.height;

const $ = (id) => document.getElementById(id);

const ui = {
  levelBadge: $("levelBadge"),
  soundBtn: $("soundBtn"),
  hudLevel: $("hudLevel"),
  timer: $("timer"),
  score: $("score"),
  alignmentMeter: $("alignmentMeter"),
  alignmentText: $("alignmentText"),
  targetStatus: $("targetStatus"),
  toast: $("toast"),
  overlay: $("overlay"),
  panelEyebrow: $("panelEyebrow"),
  panelTitle: $("panelTitle"),
  panelText: $("panelText"),
  primaryBtn: $("primaryBtn"),
  secondaryBtn: $("secondaryBtn")
};

// ------------------------------------------------------------
// GAME CONSTANTS
// ------------------------------------------------------------

const COLORS = {
  background: "#061521",
  cyan: "#4de5ed",
  cyanSoft: "#9afaff",
  gold: "#ffc66d",
  white: "#f4fbff",
  muted: "#91aebd",
  red: "#ff667b",
  green: "#6ce5a2",
  dark: "#102a3a"
};

const LEVELS = {
  1: {
    name: "Beacon Calibration",
    duration: 100,
    source: { x: 105, y: 310 },
    target: { x: 885, y: 310 },
    nodes: [
      { x: 350, y: 375, angle: -13, width: 30 },
      { x: 630, y: 245, angle: 9, width: 30 }
    ],
    fog: false,
    spotlight: false,
    description: "Learn to direct the lighthouse beam through two prism nodes."
  },
  2: {
    name: "The Fogbound Lighthouse",
    duration: 135,
    source: { x: 105, y: 310 },
    target: { x: 885, y: 310 },
    nodes: [
      { x: 345, y: 385, angle: -16, width: 28 },
      { x: 635, y: 235, angle: 12, width: 28 }
    ],
    fog: true,
    spotlight: true,
    description: "Navigate moving refraction bands and a rotating spotlight."
  }
};

// ------------------------------------------------------------
// GAME STATE
// ------------------------------------------------------------

let game = {
  state: "menu",
  level: 1,
  score: 0,
  timeLeft: 100,
  nodes: [],
  source: { x: 105, y: 310 },
  target: { x: 885, y: 310 },
  selectedNode: 0,
  beamOn: true,
  alignment: 0,
  alignedTime: 0,
  completionTime: 0,
  lastTime: 0,
  elapsed: 0,
  soundOn: true,
  audioContext: null,
  fogBands: [],
  spotlightAngle: 0,
  particles: [],
  toastTime: 0,
  toastMessage: "",
  lastWarning: 0,
  levelScores: {},
  pointerDown: false,
  dragNode: -1,
  mouse: { x: 0, y: 0 },
  finalScore: 0
};

// ------------------------------------------------------------
// INITIALIZATION
// ------------------------------------------------------------

function createLevel(levelNumber) {
  const config = LEVELS[levelNumber];

  game.level = levelNumber;
  game.timeLeft = config.duration;
  game.source = { ...config.source };
  game.target = { ...config.target };
  game.nodes = config.nodes.map((node) => ({ ...node }));
  game.selectedNode = 0;
  game.beamOn = true;
  game.alignment = 0;
  game.alignedTime = 0;
  game.completionTime = 0;
  game.elapsed = 0;
  game.lastWarning = 0;
  game.dragNode = -1;
  game.pointerDown = false;

  game.fogBands = [
    { x: 440, y: 110, width: 95, height: 410, speed: 35, phase: 0 },
    { x: 720, y: 130, width: 110, height: 390, speed: -27, phase: 2 }
  ];

  game.particles = [];

  for (let i = 0; i < 35; i++) {
    game.particles.push({
      x: Math.random() * W,
      y: Math.random() * H,
      size: 1 + Math.random() * 2,
      speed: 8 + Math.random() * 20,
      alpha: 0.15 + Math.random() * 0.35
    });
  }

  updateHUD();
}

function startLevel(levelNumber) {
  createLevel(levelNumber);
  game.state = "playing";
  hideOverlay();
  showToast("ALIGN THE PRISMS TO COLLIMATE THE BEAM");
  playTone(550, 0.12);
}

function restartLevel() {
  const currentLevel = game.level;
  startLevel(currentLevel);
  game.score = game.levelScores[currentLevel] || 0;
  updateHUD();
}

function mainMenu() {
  game.state = "menu";
  showMenu();
}

// ------------------------------------------------------------
// OVERLAY MANAGEMENT
// ------------------------------------------------------------

function showOverlay(eyebrow, title, text, primaryLabel, primaryAction,
                     secondaryLabel, secondaryAction) {
  ui.panelEyebrow.textContent = eyebrow;
  ui.panelTitle.textContent = title;
  ui.panelText.textContent = text;
  ui.primaryBtn.textContent = primaryLabel;
  ui.secondaryBtn.textContent = secondaryLabel;

  ui.primaryBtn.onclick = primaryAction;
  ui.secondaryBtn.onclick = secondaryAction;

  ui.overlay.classList.remove("hidden");
}

function hideOverlay() {
  ui.overlay.classList.add("hidden");
}

function showMenu() {
  showOverlay(
    "COASTAL OPTICS DIVISION",
    "FRESNEL COLLIMATOR",
    "A lighthouse beacon has lost its focus. Guide the light through the prism assemblies and align parallel rays with the target aperture. Complete both calibration missions.",
    "START LEVEL 1",
    () => startLevel(1),
    "HOW TO PLAY",
    showInstructions
  );
}

function showInstructions() {
  showOverlay(
    "FIELD MANUAL",
    "HOW TO PLAY",
    "DRAG: Move a prism node. A / D or arrow keys: Rotate the selected prism. W / S: Adjust beam width. 1 / 2: Select a prism. SPACE: Switch the beam on or off. P: Pause. R: Restart. ESC: Return to the menu. Align the beam with the target aperture and hold the alignment until calibration completes.",
    "START LEVEL 1",
    () => startLevel(1),
    "BACK TO MENU",
    showMenu
  );
}

function pauseGame() {
  if (game.state !== "playing") return;

  game.state = "paused";

  showOverlay(
    "MISSION PAUSED",
    "TAKE A BREATHER",
    "Your lighthouse calibration is on hold. Your remaining time and prism positions are preserved.",
    "RESUME",
    () => {
      game.state = "playing";
      hideOverlay();
      game.lastTime = performance.now();
    },
    "RESTART LEVEL",
    restartLevel
  );
}

function completeLevel() {
  if (game.state !== "playing") return;

  game.state = "complete";

  const timeBonus = Math.floor(game.timeLeft * 12);
  const precisionBonus = Math.floor(game.alignment * 8);
  const levelBonus = game.level === 1 ? 500 : 1000;
  const earned = levelBonus + timeBonus + precisionBonus;

  game.score += earned;
  game.levelScores[game.level] = game.score;
  game.finalScore = game.score;

  playTone(880, 0.2);
  playTone(1100, 0.25);

  if (game.level === 1) {
    showOverlay(
      "CALIBRATION SUCCESSFUL",
      "BEACON RESTORED",
      `Level 1 completed! Your beam has been successfully collimated. Points earned: ${earned}. The advanced fogbound lighthouse mission is now available.`,
      "START LEVEL 2",
      () => startLevel(2),
      "MAIN MENU",
      mainMenu
    );
  } else {
    showOverlay(
      "MISSION ACCOMPLISHED",
      "LIGHTHOUSE MASTER",
      `Both missions completed! You mastered the beacon-prism collimator. Final score: ${game.score}.`,
      "PLAY AGAIN",
      () => {
        game.score = 0;
        game.levelScores = {};
        startLevel(1);
      },
      "MAIN MENU",
      mainMenu
    );
  }

  updateHUD();
}

function failLevel(reason) {
  if (game.state !== "playing") return;

  game.state = "failed";
  playTone(180, 0.35);

  showOverlay(
    "MISSION FAILED",
    "BEACON OUT OF ALIGNMENT",
    `${reason} Your score is ${game.score}. Adjust the prism positions and angles carefully, then try again.`,
    "RETRY LEVEL",
    restartLevel,
    "MAIN MENU",
    mainMenu
  );
}

// ------------------------------------------------------------
// TOAST AND HUD
// ------------------------------------------------------------

function showToast(message) {
  game.toastMessage = message;
  game.toastTime = 2.5;
  ui.toast.textContent = message;
  ui.toast.classList.add("visible");
}

function updateToast(dt) {
  if (game.toastTime > 0) {
    game.toastTime -= dt;

    if (game.toastTime <= 0) {
      ui.toast.classList.remove("visible");
    }
  }
}

function formatTime(seconds) {
  const safeSeconds = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remaining = safeSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

function updateHUD() {
  ui.hudLevel.textContent = `LEVEL ${game.level}`;
  ui.levelBadge.textContent = `LEVEL ${game.level}`;
  ui.timer.textContent = formatTime(game.timeLeft);
  ui.score.textContent = Math.floor(game.score).toLocaleString();
  ui.alignmentMeter.style.width = `${Math.max(0, Math.min(100, game.alignment))}%`;
  ui.alignmentText.textContent = `${Math.round(game.alignment)}%`;

  if (game.alignment >= 94) {
    ui.targetStatus.textContent = "TARGET LOCKED";
    ui.targetStatus.style.color = COLORS.green;
  } else if (game.alignment >= 65) {
    ui.targetStatus.textContent = "NEAR ALIGNMENT";
    ui.targetStatus.style.color = COLORS.gold;
  } else {
    ui.targetStatus.textContent = "ALIGN BEAM";
    ui.targetStatus.style.color = COLORS.muted;
  }

  ui.timer.style.color = game.timeLeft <= 15 ? COLORS.red : "";
}

function updateSoundButton() {
  ui.soundBtn.textContent = game.soundOn ? "SOUND ON" : "SOUND OFF";
  ui.soundBtn.setAttribute("aria-pressed", String(game.soundOn));
}

// ------------------------------------------------------------
// AUDIO
// ------------------------------------------------------------

function playTone(frequency, duration) {
  if (!game.soundOn) return;

  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!game.audioContext) {
      game.audioContext = new AudioContextClass();
    }

    if (game.audioContext.state === "suspended") {
      game.audioContext.resume();
    }

    const oscillator = game.audioContext.createOscillator();
    const gain = game.audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = frequency;

    gain.gain.setValueAtTime(0.0001, game.audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.07,
      game.audioContext.currentTime + 0.02
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      game.audioContext.currentTime + duration
    );

    oscillator.connect(gain);
    gain.connect(game.audioContext.destination);

    oscillator.start();
    oscillator.stop(game.audioContext.currentTime + duration);
  } catch (error) {
    // Audio is optional; gameplay continues without it.
  }
}

ui.soundBtn.addEventListener("click", () => {
  game.soundOn = !game.soundOn;
  updateSoundButton();

  if (game.soundOn) playTone(620, 0.1);
});

// ------------------------------------------------------------
// GEOMETRY AND COLLIMATOR CALCULATIONS
// ------------------------------------------------------------

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getPrismDeviation(node) {
  // Each prism redirects the beam according to its rotation.
  return node.angle * 0.72;
}

function getBeamPath() {
  const points = [{ ...game.source }];
  let current = { ...game.source };
  let direction = 0;

  for (const node of game.nodes) {
    const next = { x: node.x, y: node.y };

    points.push(next);

    direction += getPrismDeviation(node);
    current = next;
  }

  const targetX = game.target.x;
  const finalDistance = targetX - current.x;
  const finalY = current.y + Math.tan(direction * Math.PI / 180) * finalDistance;

  points.push({ x: targetX, y: finalY });

  return points;
}

function getAlignment() {
  const nodes = game.nodes;

  if (nodes.length !== 2) return 0;

  // The ideal arrangement creates a straight, horizontal output beam.
  const angleError = Math.abs(nodes[0].angle * 0.72 + nodes[1].angle * 0.72);

  const firstSegmentSlope = Math.abs(
    (nodes[0].y - game.source.y) /
    Math.max(1, nodes[0].x - game.source.x)
  );

  const secondSegmentSlope = Math.abs(
    (nodes[1].y - nodes[0].y) /
    Math.max(1, nodes[1].x - nodes[0].x)
  );

  const outputY =
    nodes[1].y +
    Math.tan(
      (nodes[0].angle * 0.72 + nodes[1].angle * 0.72) * Math.PI / 180
    ) * (game.target.x - nodes[1].x);

  const outputError = Math.abs(outputY - game.target.y);

  const spacingError = Math.abs(
    (nodes[1].x - nodes[0].x) - 280
  );

  const verticalError = Math.abs(
    ((nodes[0].y + nodes[1].y) / 2) - 310
  );

  let quality = 100;

  quality -= angleError * 1.35;
  quality -= outputError * 0.12;
  quality -= spacingError * 0.035;
  quality -= verticalError * 0.025;
  quality -= firstSegmentSlope * 2;
  quality -= secondSegmentSlope * 2;

  // Sea fog causes additional refraction in Level 2.
  if (LEVELS[game.level].fog) {
    const fogPenalty = getFogPenalty();
    quality -= fogPenalty;
  }

  // The rotating spotlight makes the beam harder to observe.
  if (LEVELS[game.level].spotlight) {
    const spotlightPenalty = getSpotlightPenalty();
    quality -= spotlightPenalty;
  }

  return clamp(quality, 0, 100);
}

function getFogPenalty() {
  let penalty = 0;

  for (const band of game.fogBands) {
    const beamX = (game.nodes[0].x + game.nodes[1].x) / 2;
    const difference = Math.abs(band.x - beamX);

    if (difference < band.width / 2 + 45) {
      penalty += 5;
    }
  }

  return penalty;
}

function getSpotlightPenalty() {
  const beamCenterX = (game.nodes[0].x + game.nodes[1].x) / 2;
  const spotlightCenterX = 500 + Math.cos(game.spotlightAngle) * 250;
  const difference = Math.abs(beamCenterX - spotlightCenterX);

  return difference > 260 ? 3 : 0;
}

// ------------------------------------------------------------
// GAME UPDATE
// ------------------------------------------------------------

function update(dt) {
  updateToast(dt);

  if (game.state !== "playing") return;

  game.elapsed += dt;
  game.timeLeft -= dt;

  if (game.timeLeft <= 30 && game.lastWarning < 30) {
    game.lastWarning = 30;
    showToast("WARNING: 30 SECONDS REMAINING");
  }

  if (game.timeLeft <= 10 && game.lastWarning < 10) {
    game.lastWarning = 10;
    showToast("CRITICAL: 10 SECONDS REMAINING");
  }

  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    updateHUD();
    failLevel("The calibration timer expired before the target aperture was aligned.");
    return;
  }

  if (LEVELS[game.level].fog) {
    updateFog(dt);
  }

  if (LEVELS[game.level].spotlight) {
    game.spotlightAngle += dt * 0.7;
  }

  updateParticles(dt);

  game.alignment = getAlignment();

  if (game.beamOn && game.alignment >= 94) {
    game.alignedTime += dt;

    if (game.alignedTime >= 1.5) {
      completeLevel();
      return;
    }
  } else {
    game.alignedTime = Math.max(0, game.alignedTime - dt * 1.5);
  }

  updateHUD();
}

function updateFog(dt) {
  for (const band of game.fogBands) {
    band.x += band.speed * dt;

    if (band.x > 850) {
      band.x = 350;
    }

    if (band.x < 300) {
      band.x = 850;
    }

    band.phase += dt;
  }
}

function updateParticles(dt) {
  for (const particle of game.particles) {
    particle.x -= particle.speed * dt;

    if (particle.x < 0) {
      particle.x = W + Math.random() * 100;
      particle.y = Math.random() * H;
    }
  }
}

// ------------------------------------------------------------
// DRAWING HELPERS
// ------------------------------------------------------------

function drawRoundedRect(x, y, width, height, radius, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);

  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }

  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function drawText(text, x, y, size, color, align = "left") {
  ctx.font = `600 ${size}px Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, "#0a2536");
  gradient.addColorStop(0.58, "#0a3041");
  gradient.addColorStop(1, "#061521");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  // Distant stars and sea atmosphere.
  for (let i = 0; i < 65; i++) {
    const x = (i * 137) % W;
    const y = (i * 71) % 260;

    ctx.fillStyle = `rgba(180,230,245,${0.12 + (i % 4) * 0.04})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Ocean horizon.
  ctx.fillStyle = "#0b2837";
  ctx.fillRect(0, 430, W, 190);

  ctx.strokeStyle = "rgba(95,190,205,0.12)";
  ctx.lineWidth = 1;

  for (let y = 455; y < H; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Animated particles.
  for (const particle of game.particles) {
    ctx.fillStyle = `rgba(180,235,245,${particle.alpha})`;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLighthouse() {
  // Lighthouse tower.
  ctx.fillStyle = "#d5e4e7";
  ctx.beginPath();
  ctx.moveTo(55, 390);
  ctx.lineTo(135, 390);
  ctx.lineTo(122, 180);
  ctx.lineTo(68, 180);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#b64c4d";
  ctx.fillRect(67, 220, 57, 22);
  ctx.fillRect(61, 300, 65, 18);

  // Lantern room.
  drawRoundedRect(64, 150, 64, 36, 5, "#263d4a", "#9eb8c1");

  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(72, 157, 48, 21);

  // Roof.
  ctx.fillStyle = "#b64c4d";
  ctx.beginPath();
  ctx.moveTo(58, 151);
  ctx.lineTo(96, 124);
  ctx.lineTo(134, 151);
  ctx.closePath();
  ctx.fill();

  // Base.
  ctx.fillStyle = "#172f3b";
  ctx.fillRect(42, 390, 108, 30);

  // Source emitter.
  ctx.save();
  ctx.shadowBlur = 20;
  ctx.shadowColor = COLORS.cyan;
  ctx.fillStyle = COLORS.cyan;
  ctx.beginPath();
  ctx.arc(game.source.x, game.source.y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTarget() {
  const target = game.target;

  ctx.save();

  ctx.shadowBlur = game.alignment >= 94 ? 25 : 10;
  ctx.shadowColor = game.alignment >= 94 ? COLORS.green : COLORS.gold;

  ctx.strokeStyle = game.alignment >= 94 ? COLORS.green : COLORS.gold;
  ctx.lineWidth = 4;

  ctx.beginPath();
  ctx.ellipse(target.x, target.y, 18, 48, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(target.x - 25, target.y);
  ctx.lineTo(target.x + 25, target.y);
  ctx.stroke();

  ctx.restore();

  drawText("TARGET", target.x, target.y + 75, 12, COLORS.gold, "center");
  drawText("APERTURE", target.x, target.y + 91, 10, COLORS.muted, "center");
}

function drawPrism(node, index) {
  const selected = game.selectedNode === index;

  ctx.save();
  ctx.translate(node.x, node.y);
  ctx.rotate(node.angle * Math.PI / 180);

  ctx.shadowBlur = selected ? 22 : 10;
  ctx.shadowColor = selected ? COLORS.gold : COLORS.cyan;

  ctx.fillStyle = "rgba(70,220,235,0.19)";
  ctx.strokeStyle = selected ? COLORS.gold : COLORS.cyan;
  ctx.lineWidth = selected ? 3 : 2;

  ctx.beginPath();
  ctx.moveTo(-19, -31);
  ctx.lineTo(20, 0);
  ctx.lineTo(-19, 31);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  ctx.fillStyle = selected ? COLORS.gold : COLORS.white;
  ctx.beginPath();
  ctx.arc(node.x, node.y, 4, 0, Math.PI * 2);
  ctx.fill();

  drawText(
    `PRISM ${index + 1}`,
    node.x,
    node.y + 51,
    11,
    selected ? COLORS.gold : COLORS.muted,
    "center"
  );
}

function drawBeam() {
  if (!game.beamOn) {
    drawText("BEAM OFF", 500, 40, 13, COLORS.red, "center");
    return;
  }

  const points = getBeamPath();

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Outer glow.
  ctx.strokeStyle = "rgba(77,229,237,0.12)";
  ctx.lineWidth = 18;
  ctx.shadowBlur = 25;
  ctx.shadowColor = COLORS.cyan;

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }

  ctx.stroke();

  // Core ray.
  ctx.strokeStyle = COLORS.cyanSoft;
  ctx.lineWidth = 3;
  ctx.shadowBlur = 12;

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }

  ctx.stroke();

  // Parallel reference lines.
  const end = points[points.length - 1];

  ctx.setLineDash([7, 9]);
  ctx.strokeStyle = "rgba(154,250,255,0.32)";
  ctx.lineWidth = 1;

  ctx.beginPath();
  ctx.moveTo(game.nodes[1].x, game.nodes[1].y - 22);
  ctx.lineTo(end.x, end.y - 22);
  ctx.moveTo(game.nodes[1].x, game.nodes[1].y + 22);
  ctx.lineTo(end.x, end.y + 22);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.restore();

  // Small traveling light particles.
  const pulse = (game.elapsed * 160) % 280;
  const particleX = game.source.x + pulse;

  if (particleX < W) {
    ctx.fillStyle = COLORS.white;
    ctx.shadowBlur = 15;
    ctx.shadowColor = COLORS.cyan;
    ctx.beginPath();
    ctx.arc(particleX, game.source.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function drawFog() {
  if (!LEVELS[game.level].fog) return;

  for (const band of game.fogBands) {
    const gradient = ctx.createLinearGradient(
      band.x - band.width / 2,
      0,
      band.x + band.width / 2,
      0
    );

    gradient.addColorStop(0, "rgba(180,220,230,0)");
    gradient.addColorStop(0.5, "rgba(180,220,230,0.18)");
    gradient.addColorStop(1, "rgba(180,220,230,0)");

    ctx.fillStyle = gradient;
    ctx.fillRect(
      band.x - band.width / 2,
      band.y,
      band.width,
      band.height
    );

    ctx.strokeStyle = "rgba(190,235,245,0.15)";
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(band.x, band.y);
    ctx.lineTo(band.x + Math.sin(band.phase) * 18, band.y + band.height);
    ctx.stroke();
  }

  drawText("SEA-FOG REFRACTION", 500, 585, 11, COLORS.muted, "center");
}

function drawSpotlight() {
  if (!LEVELS[game.level].spotlight) return;

  const centerX = 500 + Math.cos(game.spotlightAngle) * 250;
  const centerY = 300 + Math.sin(game.spotlightAngle) * 60;

  ctx.save();

  const beamGradient = ctx.createRadialGradient(
    centerX, centerY, 10,
    centerX, centerY, 310
  );

  beamGradient.addColorStop(0, "rgba(255,239,180,0.15)");
  beamGradient.addColorStop(1, "rgba(255,239,180,0)");

  ctx.fillStyle = beamGradient;
  ctx.beginPath();
  ctx.moveTo(centerX, centerY);
  ctx.arc(centerX, centerY, 310, game.spotlightAngle - 0.45,
          game.spotlightAngle + 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawSelectionGuide() {
  const node = game.nodes[game.selectedNode];

  if (!node) return;

  ctx.save();
  ctx.setLineDash([5, 6]);
  ctx.strokeStyle = "rgba(255,198,109,0.35)";
  ctx.lineWidth = 1;

  ctx.beginPath();
  ctx.arc(node.x, node.y, 48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.restore();
}

function drawCalibrationIndicator() {
  if (game.alignment >= 94) {
    const progress = clamp(game.alignedTime / 1.5, 0, 1);

    drawRoundedRect(380, 65, 240, 15, 8, "rgba(0,0,0,0.45)", null);
    drawRoundedRect(
      383,
      68,
      234 * progress,
      9,
      5,
      COLORS.green,
      null
    );

    drawText("CALIBRATION LOCKING...", 500, 55, 11, COLORS.green, "center");
  }
}

function drawScene() {
  ctx.clearRect(0, 0, W, H);

  drawBackground();
  drawLighthouse();
  drawFog();
  drawSpotlight();
  drawBeam();

  for (let i = 0; i < game.nodes.length; i++) {
    drawPrism(game.nodes[i], i);
  }

  drawTarget();
  drawSelectionGuide();
  drawCalibrationIndicator();

  if (game.state === "menu") {
    drawText("COASTAL LIGHT STATION", W / 2, 550, 14, COLORS.muted, "center");
  }

  if (game.state === "playing") {
    drawText(
      `MISSION ${game.level}  |  ${LEVELS[game.level].name.toUpperCase()}`,
      500,
      25,
      12,
      COLORS.white,
      "center"
    );
  }
}

// ------------------------------------------------------------
// POINTER INPUT
// ------------------------------------------------------------

function getCanvasPosition(event) {
  const rect = canvas.getBoundingClientRect();

  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height)
  };
}

function findNodeAt(x, y) {
  for (let i = game.nodes.length - 1; i >= 0; i--) {
    if (distance({ x, y }, game.nodes[i]) < 45) {
      return i;
    }
  }

  return -1;
}

canvas.addEventListener("pointerdown", (event) => {
  if (game.state !== "playing") return;

  const position = getCanvasPosition(event);

  game.mouse = position;

  const nodeIndex = findNodeAt(position.x, position.y);

  if (nodeIndex !== -1) {
    game.selectedNode = nodeIndex;
    game.dragNode = nodeIndex;
    game.pointerDown = true;

    canvas.setPointerCapture(event.pointerId);
    updateHUD();
  }
});

canvas.addEventListener("pointermove", (event) => {
  const position = getCanvasPosition(event);
  game.mouse = position;

  if (
    game.state === "playing" &&
    game.pointerDown &&
    game.dragNode !== -1
  ) {
    const node = game.nodes[game.dragNode];

    node.x = clamp(position.x, 210, 790);
    node.y = clamp(position.y, 100, 480);

    game.alignment = getAlignment();
    updateHUD();
  }
});

function stopDragging() {
  game.pointerDown = false;
  game.dragNode = -1;
}

canvas.addEventListener("pointerup", stopDragging);
canvas.addEventListener("pointercancel", stopDragging);
canvas.addEventListener("lostpointercapture", stopDragging);

// ------------------------------------------------------------
// KEYBOARD CONTROLS
// ------------------------------------------------------------

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();

  if (
    ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)
  ) {
    event.preventDefault();
  }

  if (key === "p") {
    if (game.state === "playing") pauseGame();
    else if (game.state === "paused") {
      game.state = "playing";
      hideOverlay();
      game.lastTime = performance.now();
    }
    return;
  }

  if (key === "escape") {
    if (game.state === "playing" || game.state === "paused") {
      mainMenu();
    }
    return;
  }

  if (key === "r") {
    if (game.state === "playing" || game.state === "failed") {
      restartLevel();
    }
    return;
  }

  if (game.state !== "playing") return;

  const node = game.nodes[game.selectedNode];

  if (key === "1") {
    game.selectedNode = 0;
    showToast("PRISM 1 SELECTED");
  }

  if (key === "2") {
    game.selectedNode = 1;
    showToast("PRISM 2 SELECTED");
  }

  if (key === "a" || key === "arrowleft") {
    node.angle = clamp(node.angle - 1, -55, 55);
  }

  if (key === "d" || key === "arrowright") {
    node.angle = clamp(node.angle + 1, -55, 55);
  }

  if (key === "w" || key === "arrowup") {
    node.width = clamp(node.width + 2, 12, 60);
  }

  if (key === "s" || key === "arrowdown") {
    node.width = clamp(node.width - 2, 12, 60);
  }

  if (key === " ") {
    game.beamOn = !game.beamOn;
    showToast(game.beamOn ? "BEAM ACTIVATED" : "BEAM DEACTIVATED");
    playTone(game.beamOn ? 650 : 250, 0.1);
  }

  game.alignment = getAlignment();
  updateHUD();
});

// ------------------------------------------------------------
// ANIMATION LOOP
// ------------------------------------------------------------

function gameLoop(timestamp) {
  if (!game.lastTime) {
    game.lastTime = timestamp;
  }

  const dt = Math.min((timestamp - game.lastTime) / 1000, 0.05);
  game.lastTime = timestamp;

  update(dt);
  drawScene();

  requestAnimationFrame(gameLoop);
}

// ------------------------------------------------------------
// STARTUP
// ------------------------------------------------------------

function initializeGame() {
  createLevel(1);

  game.state = "menu";
  game.score = 0;

  updateSoundButton();
  updateHUD();
  showMenu();

  requestAnimationFrame(gameLoop);
}

initializeGame();
