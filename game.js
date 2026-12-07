"use strict";

/* =========================================================
   G1027 - FRESNEL COLLIMATOR
   Coastal Lighthouse Optical Adventure (HTML5 Canvas)
   ========================================================= */

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Offscreen darkness buffer for Level 2 rotating spotlight visibility mask
const maskCanvas = document.createElement("canvas");
maskCanvas.width = 1000;
maskCanvas.height = 560;
const maskCtx = maskCanvas.getContext("2d");

const $ = (id) => document.getElementById(id);

const ui = {
  level: $("levelValue"),
  mission: $("missionValue"),
  time: $("timeValue"),
  score: $("scoreValue"),
  bonus: $("bonusValue"),
  accuracy: $("accuracyValue"),
  parallelPill: $("parallelPill"),
  alignment: $("alignmentText"),
  alignmentBar: $("alignmentBar"),
  parallelFeedback: $("parallelFeedback"),
  apertureFeedback: $("apertureFeedback"),
  selected: $("selectedNode"),
  nodeCountBadge: $("nodeCountBadge"),
  angle: $("angleValue"),
  angleSlider: $("angleSlider"),
  posValue: $("posValue"),
  posSlider: $("posSlider"),
  beamWidthValue: $("beamWidthValue"),
  beamSlider: $("beamSlider"),
  scene: $("sceneTitle"),
  stage: $("stageStatus"),
  environment: $("environmentText"),
  objective: $("objectiveText"),
  diagnostic: $("diagnosticText"),
  status: $("statusText"),
  systemDot: $("systemDot"),
  systemStatusText: $("systemStatusText"),
  simStatusLabel: $("simStatusLabel"),
  fireBtn: $("fireBtn"),
  soundIcon: $("soundIcon"),
  soundLabel: $("soundLabel"),
  menuSoundBtn: $("menuSoundBtn")
};

const CONFIG = {
  width: 1000,
  height: 560,
  levelTime: [120, 150],
  maxAngle: 45,
  minY: 115,
  maxY: 425,
  minBeam: 2,
  maxBeam: 34,
  rayCount: 5,
  successThreshold: 88
};

/* =========================================================
   WEB AUDIO SYNTHESIZER (NO EXTERNAL ASSETS REQUIRED)
   ========================================================= */
const sound = {
  enabled: true,
  ctx: null,

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  playTone(freq, duration, type = "sine", volume = 0.08, endFreq = null) {
    const audio = this.ensureContext();
    if (!audio) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  },

  click() {
    this.playTone(480, 0.06, "triangle", 0.06, 320);
  },

  tick() {
    this.playTone(620, 0.035, "sine", 0.035, 540);
  },

  lockChime() {
    this.playTone(523.25, 0.18, "sine", 0.07);
    setTimeout(() => this.playTone(659.25, 0.22, "sine", 0.07), 70);
    setTimeout(() => this.playTone(783.99, 0.3, "triangle", 0.06), 140);
  },

  success() {
    [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.42, "triangle", 0.08), idx * 95);
    });
  },

  fail() {
    this.playTone(195, 0.32, "sawtooth", 0.06, 130);
    setTimeout(() => this.playTone(146, 0.45, "triangle", 0.07, 98), 160);
  }
};

/* =========================================================
   GAME STATE
   ========================================================= */
let game = createInitialState();
let nodes = [];
let fogBands = [];
let rayPaths = [];
let assemblyPaths = [];
let particles = [];
let ambientDust = [];
let stars = [];
let overlayReturnTarget = "startOverlay";
let transitionTimeout = null;

let dragState = {
  active: false,
  nodeIndex: -1,
  offsetY: 0
};

let optics = {
  parallelScore: 0,
  targetScore: 0,
  containmentScore: 0,
  totalAccuracy: 0,
  assemblyAccuracy: 0,
  isParallelLocked: false,
  isTargetLocked: false,
  hitsOnTarget: 0,
  hitsThroughAllPrisms: 0,
  fogDeflectionActive: false,
  diagnostic: "Adjust beam width and prism alignment.",
  wasLockedPreviously: false
};

function createInitialState() {
  return {
    started: false,
    paused: false,
    finished: false,
    transitioning: false,
    level: 1,
    score: 0,
    bonusPoints: 0,
    time: CONFIG.levelTime[0],
    elapsed: 0,
    levelElapsed: 0,
    selectedNode: 0,
    beamWidth: 28,
    accuracy: 0,
    attempts: 0,
    nodesCalibrated: {},
    parallelBonusAwarded: false,
    spotlightAngle: 0.32,
    spotlightDirection: 1,
    lastFrame: 0,
    message: "",
    messageTimer: 0,
    messageTone: "gold"
  };
}

function getLevelConfig(level) {
  if (level === 1) {
    return {
      title: "The Optical Chamber",
      mission: "OPTICAL CALIBRATION",
      env: "CLEAR COASTAL VISIBILITY",
      objective: "Narrow the beam and align both prisms into the aperture.",
      source: { x: 108, y: 280, biasDeg: -4 },
      target: { x: 888, y: 252, radius: 28 },
      timeLimit: CONFIG.levelTime[0],
      nodes: [
        { x: 340, y: 210, angle: -21, halfHeight: 48, focusPower: 0.105, name: "PRISM NODE 01" },
        { x: 620, y: 345, angle: 24, halfHeight: 48, focusPower: 0.088, name: "PRISM NODE 02" }
      ],
      initialBeam: 28,
      fog: []
    };
  }

  return {
    title: "The Fogbound Beacon",
    mission: "FOGBOUND BEACON",
    env: "SEA-FOG REFRACTION · SPOTLIGHT MASK",
    objective: "Align 3 prisms so all 5 rays lock inside the aperture.",
    source: { x: 102, y: 280, biasDeg: 3 },
    target: { x: 892, y: 270, radius: 28 },
    timeLimit: CONFIG.levelTime[1],
    nodes: [
      { x: 295, y: 290, angle: -10, halfHeight: 54, focusPower: 0.105, name: "PRISM NODE 01" },
      { x: 505, y: 265, angle: 8, halfHeight: 54, focusPower: 0.088, name: "PRISM NODE 02" },
      { x: 705, y: 285, angle: -6, halfHeight: 54, focusPower: 0.048, name: "PRISM NODE 03" }
    ],
    initialBeam: 18,
    fog: [
      { x: 405, baseY: 275, amp: 130, speed: 0.42, phase: 0.3, width: 48, halfHeight: 46, refractDir: 1, y: 275 },
      { x: 795, baseY: 275, amp: 130, speed: 0.50, phase: 2.5, width: 50, halfHeight: 46, refractDir: -1, y: 275 }
    ]
  };
}

/* =========================================================
   INITIALIZATION & SETUP
   ========================================================= */
function createBackgroundProps() {
  stars = [];
  for (let i = 0; i < 80; i++) {
    stars.push({
      x: Math.random() * CONFIG.width,
      y: 25 + Math.random() * 230,
      size: 0.7 + Math.random() * 1.4,
      twinkle: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.55
    });
  }

  ambientDust = [];
  for (let i = 0; i < 36; i++) {
    ambientDust.push({
      x: Math.random() * CONFIG.width,
      y: Math.random() * CONFIG.height,
      vx: -6 + Math.random() * 12,
      vy: -8 + Math.random() * 6,
      size: 0.8 + Math.random() * 1.8,
      alpha: 0.12 + Math.random() * 0.25
    });
  }
}

function setupLevel(level, preserveScore = false) {
  if (transitionTimeout) {
    clearTimeout(transitionTimeout);
    transitionTimeout = null;
  }

  const cfg = getLevelConfig(level);
  game.level = level;
  game.started = true;
  game.paused = false;
  game.finished = false;
  game.transitioning = false;
  game.time = cfg.timeLimit;
  game.levelElapsed = 0;
  game.selectedNode = 0;
  game.beamWidth = cfg.initialBeam;
  game.attempts = 0;
  game.nodesCalibrated = {};
  game.parallelBonusAwarded = false;
  game.spotlightAngle = 0.22;
  game.spotlightDirection = 1;

  if (!preserveScore) {
    game.score = 0;
    game.bonusPoints = 0;
    game.elapsed = 0;
  }

  nodes = cfg.nodes.map((n) => ({ ...n }));
  fogBands = cfg.fog.map((f) => ({ ...f }));
  particles = [];
  optics.wasLockedPreviously = false;

  traceOpticalSystem();
  updateHUD();
  hideAllOverlays();
  updateStatus(level === 1 ? "Stage 01 optical chamber active" : "Stage 02: Sea-fog & spotlight active");
  showBanner(level === 1 ? "STAGE 01 · CALIBRATE TWO-NODE COLLIMATOR" : "STAGE 02 · TRACK SPOTLIGHT & AVOID SEA-FOG", "gold");
}

function startGame() {
  sound.click();
  setupLevel(1, false);
}

function restartLevel() {
  sound.click();
  if (!game.started) {
    setupLevel(1, false);
    return;
  }
  const keepScore = game.level === 2 ? game.stageStartScore || 0 : 0;
  const keepBonus = game.level === 2 ? game.stageStartBonus || 0 : 0;
  setupLevel(game.level, true);
  game.score = keepScore;
  game.bonusPoints = keepBonus;
  updateHUD();
  showBanner(`STAGE 0${game.level} RESET`, "gold");
}

function returnToMainMenu() {
  sound.click();
  if (transitionTimeout) {
    clearTimeout(transitionTimeout);
    transitionTimeout = null;
  }
  game = createInitialState();
  const cfg = getLevelConfig(1);
  nodes = cfg.nodes.map((n) => ({ ...n }));
  fogBands = [];
  particles = [];
  traceOpticalSystem();
  updateHUD();
  updateStatus("Awaiting expedition ignition");
  showOverlay("startOverlay");
}

/* =========================================================
   OVERLAYS & NAVIGATION
   ========================================================= */
function hideAllOverlays() {
  ["startOverlay", "instructionsOverlay", "levelsOverlay", "pauseOverlay", "resultOverlay"]
    .forEach((id) => $(id).classList.add("hidden"));
}

function showOverlay(id) {
  hideAllOverlays();
  $(id).classList.remove("hidden");
}

function openManual(fromId) {
  sound.click();
  overlayReturnTarget = fromId;
  if (game.started && !game.paused && !game.finished) {
    game.paused = true;
    overlayReturnTarget = "resumeGame";
  }
  showOverlay("instructionsOverlay");
}

function closeManual() {
  sound.click();
  if (overlayReturnTarget === "resumeGame") {
    resumeGame();
  } else {
    showOverlay(overlayReturnTarget || "startOverlay");
  }
}

function pauseGame() {
  if (!game.started || game.finished || game.paused || game.transitioning) return;
  sound.click();
  game.paused = true;
  showOverlay("pauseOverlay");
  updateStatus("Calibration suspended");
}

function resumeGame() {
  if (!game.started || game.finished) return;
  sound.click();
  game.paused = false;
  hideAllOverlays();
  game.lastFrame = performance.now();
  updateStatus(`Stage 0${game.level} active`);
}

function toggleSound() {
  sound.enabled = !sound.enabled;
  if (sound.enabled) sound.click();
  updateSoundUI();
}

function updateSoundUI() {
  ui.soundIcon.textContent = sound.enabled ? "🔊" : "🔇";
  ui.soundLabel.textContent = sound.enabled ? "SOUND ON" : "SOUND OFF";
  ui.menuSoundBtn.textContent = sound.enabled ? "SOUND: ON" : "SOUND: OFF";
}

/* =========================================================
   PLAYER CONTROLS
   ========================================================= */
function selectNode(index) {
  if (!game.started || game.paused || game.finished || game.transitioning) return;
  if (index < 0 || index >= nodes.length) return;
  game.selectedNode = index;
  sound.click();
  updateHUD();
}

function rotateNode(deltaDeg) {
  if (!game.started || game.paused || game.finished || game.transitioning) return;
  const node = nodes[game.selectedNode];
  if (!node) return;
  node.angle = clamp(Math.round(node.angle + deltaDeg), -CONFIG.maxAngle, CONFIG.maxAngle);
  sound.tick();
  evaluateOpticalMilestones();
  updateHUD();
}

function setNodeAngle(angleDeg) {
  if (!game.started || game.paused || game.finished || game.transitioning) return;
  const node = nodes[game.selectedNode];
  if (!node) return;
  node.angle = clamp(Math.round(angleDeg), -CONFIG.maxAngle, CONFIG.maxAngle);
  evaluateOpticalMilestones();
  updateHUD();
}

function moveNode(deltaY) {
  if (!game.started || game.paused || game.finished || game.transitioning) return;
  const node = nodes[game.selectedNode];
  if (!node) return;
  node.y = clamp(Math.round(node.y + deltaY), CONFIG.minY, CONFIG.maxY);
  sound.tick();
  evaluateOpticalMilestones();
  updateHUD();
}

function setNodeY(yPos) {
  if (!game.started || game.paused || game.finished || game.transitioning) return;
  const node = nodes[game.selectedNode];
  if (!node) return;
  node.y = clamp(Math.round(yPos), CONFIG.minY, CONFIG.maxY);
  evaluateOpticalMilestones();
  updateHUD();
}

function adjustBeam(deltaWidth) {
  if (!game.started || game.paused || game.finished || game.transitioning) return;
  game.beamWidth = clamp(Math.round(game.beamWidth + deltaWidth), CONFIG.minBeam, CONFIG.maxBeam);
  sound.tick();
  evaluateOpticalMilestones();
  updateHUD();
}

function setBeamWidth(width) {
  if (!game.started || game.paused || game.finished || game.transitioning) return;
  game.beamWidth = clamp(Math.round(width), CONFIG.minBeam, CONFIG.maxBeam);
  evaluateOpticalMilestones();
  updateHUD();
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/* =========================================================
   REAL MULTI-RAY OPTICAL ENGINE
   ========================================================= */
function traceRays(includeFog) {
  const cfg = getLevelConfig(game.level);
  const source = cfg.source;
  const target = cfg.target;
  const halfSpreadRad = (game.beamWidth * 0.65 * Math.PI) / 180;
  const biasRad = (source.biasDeg * Math.PI) / 180;

  // Build ordered optical planes along X
  const planes = nodes.map((node, idx) => ({ kind: "prism", x: node.x, node, idx }));
  if (includeFog && fogBands.length > 0) {
    fogBands.forEach((band, idx) => planes.push({ kind: "fog", x: band.x, band, idx }));
  }
  planes.sort((a, b) => a.x - b.x);

  const traced = [];
  let fogHitCount = 0;

  for (let i = 0; i < CONFIG.rayCount; i++) {
    const u = (i - (CONFIG.rayCount - 1) / 2) / ((CONFIG.rayCount - 1) / 2); // -1 .. +1
    let theta = biasRad + u * halfSpreadRad;
    let curX = source.x;
    let curY = source.y;
    const points = [{ x: curX, y: curY, clipped: false, fogged: false }];

    let missedPrisms = 0;
    let refractedByFog = false;

    for (const plane of planes) {
      const dx = plane.x - curX;
      const nextY = curY + Math.tan(theta) * dx;

      if (plane.kind === "prism") {
        const dy = nextY - plane.node.y;
        const hit = Math.abs(dy) <= plane.node.halfHeight;
        points.push({ x: plane.x, y: nextY, clipped: !hit, fogged: false });

        if (hit) {
          const tiltRad = (plane.node.angle * Math.PI) / 180;
          // Prism tilt steers the beam; Fresnel profile collimates diverging rays toward parallel
          const normDy = dy / plane.node.halfHeight;
          const aberration = 1 - 0.16 * normDy * normDy;
          theta = theta + tiltRad * 0.55 - normDy * plane.node.focusPower * aberration;
          theta = clamp(theta, -1.05, 1.05);
        } else {
          missedPrisms++;
        }
      } else if (plane.kind === "fog") {
        const dy = nextY - plane.band.y;
        const inFog = Math.abs(dy) <= plane.band.halfHeight;
        points.push({ x: plane.x, y: nextY, clipped: false, fogged: inFog });

        if (inFog) {
          const density = 1 - Math.abs(dy) / plane.band.halfHeight;
          const wave = Math.sin(game.levelElapsed * 1.8 + plane.idx * 1.6 + u * 0.6);
          theta = clamp(theta + plane.band.refractDir * density * (0.048 + 0.012 * wave), -1.1, 1.1);
          refractedByFog = true;
          fogHitCount++;
        }
      }

      curX = plane.x;
      curY = nextY;
    }

    const finalDx = target.x - curX;
    const endY = curY + Math.tan(theta) * finalDx;
    const offsetPx = endY - target.y;
    const hitTarget = Math.abs(offsetPx) <= target.radius && missedPrisms === 0;
    const status = missedPrisms > 0
      ? "clipped"
      : hitTarget
      ? "hit"
      : offsetPx < 0
      ? "above"
      : "below";
    points.push({ x: target.x, y: endY, clipped: !hitTarget, fogged: refractedByFog });

    traced.push({
      u,
      points,
      endY,
      offsetPx,
      status,
      outTheta: theta,
      missedPrisms,
      hitTarget,
      refractedByFog
    });
  }

  return { traced, fogHitCount };
}

function evaluateRaySet(traced, fogHitCount) {
  const cfg = getLevelConfig(game.level);
  const target = cfg.target;

  // 1. Ray containment through all prisms
  const passedAllCount = traced.filter((r) => r.missedPrisms === 0).length;
  const containmentScore = (passedAllCount / traced.length) * 100;

  // 2. Parallelism of outgoing rays (low angular spread = parallel)
  const thetas = traced.map((r) => r.outTheta);
  const meanTheta = thetas.reduce((s, t) => s + t, 0) / thetas.length;
  const maxSpreadDeg =
    ((Math.max(...thetas) - Math.min(...thetas)) * 180) / Math.PI;
  const parallelScore = clamp(100 - maxSpreadDeg * 8.5, 0, 100);

  // 3. Target aperture alignment (center accuracy & containment inside aperture ring)
  const meanEndY = traced.reduce((s, r) => s + r.endY, 0) / traced.length;
  const centerError = Math.abs(meanEndY - target.y);
  const hitsOnTarget = traced.filter((r) => r.hitTarget).length;
  const hitRatioScore = (hitsOnTarget / traced.length) * 100;
  const aimScore = clamp(100 - centerError * 1.15, 0, 100);
  const targetScore = hitRatioScore * 0.55 + aimScore * 0.45;

  // 4. Beam width narrowness bonus (excessively wide beam blurs aperture)
  const widthScore = clamp(100 - Math.max(0, game.beamWidth - 10) * 4.5, 0, 100);

  const total = Math.round(
    containmentScore * 0.25 +
      parallelScore * 0.35 +
      targetScore * 0.30 +
      widthScore * 0.10
  );

  return {
    total,
    parallelScore: Math.round(parallelScore),
    targetScore: Math.round(targetScore),
    containmentScore: Math.round(containmentScore),
    hitsOnTarget,
    passedAllCount,
    meanEndY,
    centerError,
    maxSpreadDeg,
    fogHitCount
  };
}

function traceOpticalSystem() {
  const cfg = getLevelConfig(game.level);
  const assemblyRes = traceRays(false);
  const assemblyEval = evaluateRaySet(assemblyRes.traced, 0);

  const liveRes = game.level === 2 ? traceRays(true) : assemblyRes;
  const liveEval = game.level === 2 ? evaluateRaySet(liveRes.traced, liveRes.fogHitCount) : assemblyEval;

  rayPaths = liveRes.traced;
  assemblyPaths = assemblyRes.traced;
  optics.parallelScore = liveEval.parallelScore;
  optics.targetScore = liveEval.targetScore;
  optics.containmentScore = liveEval.containmentScore;
  optics.totalAccuracy = liveEval.total;
  optics.assemblyAccuracy = assemblyEval.total;
  optics.hitsOnTarget = liveEval.hitsOnTarget;
  optics.hitsThroughAllPrisms = liveEval.passedAllCount;
  optics.fogDeflectionActive = liveEval.fogHitCount > 0;
  optics.isParallelLocked = liveEval.parallelScore >= 86 && liveEval.passedAllCount === CONFIG.rayCount;
  optics.isTargetLocked = liveEval.total >= CONFIG.successThreshold && liveEval.hitsOnTarget === CONFIG.rayCount;

  game.accuracy = liveEval.total;

  // Generate helpful diagnostic guidance
  if (game.beamWidth > 14 && liveEval.passedAllCount < CONFIG.rayCount) {
    optics.diagnostic = "Outer rays clip prism edges — narrow beam width (Q / −).";
  } else if (liveEval.passedAllCount < CONFIG.rayCount) {
    optics.diagnostic = "Reposition prism rails (W / S or drag) so all 5 rays hit every lens.";
  } else if (optics.fogDeflectionActive && assemblyEval.total >= CONFIG.successThreshold) {
    optics.diagnostic = "Prisms aligned! Wait for fog gap or trim Node 03 to ignite.";
  } else if (liveEval.parallelScore < 82) {
    optics.diagnostic = `Rays ${liveEval.maxSpreadDeg.toFixed(1)}° apart — fine-tune prism angles & beam width for parallel lock.`;
  } else if (liveEval.meanEndY < cfg.target.y - cfg.target.radius * 0.65) {
    optics.diagnostic = "Parallel beam passing ABOVE aperture — tilt final prism clockwise (D).";
  } else if (liveEval.meanEndY > cfg.target.y + cfg.target.radius * 0.65) {
    optics.diagnostic = "Parallel beam passing BELOW aperture — tilt final prism counter-clockwise (A).";
  } else if (optics.isTargetLocked) {
    optics.diagnostic = "Parallel rays centered on aperture! Press SPACE or IGNITE BEACON.";
  } else {
    optics.diagnostic = "Refine final prism angle and narrow beam to lock all rays in aperture.";
  }

  if (game.started && !game.paused && !game.finished) {
    if (optics.isTargetLocked && !optics.wasLockedPreviously) {
      sound.lockChime();
    }
    optics.wasLockedPreviously = optics.isTargetLocked;
  }
}

function evaluateOpticalMilestones() {
  traceOpticalSystem();
  if (!game.started || game.paused || game.finished) return;

  // Award incremental calibration points once per node alignment & parallel lock
  nodes.forEach((node, idx) => {
    const key = `node_${idx}`;
    const nodeHits = rayPaths.filter((r) => r.points[idx + 1] && !r.points[idx + 1].clipped).length;
    if (!game.nodesCalibrated[key] && nodeHits === CONFIG.rayCount) {
      game.nodesCalibrated[key] = true;
      game.score += 75;
      game.bonusPoints += 75;
      updateStatus(`${node.name} capturing full ray bundle (+75 pts)`);
    }
  });

  if (!game.parallelBonusAwarded && optics.isParallelLocked) {
    game.parallelBonusAwarded = true;
    game.score += 150;
    game.bonusPoints += 150;
    showBanner("PARALLEL RAYS COLLIMATED (+150 PTS)", "emerald");
  }
}

/* =========================================================
   BEACON IGNITION & LEVEL COMPLETION
   ========================================================= */
function fireBeam() {
  if (!game.started || game.paused || game.finished || game.transitioning) return;

  game.attempts++;
  traceOpticalSystem();
  spawnBeamSurgeParticles();

  if (optics.isTargetLocked) {
    sound.success();
    game.transitioning = true;

    const precisionBonus = Math.round(game.accuracy * 6);
    const timeBonus = Math.round(game.time * 4);
    const efficiencyBonus = game.attempts === 1 ? 350 : Math.max(0, 250 - (game.attempts - 1) * 75);
    const stageClearBase = game.level === 1 ? 600 : 1400;
    const totalBonusThisStage = precisionBonus + timeBonus + efficiencyBonus;

    game.score += stageClearBase + totalBonusThisStage;
    game.bonusPoints += totalBonusThisStage;

    updateHUD();
    showBanner("BEACON APERTURE LOCKED!", "emerald");
    updateStatus("Parallel beam sustained through target aperture");

    transitionTimeout = setTimeout(() => {
      if (!game.started || game.finished) return;
      if (game.level === 1) {
        showLevelOneComplete();
      } else {
        finishGame(true, "All parallel rays penetrated the coastal sea-fog and ignited the main Fresnel beacon!");
      }
    }, 1150);
  } else {
    sound.fail();
    game.score = Math.max(0, game.score - 35);
    game.time = Math.max(0, game.time - 6);

    const reason = optics.fogDeflectionActive
      ? "SEA-FOG REFRACTED THE BEAM (-6s)"
      : optics.isParallelLocked
      ? "BEAM MISSED APERTURE CENTER (-6s)"
      : "RAYS NOT YET PARALLEL (-6s)";

    showBanner(reason, "red");
    updateStatus(optics.diagnostic);
    updateHUD();

    if (game.time <= 0) {
      game.time = 0;
      finishGame(false, "Beacon chronometer expired during calibration.");
    }
  }
}

function showLevelOneComplete() {
  game.paused = true;
  game.stageStartScore = game.score;
  game.stageStartBonus = game.bonusPoints;

  $("resultIcon").textContent = "✧";
  $("resultEyebrow").textContent = "STAGE 01 COMPLETE";
  $("resultTitle").textContent = "Optical Chamber Calibrated";
  $("resultMessage").textContent =
    "You narrowed the particle beam and aligned both Fresnel prisms. Prepare for Stage 02: drifting sea-fog refraction and rotating spotlight darkness.";

  $("resultScore").textContent = String(game.score).padStart(4, "0");
  $("resultAccuracy").textContent = `${game.accuracy}%`;
  $("resultTime").textContent = formatTime(game.levelElapsed);
  $("resultBonus").textContent = `+${game.bonusPoints}`;

  const primaryBtn = $("resultPrimaryBtn");
  primaryBtn.textContent = "ENTER STAGE 02 →";
  primaryBtn.onclick = () => {
    sound.click();
    setupLevel(2, true);
  };

  $("resultRestartBtn").textContent = "REPLAY STAGE 01";
  $("resultRestartBtn").onclick = () => {
    sound.click();
    setupLevel(1, false);
  };

  showOverlay("resultOverlay");
}

function finishGame(won, message) {
  game.finished = true;
  game.paused = false;
  game.transitioning = false;

  if (won) sound.success();
  else sound.fail();

  $("resultIcon").textContent = won ? "✦" : "✕";
  $("resultEyebrow").textContent = won ? "EXPEDITION VICTORY · G1027" : "CHAMBER OVERWHELMED";
  $("resultTitle").textContent = won ? "The Coastal Beacon Lives!" : "The Lighthouse Went Dark";
  $("resultMessage").textContent = message;

  $("resultScore").textContent = String(game.score).padStart(4, "0");
  $("resultAccuracy").textContent = `${game.accuracy}%`;
  $("resultTime").textContent = formatTime(game.elapsed);
  $("resultBonus").textContent = `+${game.bonusPoints}`;

  const primaryBtn = $("resultPrimaryBtn");
  primaryBtn.textContent = won ? "PLAY FULL EXPEDITION AGAIN ↻" : `RETRY STAGE 0${game.level} ↻`;
  primaryBtn.onclick = () => {
    if (won) startGame();
    else restartLevel();
  };

  $("resultRestartBtn").textContent = "RESTART FROM STAGE 01";
  $("resultRestartBtn").onclick = startGame;

  updateStatus(won ? "Lighthouse beacon ignited!" : "Stage failed — retry calibration");
  showOverlay("resultOverlay");
}

function spawnBeamSurgeParticles() {
  for (let i = 0; i < 65; i++) {
    const ray = rayPaths[i % rayPaths.length];
    if (!ray || ray.points.length < 2) continue;
    particles.push({
      rayIndex: i % rayPaths.length,
      progress: Math.random() * 0.25,
      speed: 0.9 + Math.random() * 1.1,
      size: 1.6 + Math.random() * 2.5,
      life: 1,
      surge: true
    });
  }
}

function updateHUD() {
  const cfg = getLevelConfig(game.level);
  const node = nodes[game.selectedNode] || nodes[0];

  ui.level.textContent = `0${game.level} / 02`;
  ui.mission.textContent = cfg.mission;
  ui.time.textContent = formatTime(game.time);
  ui.time.classList.toggle("urgent", game.started && game.time <= 25);
  ui.score.textContent = String(game.score).padStart(4, "0");
  ui.bonus.textContent = `+${game.bonusPoints}`;
  ui.accuracy.textContent = `${game.accuracy}%`;

  ui.parallelPill.textContent = optics.isTargetLocked
    ? "APERTURE LOCKED"
    : optics.isParallelLocked
    ? "PARALLEL READY"
    : "UNALIGNED";
  ui.parallelPill.classList.toggle("ready", optics.isTargetLocked || optics.isParallelLocked);

  ui.alignment.textContent = `${game.accuracy}%`;
  ui.alignmentBar.style.width = `${game.accuracy}%`;
  ui.parallelFeedback.textContent = optics.isParallelLocked
    ? "Parallelism: Locked"
    : `Parallelism: ${optics.parallelScore}%`;
  ui.apertureFeedback.textContent = `Aperture: ${optics.hitsOnTarget}/${CONFIG.rayCount} rays`;

  ui.selected.textContent = node ? node.name : "PRISM NODE 01";
  ui.nodeCountBadge.textContent = `${nodes.length} NODES`;

  if (node) {
    ui.angle.textContent = `${node.angle > 0 ? "+" : ""}${node.angle}°`;
    ui.angleSlider.value = node.angle;
    const relY = Math.round(node.y - 280);
    ui.posValue.textContent = `${relY > 0 ? "+" : ""}${relY} px`;
    ui.posSlider.value = node.y;
  }

  ui.beamWidthValue.textContent = `${game.beamWidth}°`;
  ui.beamSlider.value = game.beamWidth;

  ["node1Btn", "node2Btn", "node3Btn"].forEach((btnId, idx) => {
    const btn = $(btnId);
    const exists = idx < nodes.length;
    btn.classList.toggle("hidden", !exists);
    btn.classList.toggle("active", game.selectedNode === idx);
    if (exists) {
      const a = nodes[idx].angle;
      const nodeHits = rayPaths.filter((r) => {
        const pt = r.points.find((p) => Math.abs(p.x - nodes[idx].x) < 1);
        return pt && !pt.clipped;
      }).length;
      btn.classList.toggle("captured", nodeHits === CONFIG.rayCount);
      $(`node${idx + 1}Meta`).textContent = `${a > 0 ? "+" : ""}${a}° · ${nodeHits}/${CONFIG.rayCount} rays`;
      $(`node${idx + 1}Tag`).textContent = game.selectedNode === idx ? "ACTIVE" : "SELECT";
    }
  });

  rayPaths.forEach((ray, idx) => {
    const chip = $(`rayChip${idx}`);
    if (!chip) return;
    chip.className = `ray-chip ${ray.status}`;
    if (ray.status === "hit") chip.textContent = `R${idx + 1} ✓`;
    else if (ray.status === "above") chip.textContent = `R${idx + 1} ▲`;
    else if (ray.status === "below") chip.textContent = `R${idx + 1} ▼`;
    else chip.textContent = `R${idx + 1} ✕`;
  });

  ui.scene.textContent = cfg.title;
  ui.stage.textContent = `STAGE 0${game.level}`;
  ui.environment.textContent = cfg.env;
  ui.environment.classList.toggle("fog-alert", game.level === 2);
  ui.objective.textContent = cfg.objective;
  ui.diagnostic.textContent = optics.diagnostic;

  ui.systemDot.classList.toggle("locked", optics.isTargetLocked);
  ui.systemStatusText.textContent = optics.isTargetLocked
    ? "BEACON LOCK READY"
    : game.level === 2
    ? "FOG INTERFERENCE"
    : "OPTICS CALIBRATING";
  ui.simStatusLabel.textContent = game.paused ? "SIMULATION PAUSED" : "LIVE OPTICS ACTIVE";

  ui.fireBtn.classList.toggle("ready-pulse", game.started && !game.paused && optics.isTargetLocked);
}

function formatTime(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function updateStatus(msg) {
  ui.status.textContent = msg;
}

function showBanner(msg, tone = "gold") {
  game.message = msg;
  game.messageTimer = 2.4;
  game.messageTone = tone;
}

/* =========================================================
   SIMULATION UPDATE LOOP
   ========================================================= */
function update(delta) {
  // Subtle ambient dust motion even on menu
  ambientDust.forEach((d) => {
    d.x += d.vx * delta;
    d.y += d.vy * delta;
    if (d.x < 0) d.x = CONFIG.width;
    if (d.x > CONFIG.width) d.x = 0;
    if (d.y < 0) d.y = CONFIG.height;
    if (d.y > CONFIG.height) d.y = 0;
  });

  if (!game.started || game.paused || game.finished) return;

  game.elapsed += delta;
  game.levelElapsed += delta;

  if (!game.transitioning) {
    game.time -= delta;
  }

  if (game.messageTimer > 0) {
    game.messageTimer = Math.max(0, game.messageTimer - delta);
  }

  // Level 2 increasing pressure: gentler fog drift & smooth spotlight sweep
  if (game.level === 2) {
    const cfg = getLevelConfig(2);
    const pressureMultiplier = 1 + clamp((cfg.timeLimit - game.time) / cfg.timeLimit, 0, 1) * 0.25;

    fogBands.forEach((band) => {
      band.y =
        band.baseY +
        Math.sin(game.levelElapsed * band.speed * pressureMultiplier + band.phase) * band.amp;
    });

    // Sweeping spotlight cone across the optical chamber
    game.spotlightAngle += delta * 0.34 * pressureMultiplier * game.spotlightDirection;
    if (game.spotlightAngle > 0.66) {
      game.spotlightAngle = 0.66;
      game.spotlightDirection = -1;
    } else if (game.spotlightAngle < -0.02) {
      game.spotlightAngle = -0.02;
      game.spotlightDirection = 1;
    }
  }

  // Continuous golden photon particles streaming along live ray paths
  if (Math.random() < 0.75 && rayPaths.length > 0) {
    particles.push({
      rayIndex: Math.floor(Math.random() * rayPaths.length),
      progress: 0,
      speed: 0.42 + Math.random() * 0.25,
      size: 1.3 + Math.random() * 1.4,
      life: 1,
      surge: false
    });
  }

  particles.forEach((p) => {
    p.progress += p.speed * delta;
    if (p.surge) p.life -= delta * 0.9;
  });
  particles = particles.filter((p) => p.progress < 1 && p.life > 0);

  traceOpticalSystem();

  if (game.time <= 0 && !game.transitioning) {
    game.time = 0;
    updateHUD();
    finishGame(
      false,
      game.level === 2
        ? "Sea-fog refraction bands overwhelmed the lens room before beacon ignition."
        : "Chronometer expired before the two-node collimator achieved aperture lock."
    );
    return;
  }

  updateHUD();
}

/* =========================================================
   CANVAS RENDERING (COASTAL LIGHTHOUSE & ANTIQUE OPTICS)
   ========================================================= */
function drawScene() {
  ctx.clearRect(0, 0, CONFIG.width, CONFIG.height);

  drawCoastalBackdrop();
  drawLighthouseInteriorFrame();
  drawOpticalRails();
  drawRaysAndParticles();
  drawBeaconSource();
  drawTargetAperture();
  nodes.forEach((node, idx) => drawFresnelPrism(node, idx));

  if (game.level === 2) {
    drawSeaFogBands();
    drawSpotlightVisibilityMask();
  }

  drawChamberOverlayIndicators();
}

function drawCoastalBackdrop() {
  // Deep stormy ocean-green to charcoal sky
  const sky = ctx.createLinearGradient(0, 0, 0, 560);
  sky.addColorStop(0, "#090d0b");
  sky.addColorStop(0.55, "#10211c");
  sky.addColorStop(1, "#0b1714");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

  // Subtle stars (hidden in thick storm of Level 2)
  if (game.level === 1) {
    stars.forEach((s) => {
      const a = s.alpha * (0.65 + 0.35 * Math.sin(game.elapsed * 1.6 + s.twinkle));
      ctx.fillStyle = `rgba(244, 238, 223, ${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    });

    // Pale ivory moon behind coastal mist
    ctx.save();
    ctx.fillStyle = "rgba(236, 203, 131, 0.16)";
    ctx.beginPath();
    ctx.arc(825, 92, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(244, 238, 223, 0.72)";
    ctx.beginPath();
    ctx.arc(825, 92, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0e1d18";
    ctx.beginPath();
    ctx.arc(834, 85, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Stormy coastal ocean horizon & waves visible beyond lantern glass
  const seaGrad = ctx.createLinearGradient(0, 365, 0, 560);
  seaGrad.addColorStop(0, "#0f2822");
  seaGrad.addColorStop(1, "#07100d");
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 365, CONFIG.width, 195);

  for (let row = 0; row < 7; row++) {
    const baseY = 382 + row * 24;
    ctx.strokeStyle = `rgba(117, 166, 147, ${0.08 + row * 0.015})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let x = 0; x <= CONFIG.width; x += 20) {
      const waveY = baseY + Math.sin(x * 0.016 + game.elapsed * 1.4 + row * 0.9) * (2.5 + row * 0.4);
      if (x === 0) ctx.moveTo(x, waveY);
      else ctx.lineTo(x, waveY);
    }
    ctx.stroke();
  }

  // Silhouetted coastal rocks
  ctx.fillStyle = "#0a1310";
  ctx.beginPath();
  ctx.moveTo(0, 420);
  ctx.lineTo(95, 345);
  ctx.lineTo(185, 395);
  ctx.lineTo(260, 420);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(740, 420);
  ctx.lineTo(835, 355);
  ctx.lineTo(920, 338);
  ctx.lineTo(1000, 375);
  ctx.lineTo(1000, 440);
  ctx.closePath();
  ctx.fill();
}

function drawLighthouseInteriorFrame() {
  // Large antique curved Fresnel bullseye ring & brass mullions behind the workbench
  ctx.save();
  ctx.strokeStyle = "rgba(155, 119, 57, 0.18)";
  ctx.lineWidth = 2;
  for (let r = 135; r <= 375; r += 60) {
    ctx.beginPath();
    ctx.arc(500, 280, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Lantern room iron-and-brass vertical window struts
  ctx.strokeStyle = "rgba(95, 72, 32, 0.25)";
  ctx.lineWidth = 3;
  [180, 390, 610, 820].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 560);
    ctx.stroke();
  });

  // Brass workbench floor plinth
  const floorGrad = ctx.createLinearGradient(0, 455, 0, 560);
  floorGrad.addColorStop(0, "#191c18");
  floorGrad.addColorStop(1, "#0b0d0c");
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 462, CONFIG.width, 98);

  ctx.strokeStyle = "rgba(212, 171, 92, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 462);
  ctx.lineTo(CONFIG.width, 462);
  ctx.stroke();

  // Optical centerline reference rule
  ctx.strokeStyle = "rgba(212, 171, 92, 0.14)";
  ctx.setLineDash([6, 8]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(90, 280);
  ctx.lineTo(915, 280);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ambient dust motes
  ambientDust.forEach((d) => {
    ctx.fillStyle = `rgba(236, 203, 131, ${d.alpha})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawOpticalRails() {
  nodes.forEach((node) => {
    ctx.save();
    // Vertical brass mounting rail
    ctx.strokeStyle = "rgba(155, 119, 57, 0.45)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(node.x, CONFIG.minY - 18);
    ctx.lineTo(node.x, CONFIG.maxY + 18);
    ctx.stroke();

    ctx.strokeStyle = "rgba(236, 203, 131, 0.28)";
    ctx.lineWidth = 1.5;
    for (let y = CONFIG.minY; y <= CONFIG.maxY; y += 20) {
      ctx.beginPath();
      ctx.moveTo(node.x - 8, y);
      ctx.lineTo(node.x - 3, y);
      ctx.moveTo(node.x + 3, y);
      ctx.lineTo(node.x + 8, y);
      ctx.stroke();
    }

    // Brass base pedestal on optical bench
    ctx.fillStyle = "#5f4820";
    ctx.fillRect(node.x - 16, 444, 32, 18);
    ctx.strokeStyle = "#d4ab5c";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(node.x - 16, 444, 32, 18);
    ctx.restore();
  });
}

function samplePointOnRay(ray, t) {
  const pts = ray.points;
  const totalSegs = pts.length - 1;
  const scaled = clamp(t, 0, 0.9999) * totalSegs;
  const idx = Math.floor(scaled);
  const localT = scaled - idx;
  const a = pts[idx];
  const b = pts[idx + 1];
  return {
    x: a.x + (b.x - a.x) * localT,
    y: a.y + (b.y - a.y) * localT
  };
}

function drawRaysAndParticles() {
  const cfg = getLevelConfig(game.level);
  const target = cfg.target;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Beam trajectory preview: dashed un-fogged assembly path & forward aim extension
  ctx.save();
  ctx.setLineDash([5, 6]);
  ctx.lineWidth = 1.2;
  assemblyPaths.forEach((ray) => {
    ctx.strokeStyle = game.level === 2
      ? "rgba(244, 238, 223, 0.24)"
      : "rgba(236, 203, 131, 0.18)";
    ctx.beginPath();
    ray.points.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    const last = ray.points[ray.points.length - 1];
    ctx.lineTo(last.x + 36, last.y + Math.tan(ray.outTheta) * 36);
    ctx.stroke();
  });
  ctx.restore();

  rayPaths.forEach((ray, rIdx) => {
    const isLocked = optics.isTargetLocked && ray.hitTarget;
    const isIndividualHit = ray.hitTarget;
    const isClipped = ray.missedPrisms > 0;
    const glowColor = isLocked || isIndividualHit
      ? "rgba(118, 201, 140, 0.28)"
      : isClipped
      ? "rgba(217, 93, 71, 0.16)"
      : "rgba(232, 155, 53, 0.22)";

    const coreColor = isLocked || isIndividualHit
      ? "#b9f0c7"
      : ray.refractedByFog
      ? "#e08e45"
      : isClipped
      ? "rgba(217, 118, 86, 0.65)"
      : "rgba(242, 193, 98, 0.9)";

    // Outer volumetric beam glow
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = isLocked ? 10 : isIndividualHit ? 8.5 : 7;
    ctx.beginPath();
    ray.points.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    // Crisp golden / emerald-locked particle ray core
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = isLocked ? 2.5 : isIndividualHit ? 2.1 : 1.75;
    ctx.beginPath();
    ray.points.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    // Draw sparks at clipped prism points
    ray.points.forEach((p, idx) => {
      if (idx > 0 && idx < ray.points.length - 1 && p.clipped) {
        ctx.fillStyle = "rgba(217, 93, 71, 0.85)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Individual ray arrival marker & above/below alignment guidance at target plane
    const clampedEndY = clamp(ray.endY, 24, CONFIG.height - 24);
    ctx.save();
    ctx.fillStyle = isIndividualHit
      ? "#76c98c"
      : ray.status === "above"
      ? "#ffbe5c"
      : ray.status === "below"
      ? "#e89b35"
      : "#d95d47";
    ctx.beginPath();
    ctx.arc(target.x, clampedEndY, isIndividualHit ? 4 : 3.2, 0, Math.PI * 2);
    ctx.fill();

    if (!isIndividualHit && !isClipped) {
      const arrow = ray.status === "above" ? "▼" : "▲";
      ctx.font = "700 9px monospace";
      ctx.textAlign = "left";
      ctx.fillText(`R${rIdx + 1}${arrow}`, target.x + 12, clampedEndY + 3);
    }
    ctx.restore();
  });

  // Streaming photons along each optical path
  particles.forEach((p) => {
    const ray = rayPaths[p.rayIndex];
    if (!ray) return;
    const pt = samplePointOnRay(ray, p.progress);
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.surge ? "#fff6dc" : ray.hitTarget ? "#c8f7d3" : "#ffbe5c";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawBeaconSource() {
  const cfg = getLevelConfig(game.level);
  const { x, y } = cfg.source;

  ctx.save();
  // Warm amber lantern aura
  const aura = ctx.createRadialGradient(x, y, 4, x, y, 56);
  aura.addColorStop(0, "rgba(255, 224, 150, 0.92)");
  aura.addColorStop(0.45, "rgba(232, 155, 53, 0.35)");
  aura.addColorStop(1, "rgba(232, 155, 53, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, y, 56, 0, Math.PI * 2);
  ctx.fill();

  // Brass collimator nozzle housing
  ctx.fillStyle = "#5f4820";
  ctx.strokeStyle = "#d4ab5c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 32, y - 24, 38, 48, 6);
  ctx.fill();
  ctx.stroke();

  // Aperture jaw lines reflecting current beamWidth
  const jawGap = 6 + (game.beamWidth / CONFIG.maxBeam) * 18;
  ctx.fillStyle = "#141816";
  ctx.fillRect(x + 2, y - 22, 10, 22 - jawGap);
  ctx.fillRect(x + 2, y + jawGap, 10, 22 - jawGap);

  // Glowing filament core
  ctx.fillStyle = "#fff4d4";
  ctx.beginPath();
  ctx.arc(x - 6, y, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#e6dcc5";
  ctx.font = "600 10px monospace";
  ctx.textAlign = "center";
  ctx.fillText("BEACON SOURCE", x - 4, y + 46);
  ctx.restore();
}

function drawFresnelPrism(node, index) {
  const isSelected = index === game.selectedNode;
  const h = node.halfHeight;

  ctx.save();
  ctx.translate(node.x, node.y);

  // Selection brass reticle ring
  if (isSelected) {
    ctx.strokeStyle = "rgba(255, 190, 92, 0.72)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, h + 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.rotate((node.angle * Math.PI) / 180);

  // Brass prism carriage
  ctx.fillStyle = "#3c2e16";
  ctx.strokeStyle = isSelected ? "#ffbe5c" : "#b58d46";
  ctx.lineWidth = isSelected ? 2.4 : 1.6;
  ctx.beginPath();
  ctx.roundRect(-14, -h - 7, 28, (h + 7) * 2, 5);
  ctx.fill();
  ctx.stroke();

  // Translucent green-gold Fresnel glass lens body
  const lensGrad = ctx.createLinearGradient(-12, 0, 12, 0);
  lensGrad.addColorStop(0, "rgba(117, 166, 147, 0.25)");
  lensGrad.addColorStop(0.5, "rgba(236, 203, 131, 0.42)");
  lensGrad.addColorStop(1, "rgba(117, 166, 147, 0.25)");

  ctx.fillStyle = lensGrad;
  ctx.strokeStyle = isSelected ? "#f6dfaa" : "#75a693";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(13, -h * 0.65);
  ctx.lineTo(13, h * 0.65);
  ctx.lineTo(0, h);
  ctx.lineTo(-13, h * 0.65);
  ctx.lineTo(-13, -h * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Fresnel horizontal stepped ridges
  ctx.strokeStyle = "rgba(244, 238, 223, 0.32)";
  ctx.lineWidth = 1;
  for (let ry = -h + 10; ry <= h - 10; ry += 10) {
    ctx.beginPath();
    ctx.moveTo(-9, ry);
    ctx.lineTo(9, ry);
    ctx.stroke();
  }

  // Center brass pivot pin
  ctx.fillStyle = isSelected ? "#ffbe5c" : "#d4ab5c";
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Label below prism
  ctx.save();
  ctx.fillStyle = isSelected ? "#eccb83" : "#bdb39b";
  ctx.font = "600 10px monospace";
  ctx.textAlign = "center";
  ctx.fillText(`NODE 0${index + 1} (${node.angle > 0 ? "+" : ""}${node.angle}°)`, node.x, node.y + h + 26);
  ctx.restore();
}

function drawTargetAperture() {
  const cfg = getLevelConfig(game.level);
  const { x, y, radius } = cfg.target;
  const locked = optics.isTargetLocked;
  const hits = optics.hitsOnTarget;

  ctx.save();
  // Horizontal target axis guide line leading into aperture
  ctx.strokeStyle = locked ? "rgba(118, 201, 140, 0.4)" : "rgba(236, 203, 131, 0.25)";
  ctx.setLineDash([4, 5]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - 150, y);
  ctx.lineTo(x + 42, y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.translate(x, y);

  // High-contrast target halo
  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, radius + 34);
  glow.addColorStop(0, locked ? "rgba(118, 201, 140, 0.65)" : hits > 0 ? "rgba(232, 155, 53, 0.36)" : "rgba(212, 171, 92, 0.24)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 34, 0, Math.PI * 2);
  ctx.fill();

  // Dark recessed optical receiver backing so aperture stands out clearly
  ctx.fillStyle = "rgba(10, 16, 14, 0.78)";
  ctx.beginPath();
  ctx.arc(0, 0, radius + 10, 0, Math.PI * 2);
  ctx.fill();

  // Outer brass bezel
  ctx.strokeStyle = locked ? "#76c98c" : "#eccb83";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 10, 0, Math.PI * 2);
  ctx.stroke();

  // 5-ray progress arc segments around the outer bezel
  for (let i = 0; i < CONFIG.rayCount; i++) {
    const startA = -Math.PI / 2 + (i * Math.PI * 2) / CONFIG.rayCount + 0.08;
    const endA = -Math.PI / 2 + ((i + 1) * Math.PI * 2) / CONFIG.rayCount - 0.08;
    ctx.strokeStyle = i < hits ? "#76c98c" : "rgba(212, 171, 92, 0.25)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 16, startA, endA);
    ctx.stroke();
  }

  // Effective capture aperture ring & crosshairs
  ctx.strokeStyle = locked ? "#f4eedf" : "#ffbe5c";
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = "rgba(244, 238, 223, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-radius - 6, 0);
  ctx.lineTo(radius + 6, 0);
  ctx.moveTo(0, -radius - 6);
  ctx.lineTo(0, radius + 6);
  ctx.stroke();

  // Center bullseye crystal
  ctx.fillStyle = locked ? "#76c98c" : hits > 0 ? "#ffbe5c" : "#d4ab5c";
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  ctx.save();
  ctx.fillStyle = locked ? "#76c98c" : "#f4eedf";
  ctx.font = "700 10px monospace";
  ctx.textAlign = "center";
  ctx.fillText(
    locked ? `APERTURE LOCKED (${hits}/5)` : `TARGET APERTURE (${hits}/5)`,
    x,
    y + radius + 34
  );
  ctx.restore();
}

function drawSeaFogBands() {
  fogBands.forEach((band, idx) => {
    ctx.save();
    const grad = ctx.createRadialGradient(band.x, band.y, 6, band.x, band.y, band.halfHeight + 12);
    grad.addColorStop(0, "rgba(117, 166, 147, 0.34)");
    grad.addColorStop(0.65, "rgba(75, 115, 101, 0.20)");
    grad.addColorStop(1, "rgba(15, 35, 30, 0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(band.x, band.y, band.width * 0.72, band.halfHeight, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle refraction wave lines inside the fog column
    ctx.strokeStyle = "rgba(189, 179, 155, 0.25)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let dy = -band.halfHeight * 0.7; dy <= band.halfHeight * 0.7; dy += 14) {
      const waveX = band.x + Math.sin(game.levelElapsed * 2.5 + dy * 0.1 + idx) * 8;
      ctx.moveTo(waveX - 14, band.y + dy);
      ctx.lineTo(waveX + 14, band.y + dy + band.refractDir * 4);
    }
    ctx.stroke();

    ctx.fillStyle = "rgba(236, 203, 131, 0.65)";
    ctx.font = "600 9px monospace";
    ctx.textAlign = "center";
    ctx.fillText("FOG REFRACTION", band.x, band.y - band.halfHeight - 6);
    ctx.restore();
  });
}

function drawSpotlightVisibilityMask() {
  const lampX = 110;
  const lampY = 72;
  const angle = game.spotlightAngle;
  const coneHalfAngle = 0.42;
  const coneLength = 1040;

  // Build softer darkness veil so scene structure stays legible while spotlight reveals detail
  maskCtx.clearRect(0, 0, CONFIG.width, CONFIG.height);
  maskCtx.globalCompositeOperation = "source-over";
  maskCtx.fillStyle = "rgba(6, 10, 8, 0.76)";
  maskCtx.fillRect(0, 0, CONFIG.width, CONFIG.height);

  // Carve out the wide rotating lighthouse spotlight cone
  maskCtx.globalCompositeOperation = "destination-out";

  const coneGrad = maskCtx.createRadialGradient(lampX, lampY, 24, lampX, lampY, coneLength);
  coneGrad.addColorStop(0, "rgba(0,0,0,1)");
  coneGrad.addColorStop(0.8, "rgba(0,0,0,0.96)");
  coneGrad.addColorStop(1, "rgba(0,0,0,0.4)");

  maskCtx.fillStyle = coneGrad;
  maskCtx.beginPath();
  maskCtx.moveTo(lampX, lampY);
  maskCtx.arc(lampX, lampY, coneLength, angle - coneHalfAngle, angle + coneHalfAngle);
  maskCtx.closePath();
  maskCtx.fill();

  // Keep orientation pools around beacon source, all prism hubs, and target aperture
  const cfg = getLevelConfig(2);
  const hubs = [
    { x: cfg.source.x, y: cfg.source.y, r: 74, a: 0.85 },
    { x: cfg.target.x, y: cfg.target.y, r: 78, a: 0.82 },
    ...nodes.map((n, idx) => ({
      x: n.x,
      y: n.y,
      r: idx === game.selectedNode ? 72 : 54,
      a: idx === game.selectedNode ? 0.82 : 0.56
    }))
  ];

  hubs.forEach((hub) => {
    const g = maskCtx.createRadialGradient(hub.x, hub.y, 8, hub.x, hub.y, hub.r);
    g.addColorStop(0, `rgba(0,0,0,${hub.a})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    maskCtx.fillStyle = g;
    maskCtx.beginPath();
    maskCtx.arc(hub.x, hub.y, hub.r, 0, Math.PI * 2);
    maskCtx.fill();
  });

  // Draw darkness mask onto main scene
  ctx.drawImage(maskCanvas, 0, 0);

  // Draw warm golden volumetric spotlight beam glaze + overhead turret fixture
  ctx.save();
  const beamGlaze = ctx.createRadialGradient(lampX, lampY, 10, lampX, lampY, coneLength);
  beamGlaze.addColorStop(0, "rgba(255, 210, 115, 0.22)");
  beamGlaze.addColorStop(0.6, "rgba(232, 155, 53, 0.08)");
  beamGlaze.addColorStop(1, "rgba(232, 155, 53, 0)");

  ctx.fillStyle = beamGlaze;
  ctx.beginPath();
  ctx.moveTo(lampX, lampY);
  ctx.arc(lampX, lampY, coneLength, angle - coneHalfAngle, angle + coneHalfAngle);
  ctx.closePath();
  ctx.fill();

  // Brass spotlight turret mount
  ctx.translate(lampX, lampY);
  ctx.rotate(angle);
  ctx.fillStyle = "#5f4820";
  ctx.strokeStyle = "#eccb83";
  ctx.lineWidth = 2;
  ctx.fillRect(-14, -10, 28, 20);
  ctx.strokeRect(-14, -10, 28, 20);
  ctx.fillStyle = "#fff1c6";
  ctx.beginPath();
  ctx.arc(12, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawChamberOverlayIndicators() {
  if (!game.started) return;

  // Top-left live parallelism pill on canvas
  ctx.save();
  ctx.fillStyle = "rgba(13, 15, 14, 0.78)";
  ctx.strokeStyle = optics.isTargetLocked ? "#76c98c" : "rgba(212, 171, 92, 0.4)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(18, 16, 226, 30, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = optics.isTargetLocked
    ? "#76c98c"
    : optics.isParallelLocked
    ? "#eccb83"
    : "#bdb39b";
  ctx.font = "600 10px monospace";
  ctx.textAlign = "left";
  const label = optics.isTargetLocked
    ? "● TARGET LOCKED · PRESS SPACE"
    : optics.isParallelLocked
    ? "● RAYS PARALLEL · AIM APERTURE"
    : `○ PARALLELISM: ${optics.parallelScore}%`;
  ctx.fillText(label, 30, 35);

  if (game.level === 2) {
    ctx.fillStyle = optics.fogDeflectionActive ? "#e89b35" : "#75a693";
    ctx.textAlign = "right";
    ctx.fillText(
      optics.fogDeflectionActive ? "▲ SEA-FOG REFRACTING RAYS" : "◆ SPOTLIGHT SWEEP ACTIVE",
      CONFIG.width - 20,
      35
    );
  }
  ctx.restore();

  // Temporary feedback banner
  if (game.messageTimer > 0 && game.message) {
    ctx.save();
    const borderCol =
      game.messageTone === "emerald"
        ? "#76c98c"
        : game.messageTone === "red"
        ? "#d95d47"
        : "#d4ab5c";
    ctx.fillStyle = "rgba(13, 16, 15, 0.88)";
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(270, 16, 460, 34, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f4eedf";
    ctx.font = "600 11px monospace";
    ctx.textAlign = "center";
    ctx.fillText(game.message, 500, 37);
    ctx.restore();
  }
}

function gameLoop(timestamp) {
  if (!game.lastFrame) game.lastFrame = timestamp;
  const delta = Math.min((timestamp - game.lastFrame) / 1000, 0.05);
  game.lastFrame = timestamp;

  update(delta);
  drawScene();
  requestAnimationFrame(gameLoop);
}

/* =========================================================
   CANVAS POINTER & KEYBOARD INPUTS
   ========================================================= */
function getCanvasCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height
  };
}

function onCanvasPointerDown(event) {
  if (!game.started || game.paused || game.finished || game.transitioning) return;
  const pos = getCanvasCoords(event);

  let hitIdx = -1;
  let bestDist = 64;
  nodes.forEach((node, idx) => {
    const d = Math.hypot(pos.x - node.x, pos.y - node.y);
    if (d < bestDist) {
      bestDist = d;
      hitIdx = idx;
    }
  });

  if (hitIdx !== -1) {
    selectNode(hitIdx);
    dragState.active = true;
    dragState.nodeIndex = hitIdx;
    dragState.offsetY = nodes[hitIdx].y - pos.y;
    canvas.style.cursor = "grabbing";
  }
}

function onCanvasPointerMove(event) {
  if (!dragState.active || !game.started || game.paused || game.finished) return;
  const pos = getCanvasCoords(event);
  const node = nodes[dragState.nodeIndex];
  if (!node) return;
  node.y = clamp(Math.round(pos.y + dragState.offsetY), CONFIG.minY, CONFIG.maxY);
  evaluateOpticalMilestones();
  updateHUD();
}

function onCanvasPointerUp() {
  if (dragState.active) {
    dragState.active = false;
    dragState.nodeIndex = -1;
    canvas.style.cursor = "crosshair";
  }
}

function onCanvasWheel(event) {
  if (!game.started || game.paused || game.finished || game.transitioning) return;
  event.preventDefault();
  const dir = event.deltaY > 0 ? 2 : -2;
  rotateNode(dir);
}

function handleKey(event) {
  const key = event.key.toLowerCase();

  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) {
    event.preventDefault();
  }

  if (key === "m") {
    toggleSound();
    return;
  }

  if (key === "p" || key === "escape") {
    if (!$("instructionsOverlay").classList.contains("hidden")) {
      closeManual();
      return;
    }
    if (game.started && !game.finished) {
      if (game.paused) resumeGame();
      else pauseGame();
    }
    return;
  }

  if (!game.started || game.paused || game.finished || game.transitioning) return;

  if (key === "1") selectNode(0);
  if (key === "2") selectNode(1);
  if (key === "3") selectNode(2);
  if (key === "tab") {
    event.preventDefault();
    selectNode((game.selectedNode + 1) % nodes.length);
  }

  const rotStep = event.shiftKey ? 5 : 1;
  const posStep = event.shiftKey ? 12 : 4;
  if (key === "a" || key === "arrowleft") rotateNode(-rotStep);
  if (key === "d" || key === "arrowright") rotateNode(rotStep);
  if (key === "w" || key === "arrowup") moveNode(-posStep);
  if (key === "s" || key === "arrowdown") moveNode(posStep);
  if (key === "q") adjustBeam(-1);
  if (key === "e") adjustBeam(1);
  if (key === " " || key === "enter") fireBeam();
}

/* =========================================================
   EVENT BINDINGS
   ========================================================= */
function bindEvents() {
  $("startBtn").addEventListener("click", startGame);
  $("instructionsBtn").addEventListener("click", () => openManual("startOverlay"));
  $("levelInfoBtn").addEventListener("click", () => {
    sound.click();
    showOverlay("levelsOverlay");
  });
  $("levelsBackBtn").addEventListener("click", () => {
    sound.click();
    showOverlay("startOverlay");
  });
  $("instructionsBackBtn").addEventListener("click", closeManual);

  $("topHelpBtn").addEventListener("click", () => openManual("startOverlay"));
  $("soundToggleBtn").addEventListener("click", toggleSound);
  $("menuSoundBtn").addEventListener("click", toggleSound);
  $("topMenuBtn").addEventListener("click", returnToMainMenu);

  $("node1Btn").addEventListener("click", () => selectNode(0));
  $("node2Btn").addEventListener("click", () => selectNode(1));
  $("node3Btn").addEventListener("click", () => selectNode(2));

  $("rotateCoarseLeft").addEventListener("click", () => rotateNode(-5));
  $("rotateLeft").addEventListener("click", () => rotateNode(-1));
  $("rotateRight").addEventListener("click", () => rotateNode(1));
  $("rotateCoarseRight").addEventListener("click", () => rotateNode(5));
  $("angleSlider").addEventListener("input", (e) => setNodeAngle(Number(e.target.value)));

  $("posCoarseUp").addEventListener("click", () => moveNode(-12));
  $("posUp").addEventListener("click", () => moveNode(-2));
  $("posDown").addEventListener("click", () => moveNode(2));
  $("posCoarseDown").addEventListener("click", () => moveNode(12));
  $("posSlider").addEventListener("input", (e) => setNodeY(Number(e.target.value)));

  $("beamNarrow").addEventListener("click", () => adjustBeam(-1));
  $("beamWiden").addEventListener("click", () => adjustBeam(1));
  $("beamSlider").addEventListener("input", (e) => setBeamWidth(Number(e.target.value)));

  $("fireBtn").addEventListener("click", fireBeam);
  $("pauseBtn").addEventListener("click", pauseGame);
  $("resumeBtn").addEventListener("click", resumeGame);
  $("restartBtn").addEventListener("click", restartLevel);
  $("pauseRestartBtn").addEventListener("click", restartLevel);
  $("pauseInstructionsBtn").addEventListener("click", () => openManual("pauseOverlay"));
  $("pauseMenuBtn").addEventListener("click", returnToMainMenu);
  $("resultMenuBtn").addEventListener("click", returnToMainMenu);

  canvas.addEventListener("mousedown", onCanvasPointerDown);
  window.addEventListener("mousemove", onCanvasPointerMove);
  window.addEventListener("mouseup", onCanvasPointerUp);
  canvas.addEventListener("wheel", onCanvasWheel, { passive: false });

  document.addEventListener("keydown", handleKey);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && game.started && !game.paused && !game.finished) {
      pauseGame();
    }
  });
}

// Boot
createBackgroundProps();
const initCfg = getLevelConfig(1);
nodes = initCfg.nodes.map((n) => ({ ...n }));
traceOpticalSystem();
bindEvents();
updateSoundUI();
updateHUD();
drawScene();
requestAnimationFrame(gameLoop);
