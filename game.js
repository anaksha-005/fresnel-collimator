
"use strict";

// ============================================================
// G1027 - FRESNEL COLLIMATOR
// Cinematic Lighthouse Optical Alignment Adventure
// ============================================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const $ = (id) => document.getElementById(id);

const W = canvas.width;
const H = canvas.height;

const ui = {
    soundBtn: $("soundBtn"),

    levelOneBtn: $("levelOneBtn"),
    levelTwoBtn: $("levelTwoBtn"),

    selectPrismOne: $("selectPrismOne"),
    selectPrismTwo: $("selectPrismTwo"),

    beamToggleBtn: $("beamToggleBtn"),
    pauseBtn: $("pauseBtn"),
    restartBtn: $("restartBtn"),

    prismOneAngle: $("prismOneAngle"),
    prismTwoAngle: $("prismTwoAngle"),
    outputCondition: $("outputCondition"),
    apertureResponse: $("apertureResponse"),
    environmentReadout: $("environmentReadout"),

    environmentStatus: $("environmentStatus"),
    missionStatus: $("missionStatus"),
    levelChallenge: $("levelChallenge"),
    levelDescription: $("levelDescription"),

    hudLevel: $("hudLevel"),
    timer: $("timer"),
    score: $("score"),
    alignmentText: $("alignmentText"),
    targetStatus: $("targetStatus"),
    alignmentMeter: $("alignmentMeter"),

    overlay: $("overlay"),
    panelEyebrow: $("panelEyebrow"),
    panelTitle: $("panelTitle"),
    panelText: $("panelText"),
    primaryBtn: $("primaryBtn"),
    secondaryBtn: $("secondaryBtn"),

    toast: $("toast")
};

// ------------------------------------------------------------
// GAME CONFIGURATION
// ------------------------------------------------------------

const LEVELS = {
    1: {
        name: "OPTICAL CALIBRATION",
        challenge: "LEVEL 01 / BEACON CALIBRATION",
        description:
            "Align two prism assemblies to transform scattered lighthouse rays into a narrow, parallel beam. No active fog interference.",
        duration: 100,
        fog: false,
        spotlight: false,
        targetX: 875,
        targetY: 310,
        startNodes: [
            { x: 350, y: 330, angle: -12 },
            { x: 635, y: 330, angle: 12 }
        ]
    },

    2: {
        name: "THE FOG FRONT",
        challenge: "LEVEL 02 / ATMOSPHERIC FINALE",
        description:
            "Master the collimator under pressure. Moving sea-fog refraction bands distort the beam while a rotating lighthouse spotlight restricts visibility.",
        duration: 135,
        fog: true,
        spotlight: true,
        targetX: 875,
        targetY: 310,
        startNodes: [
            { x: 350, y: 350, angle: -17 },
            { x: 635, y: 285, angle: 15 }
        ]
    }
};

// ------------------------------------------------------------
// GAME STATE
// ------------------------------------------------------------

const game = {
    state: "menu",
    level: 1,

    score: 0,
    completedLevels: new Set(),

    timeLeft: 100,
    alignment: 0,
    stableTime: 0,

    selectedPrism: 1,
    beamOn: true,
    soundOn: false,

    nodes: [],

    dragging: false,
    dragOffsetX: 0,
    dragOffsetY: 0,

    lastTime: 0,
    elapsed: 0,

    fogOffset: 0,
    spotlightAngle: -0.7,

    toastTimeout: null,
    animationId: null,

    completionAwarded: false
};

// ------------------------------------------------------------
// AUDIO
// ------------------------------------------------------------

let audioContext = null;

function playTone(frequency = 440, duration = 0.1, type = "sine") {
    if (!game.soundOn) return;

    try {
        audioContext ??= new (
            window.AudioContext || window.webkitAudioContext
        )();

        if (audioContext.state === "suspended") {
            audioContext.resume();
        }

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = type;
        oscillator.frequency.value = frequency;

        gain.gain.setValueAtTime(0.08, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + duration
        );

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + duration);
    } catch (error) {
        console.warn("Audio unavailable:", error);
    }
}

// ------------------------------------------------------------
// UTILITIES
// ------------------------------------------------------------

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function lerp(a, b, amount) {
    return a + (b - a) * amount;
}

function degreesToRadians(degrees) {
    return degrees * Math.PI / 180;
}

function formatTime(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(total / 60);
    const remaining = total % 60;

    return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

function roundedRect(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);

    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(
        x + width,
        y + height,
        x + width - r,
        y + height
    );
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function showToast(message) {
    if (!ui.toast) return;

    ui.toast.textContent = message;
    ui.toast.classList.add("visible");

    clearTimeout(game.toastTimeout);

    game.toastTimeout = setTimeout(() => {
        ui.toast.classList.remove("visible");
    }, 2200);
}

// ------------------------------------------------------------
// LEVEL SETUP
// ------------------------------------------------------------

function createNodes(level) {
    const settings = LEVELS[level];

    game.nodes = settings.startNodes.map((node, index) => ({
        id: index + 1,
        x: node.x,
        y: node.y,
        angle: node.angle,
        width: 1,
        radius: 27
    }));
}

function startLevel(level) {
    if (level === 2 && !game.completedLevels.has(1)) {
        showToast("Complete Level 1 to unlock this mission.");
        return;
    }

    game.level = level;

    const settings = LEVELS[level];

    game.state = "playing";
    game.timeLeft = settings.duration;
    game.alignment = 0;
    game.stableTime = 0;
    game.elapsed = 0;

    game.fogOffset = 0;
    game.spotlightAngle = -0.7;

    game.selectedPrism = 1;
    game.beamOn = true;
    game.completionAwarded = false;

    createNodes(level);

    hideOverlay();
    updateLevelButtons();
    updateUI();

    showToast(
        level === 1
            ? "Mission started: calibrate the beacon."
            : "Warning: atmospheric interference detected."
    );

    playTone(520, 0.15);
}

function restartLevel() {
    if (game.state === "menu") {
        startLevel(1);
        return;
    }

    startLevel(game.level);
}

function updateLevelButtons() {
    if (!ui.levelTwoBtn) return;

    const unlocked = game.completedLevels.has(1);

    ui.levelTwoBtn.disabled = !unlocked;
    ui.levelTwoBtn.classList.toggle("locked", !unlocked);
    ui.levelTwoBtn.setAttribute("aria-disabled", String(!unlocked));
}

// ------------------------------------------------------------
// OVERLAY SYSTEM
// ------------------------------------------------------------

function showOverlay({
    eyebrow = "MISSION CONTROL",
    title = "FRESNEL COLLIMATOR",
    text = "",
    primary = "START MISSION",
    secondary = "HOW TO PLAY",
    primaryAction = null,
    secondaryAction = null,
    showSecondary = true
}) {
    game.overlayPrimaryAction = primaryAction;
    game.overlaySecondaryAction = secondaryAction;

    ui.panelEyebrow.textContent = eyebrow;
    ui.panelTitle.textContent = title;
    ui.panelText.textContent = text;

    ui.primaryBtn.textContent = primary;
    ui.secondaryBtn.textContent = secondary;

    ui.secondaryBtn.style.display = showSecondary ? "" : "none";

    ui.overlay.classList.remove("hidden");
}

function hideOverlay() {
    ui.overlay.classList.add("hidden");
}

function showMainMenu() {
    game.state = "menu";

    showOverlay({
        eyebrow: "COASTAL OPTICAL RESEARCH STATION",
        title: "FRESNEL COLLIMATOR",
        text:
            "A lighthouse beacon is losing its precision. Control the prism assemblies, narrow the scattered rays and guide a perfectly aligned beam into the distant aperture.\n\nYour calibration skills will be tested against the elements.",
        primary: "START LEVEL 1",
        secondary: "HOW TO PLAY",
        primaryAction: () => startLevel(1),
        secondaryAction: showInstructions
    });

    updateUI();
}

function showInstructions() {
    showOverlay({
        eyebrow: "FIELD MANUAL / CONTROL GUIDE",
        title: "MASTER THE BEAM",
        text:
            "OBJECTIVE\nAlign the two prism assemblies so the outgoing light reaches the target aperture as a narrow, parallel beam.\n\nMOUSE\nDrag either prism to reposition it.\n\nA / D\nRotate the selected prism.\n\nW / S\nAdjust the beam width.\n\n1 / 2\nSelect Prism One or Prism Two.\n\nSPACE\nSwitch the beam on or off.\n\nP\nPause or resume.\n\nR\nRestart the current level.\n\nLEVEL 2\nWatch moving sea-fog bands and the rotating spotlight. Keep the beam visible while maintaining alignment.\n\nHold alignment above 94% with the beam on to complete the mission.",
        primary: "START LEVEL 1",
        secondary: "BACK TO MENU",
        primaryAction: () => startLevel(1),
        secondaryAction: showMainMenu
    });
}

function showPauseScreen() {
    showOverlay({
        eyebrow: "MISSION TEMPORARILY SUSPENDED",
        title: "PAUSED",
        text:
            "The optical calibration is on hold. Your current prism positions and remaining mission time have been preserved.",
        primary: "RESUME MISSION",
        secondary: "RESTART LEVEL",
        primaryAction: resumeGame,
        secondaryAction: restartLevel
    });
}

function showFailureScreen(reason) {
    game.state = "failed";

    showOverlay({
        eyebrow: "MISSION FAILURE",
        title: "BEACON LOST",
        text: reason,
        primary: "RETRY LEVEL",
        secondary: "MAIN MENU",
        primaryAction: restartLevel,
        secondaryAction: showMainMenu
    });

    playTone(160, 0.35, "triangle");
}

function showCompletionScreen() {
    game.state = "complete";

    if (!game.completionAwarded) {
        game.completionAwarded = true;

        if (!game.completedLevels.has(game.level)) {
            game.completedLevels.add(game.level);
            game.score += 1000;
        }
    }

    updateLevelButtons();
    updateUI();

    if (game.level === 1) {
        showOverlay({
            eyebrow: "OPTICAL CALIBRATION SUCCESSFUL",
            title: "BEACON ALIGNED",
            text:
                "Excellent work. The scattered rays have been transformed into a focused, parallel beam.\n\nLevel 2 is now unlocked. Prepare for moving fog bands and restricted spotlight visibility.",
            primary: "START LEVEL 2",
            secondary: "MAIN MENU",
            primaryAction: () => startLevel(2),
            secondaryAction: showMainMenu
        });
    } else {
        showOverlay({
            eyebrow: "FINAL MISSION COMPLETED",
            title: "MASTER COLLIMATOR",
            text:
                "The beacon has successfully penetrated the fog front. Both prism assemblies are calibrated and the target aperture has received the focused beam.\n\nYou have mastered the Fresnel Collimator.",
            primary: "PLAY AGAIN",
            secondary: "MAIN MENU",
            primaryAction: () => startLevel(1),
            secondaryAction: showMainMenu
        });
    }

    playTone(660, 0.18);
    setTimeout(() => playTone(880, 0.25), 160);
}

// ------------------------------------------------------------
// PAUSE AND RESUME
// ------------------------------------------------------------

function pauseGame() {
    if (game.state !== "playing") return;

    game.state = "paused";
    showPauseScreen();
    updateUI();
}

function resumeGame() {
    if (game.state !== "paused") return;

    game.state = "playing";
    hideOverlay();
    updateUI();
}

function togglePause() {
    if (game.state === "playing") {
        pauseGame();
    } else if (game.state === "paused") {
        resumeGame();
    }
}

// ------------------------------------------------------------
// OPTICAL ALIGNMENT CALCULATION
// ------------------------------------------------------------

function getOpticalQuality() {
    const [first, second] = game.nodes;

    if (!first || !second) return 0;

    const settings = LEVELS[game.level];

    // The two prism angles should compensate for one another.
    const angleError = Math.abs(first.angle + second.angle);

    // The nodes should sit close to the calibrated optical axis.
    const averageY = (first.y + second.y) / 2;
    const verticalError = Math.abs(averageY - settings.targetY);

    // Excessive difference in prism heights bends the output beam.
    const heightDifference = Math.abs(first.y - second.y);

    // Distance should remain within a useful optical assembly range.
    const spacing = second.x - first.x;
    const spacingError = Math.abs(spacing - 285);

    let quality = 100;

    quality -= angleError * 1.45;
    quality -= verticalError * 0.11;
    quality -= heightDifference * 0.065;
    quality -= spacingError * 0.055;

    // Beam width influences collimation precision.
    const widthError = Math.abs(first.width - 0.7);
    quality -= widthError * 7;

    // Level 2 introduces environmental interference.
    if (settings.fog) {
        const fogPenalty = getFogPenalty();
        quality -= fogPenalty;
    }

    if (settings.spotlight && !isTargetVisible()) {
        quality -= 3.5;
    }

    return clamp(Math.round(quality), 0, 100);
}

function getFogPenalty() {
    if (game.level !== 2) return 0;

    const bandPosition = (game.fogOffset % 850);
    const first = game.nodes[0];

    const distance = Math.abs(first.x - bandPosition);

    return distance < 100
        ? (1 - distance / 100) * 5
        : 0;
}

function getBeamGeometry() {
    const [first, second] = game.nodes;

    const source = {
        x: 125,
        y: 310
    };

    const target = {
        x: LEVELS[game.level].targetX,
        y: LEVELS[game.level].targetY
    };

    const firstDeflection = first.angle * 0.55;
    const secondDeflection = second.angle * 0.55;

    const middleY = first.y + firstDeflection * 1.7;
    const outputY = second.y + (firstDeflection + secondDeflection) * 2.1;

    return {
        source,
        first,
        second,
        target,
        middle: {
            x: first.x,
            y: middleY
        },
        output: {
            x: target.x,
            y: outputY
        }
    };
}

// ------------------------------------------------------------
// SPOTLIGHT VISIBILITY
// ------------------------------------------------------------

function isTargetVisible() {
    if (game.level !== 2) return true;

    const target = {
        x: LEVELS[2].targetX,
        y: LEVELS[2].targetY
    };

    const origin = {
        x: 220,
        y: 160
    };

    const targetAngle = Math.atan2(
        target.y - origin.y,
        target.x - origin.x
    );

    let difference = Math.abs(targetAngle - game.spotlightAngle);

    while (difference > Math.PI) {
        difference = Math.abs(difference - Math.PI * 2);
    }

    return difference < 1.05;
}

// ------------------------------------------------------------
// USER CONTROLS
// ------------------------------------------------------------

function selectPrism(number) {
    game.selectedPrism = number;

    ui.selectPrismOne.classList.toggle("selected", number === 1);
    ui.selectPrismTwo.classList.toggle("selected", number === 2);

    showToast(`PRISM ${number} SELECTED`);
}

function selectedNode() {
    return game.nodes[game.selectedPrism - 1];
}

function rotateSelected(amount) {
    if (game.state !== "playing") return;

    const node = selectedNode();
    if (!node) return;

    node.angle = clamp(node.angle + amount, -35, 35);

    playTone(300 + Math.abs(node.angle) * 4, 0.04);
    updateUI();
}

function adjustBeamWidth(amount) {
    if (game.state !== "playing") return;

    const node = selectedNode();
    if (!node) return;

    node.width = clamp(node.width + amount, 0.25, 1.8);

    updateUI();
}

function toggleBeam() {
    if (game.state !== "playing") return;

    game.beamOn = !game.beamOn;

    updateUI();

    showToast(game.beamOn ? "BEACON BEAM ACTIVATED" : "BEACON BEAM DISABLED");

    playTone(game.beamOn ? 600 : 220, 0.1);
}

// ------------------------------------------------------------
// POINTER AND DRAG CONTROLS
// ------------------------------------------------------------

function getCanvasPosition(event) {
    const rect = canvas.getBoundingClientRect();

    return {
        x: (event.clientX - rect.left) * (W / rect.width),
        y: (event.clientY - rect.top) * (H / rect.height)
    };
}

function pointerDown(event) {
    if (game.state !== "playing") return;

    const position = getCanvasPosition(event);

    let closest = null;
    let closestDistance = Infinity;

    game.nodes.forEach((node) => {
        const distance = Math.hypot(
            position.x - node.x,
            position.y - node.y
        );

        if (distance < 48 && distance < closestDistance) {
            closest = node;
            closestDistance = distance;
        }
    });

    if (!closest) return;

    game.selectedPrism = closest.id;
    game.dragging = true;

    game.dragOffsetX = position.x - closest.x;
    game.dragOffsetY = position.y - closest.y;

    canvas.setPointerCapture?.(event.pointerId);

    selectPrism(closest.id);
}

function pointerMove(event) {
    if (!game.dragging || game.state !== "playing") return;

    const position = getCanvasPosition(event);
    const node = selectedNode();

    if (!node) return;

    node.x = clamp(position.x - game.dragOffsetX, 250, 760);
    node.y = clamp(position.y - game.dragOffsetY, 185, 445);

    // Maintain the correct optical order.
    const first = game.nodes[0];
    const second = game.nodes[1];

    first.x = clamp(first.x, 250, 530);
    second.x = clamp(second.x, 480, 760);

    if (first.x >= second.x - 80) {
        if (node.id === 1) {
            first.x = second.x - 80;
        } else {
            second.x = first.x + 80;
        }
    }

    updateUI();
}

function pointerUp() {
    game.dragging = false;
}

canvas.addEventListener("pointerdown", pointerDown);
canvas.addEventListener("pointermove", pointerMove);
canvas.addEventListener("pointerup", pointerUp);
canvas.addEventListener("pointercancel", pointerUp);

// ------------------------------------------------------------
// KEYBOARD CONTROLS
// ------------------------------------------------------------

window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();

    if (
        [" ", "arrowup", "arrowdown", "arrowleft", "arrowright"]
            .includes(key)
    ) {
        event.preventDefault();
    }

    if (key === "escape") {
        if (game.state === "playing") {
            showMainMenu();
        }
        return;
    }

    if (key === "p") {
        togglePause();
        return;
    }

    if (key === "r") {
        restartLevel();
        return;
    }

    if (game.state !== "playing") return;

    if (key === "1") selectPrism(1);
    if (key === "2") selectPrism(2);

    if (key === "a" || key === "arrowleft") {
        rotateSelected(-1);
    }

    if (key === "d" || key === "arrowright") {
        rotateSelected(1);
    }

    if (key === "w" || key === "arrowup") {
        adjustBeamWidth(-0.05);
    }

    if (key === "s" || key === "arrowdown") {
        adjustBeamWidth(0.05);
    }

    if (key === " ") {
        toggleBeam();
    }
});

// ------------------------------------------------------------
// CANVAS BACKGROUND
// ------------------------------------------------------------

function drawSky() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);

    gradient.addColorStop(0, "#071526");
    gradient.addColorStop(0.52, "#102c43");
    gradient.addColorStop(1, "#183e51");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    // Stars
    for (let i = 0; i < 65; i++) {
        const x = (i * 173 + 41) % W;
        const y = (i * 67 + 19) % 205;
        const alpha = 0.2 + 0.25 * Math.sin(game.elapsed * 1.5 + i);

        ctx.fillStyle = `rgba(207,232,245,${Math.max(0.08, alpha)})`;
        ctx.beginPath();
        ctx.arc(x, y, i % 4 === 0 ? 1.6 : 0.8, 0, Math.PI * 2);
        ctx.fill();
    }

    // Horizon
    ctx.fillStyle = "#102b3a";
    ctx.fillRect(0, 340, W, 280);

    const horizonGlow = ctx.createLinearGradient(0, 320, 0, 420);
    horizonGlow.addColorStop(0, "rgba(75,166,185,0.18)");
    horizonGlow.addColorStop(1, "rgba(75,166,185,0)");

    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, 320, W, 100);
}

function drawOcean() {
    const gradient = ctx.createLinearGradient(0, 365, 0, H);

    gradient.addColorStop(0, "#12384a");
    gradient.addColorStop(1, "#061725");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 365, W, H - 365);

    for (let i = 0; i < 26; i++) {
        const y = 375 + i * 10;
        const wave = Math.sin(game.elapsed * 1.1 + i * 0.8) * 12;

        ctx.strokeStyle = `rgba(100,190,207,${0.08 + i * 0.002})`;
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.quadraticCurveTo(250, y + wave, 500, y);
        ctx.quadraticCurveTo(750, y - wave, W, y + 2);
        ctx.stroke();
    }
}

function drawLighthouse() {
    // Island base
    ctx.fillStyle = "#102b35";
    ctx.beginPath();
    ctx.moveTo(0, 350);
    ctx.lineTo(65, 330);
    ctx.lineTo(140, 355);
    ctx.lineTo(205, 400);
    ctx.lineTo(0, 425);
    ctx.closePath();
    ctx.fill();

    // Tower body
    ctx.fillStyle = "#d2d5ca";
    ctx.beginPath();
    ctx.moveTo(55, 330);
    ctx.lineTo(70, 130);
    ctx.lineTo(122, 130);
    ctx.lineTo(140, 330);
    ctx.closePath();
    ctx.fill();

    // Tower shadow
    ctx.fillStyle = "#82949a";
    ctx.beginPath();
    ctx.moveTo(100, 130);
    ctx.lineTo(122, 130);
    ctx.lineTo(140, 330);
    ctx.lineTo(110, 330);
    ctx.closePath();
    ctx.fill();

    // Red stripes
    ctx.fillStyle = "#a84c43";
    ctx.fillRect(64, 190, 65, 19);
    ctx.fillRect(60, 270, 73, 19);

    // Lantern room
    ctx.fillStyle = "#203747";
    roundedRect(66, 94, 62, 38, 5);
    ctx.fill();

    ctx.strokeStyle = "#f5d78e";
    ctx.lineWidth = 3;
    ctx.strokeRect(69, 97, 56, 31);

    // Beacon
    ctx.fillStyle = "#ffe8a1";
    ctx.shadowColor = "#ffe4a0";
    ctx.shadowBlur = 25;

    ctx.beginPath();
    ctx.arc(97, 112, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;

    // Roof
    ctx.fillStyle = "#b7c2c2";
    ctx.beginPath();
    ctx.moveTo(58, 95);
    ctx.lineTo(97, 66);
    ctx.lineTo(136, 95);
    ctx.closePath();
    ctx.fill();

    // Small railing
    ctx.strokeStyle = "#91a8ad";
    ctx.lineWidth = 2;

    for (let i = 0; i < 6; i++) {
        const x = 68 + i * 11;

        ctx.beginPath();
        ctx.moveTo(x, 91);
        ctx.lineTo(x, 79);
        ctx.stroke();
    }
}

// ------------------------------------------------------------
// SPOTLIGHT
// ------------------------------------------------------------

function drawSpotlight() {
    if (game.level !== 2) return;

    const originX = 98;
    const originY = 112;

    const beamLength = 1050;
    const spread = 0.34;

    ctx.save();
    ctx.translate(originX, originY);
    ctx.rotate(game.spotlightAngle);

    const gradient = ctx.createLinearGradient(0, 0, beamLength, 0);
    gradient.addColorStop(0, "rgba(255,228,165,0.25)");
    gradient.addColorStop(1, "rgba(255,228,165,0.01)");

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(
        beamLength,
        -Math.tan(spread) * beamLength
    );
    ctx.lineTo(
        beamLength,
        Math.tan(spread) * beamLength
    );
    ctx.closePath();
    ctx.fill();

    ctx.restore();
}

// ------------------------------------------------------------
// FOG BANDS
// ------------------------------------------------------------

function drawFog() {
    if (game.level !== 2) return;

    for (let i = 0; i < 4; i++) {
        const x = ((game.fogOffset + i * 280) % 1100) - 120;

        const gradient = ctx.createLinearGradient(x, 0, x + 140, 0);

        gradient.addColorStop(0, "rgba(185,215,220,0)");
        gradient.addColorStop(0.5, "rgba(185,215,220,0.16)");
        gradient.addColorStop(1, "rgba(185,215,220,0)");

        ctx.fillStyle = gradient;
        ctx.fillRect(x, 140 + i * 35, 140, 310);
    }

    // Atmospheric haze
    const haze = ctx.createLinearGradient(0, 230, 0, 430);
    haze.addColorStop(0, "rgba(160,197,208,0)");
    haze.addColorStop(0.5, "rgba(160,197,208,0.09)");
    haze.addColorStop(1, "rgba(160,197,208,0)");

    ctx.fillStyle = haze;
    ctx.fillRect(0, 220, W, 220);
}

// ------------------------------------------------------------
// OPTICAL RAY DRAWING
// ------------------------------------------------------------

function drawRaySegment(x1, y1, x2, y2, width, alpha = 1) {
    const gradient = ctx.createLinearGradient(x1, y1, x2, y2);

    gradient.addColorStop(0, `rgba(255,218,133,${alpha * 0.75})`);
    gradient.addColorStop(0.5, `rgba(255,244,190,${alpha})`);
    gradient.addColorStop(1, `rgba(121,224,242,${alpha * 0.8})`);

    ctx.save();

    ctx.strokeStyle = gradient;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.shadowColor = "#ffd98a";
    ctx.shadowBlur = 15;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.restore();
}

function drawBeam() {
    if (!game.beamOn) return;

    const geometry = getBeamGeometry();
    const width = 2 + game.nodes[0].width * 3;

    const visibility = (
        game.level === 2 && !isTargetVisible()
    ) ? 0.42 : 1;

    // Source to first prism
    drawRaySegment(
        geometry.source.x,
        geometry.source.y,
        geometry.first.x,
        geometry.first.y,
        width,
        visibility
    );

    // First prism to second prism
    drawRaySegment(
        geometry.first.x,
        geometry.first.y,
        geometry.second.x,
        geometry.second.y,
        width,
        visibility
    );

    // Output beam to target
    drawRaySegment(
        geometry.second.x,
        geometry.second.y,
        geometry.target.x,
        geometry.output.y,
        width,
        visibility
    );

    // Parallel guide lines when alignment improves.
    if (game.alignment > 70) {
        ctx.save();

        ctx.setLineDash([7, 9]);
        ctx.strokeStyle = "rgba(151,235,235,0.3)";
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(geometry.second.x, geometry.second.y - 15);
        ctx.lineTo(geometry.target.x, geometry.output.y - 15);
        ctx.moveTo(geometry.second.x, geometry.second.y + 15);
        ctx.lineTo(geometry.target.x, geometry.output.y + 15);
        ctx.stroke();

        ctx.restore();
    }

    // Small moving light particles.
    for (let i = 0; i < 8; i++) {
        const progress = (game.elapsed * 0.25 + i / 8) % 1;

        const x = lerp(geometry.second.x, geometry.target.x, progress);
        const y = lerp(
            geometry.second.y,
            geometry.output.y,
            progress
        );

        ctx.fillStyle = "rgba(255,238,174,0.85)";
        ctx.shadowColor = "#ffdf9b";
        ctx.shadowBlur = 10;

        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.shadowBlur = 0;
}

// ------------------------------------------------------------
// TARGET APERTURE
// ------------------------------------------------------------

function drawTarget() {
    const target = LEVELS[game.level];

    const x = target.targetX;
    const y = target.targetY;

    const pulse = 1 + Math.sin(game.elapsed * 2.4) * 0.06;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);

    ctx.strokeStyle = game.alignment >= 94
        ? "#a8ffd9"
        : "#f3d18b";

    ctx.lineWidth = 5;

    ctx.shadowColor = game.alignment >= 94
        ? "#9affce"
        : "#f2c977";

    ctx.shadowBlur = 18;

    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 46, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 32, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(255,220,150,0.14)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 25, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;

    ctx.restore();

    ctx.fillStyle = "#c9dce1";
    ctx.font = "11px monospace";
    ctx.textAlign = "center";
    ctx.fillText("TARGET APERTURE", x, y + 65);

    ctx.textAlign = "left";
}

// ------------------------------------------------------------
// PRISM ASSEMBLIES
// ------------------------------------------------------------

function drawPrism(node) {
    const selected = game.selectedPrism === node.id;

    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.rotate(degreesToRadians(node.angle));

    // Selection ring
    if (selected) {
        ctx.strokeStyle = "rgba(255,220,146,0.55)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);

        ctx.beginPath();
        ctx.arc(0, 0, 39, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
    }

    // Optical crystal glow
    ctx.shadowColor = selected ? "#ffe2a0" : "#72d7e5";
    ctx.shadowBlur = selected ? 24 : 13;

    // Main prism
    const gradient = ctx.createLinearGradient(-25, -28, 25, 28);
    gradient.addColorStop(0, "#b7f3f2");
    gradient.addColorStop(0.45, "#5b9eae");
    gradient.addColorStop(1, "#203c55");

    ctx.fillStyle = gradient;
    ctx.strokeStyle = selected ? "#ffe1a0" : "#8dd8df";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(0, -31);
    ctx.lineTo(27, 0);
    ctx.lineTo(0, 31);
    ctx.lineTo(-27, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner refraction facets
    ctx.shadowBlur = 0;

    ctx.fillStyle = "rgba(229,255,245,0.35)";
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.lineTo(15, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(15,42,65,0.38)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(15, 0);
    ctx.lineTo(0, 23);
    ctx.closePath();
    ctx.fill();

    // Rotation indicator
    ctx.strokeStyle = "#ffe0a0";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(13, 0);
    ctx.stroke();

    ctx.restore();

    // Labels
    ctx.textAlign = "center";
    ctx.fillStyle = selected ? "#ffe4a8" : "#c5dce1";
    ctx.font = "bold 11px monospace";

    ctx.fillText(`PRISM ${node.id}`, node.x, node.y + 55);

    ctx.font = "10px monospace";
    ctx.fillStyle = "#a9c6cf";
    ctx.fillText(
        `${node.angle > 0 ? "+" : ""}${node.angle.toFixed(0)}°`,
        node.x,
        node.y + 69
    );

    ctx.textAlign = "left";
}

// ------------------------------------------------------------
// OPTICAL AXIS AND TECHNICAL GUIDES
// ------------------------------------------------------------

function drawGuides() {
    ctx.save();

    ctx.strokeStyle = "rgba(120,196,211,0.13)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 8]);

    // Main optical axis
    ctx.beginPath();
    ctx.moveTo(130, LEVELS[game.level].targetY);
    ctx.lineTo(950, LEVELS[game.level].targetY);
    ctx.stroke();

    // Vertical guide markers
    for (let x = 200; x < 950; x += 50) {
        ctx.beginPath();
        ctx.moveTo(x, 210);
        ctx.lineTo(x, 440);
        ctx.stroke();
    }

    ctx.restore();

    ctx.fillStyle = "rgba(185,218,226,0.55)";
    ctx.font = "10px monospace";
    ctx.fillText("OPTICAL REFERENCE AXIS", 145, 295);
}

// ------------------------------------------------------------
// ENVIRONMENT LABELS
// ------------------------------------------------------------

function drawEnvironmentLabels() {
    ctx.fillStyle = "rgba(210,232,235,0.7)";
    ctx.font = "10px monospace";

    ctx.fillText("BEACON SOURCE", 24, 465);
    ctx.fillText("COLLIMATOR ASSEMBLY", 365, 495);
    ctx.fillText("DISTANT RECEIVER", 815, 465);

    if (game.level === 2) {
        ctx.fillStyle = "rgba(255,218,160,0.8)";
        ctx.fillText("FOG FRONT ACTIVE", 770, 45);
        ctx.fillText("ROTATING SPOTLIGHT", 770, 62);
    } else {
        ctx.fillStyle = "rgba(155,225,212,0.8)";
        ctx.fillText("CLEAR ATMOSPHERE", 770, 45);
    }
}

// ------------------------------------------------------------
// COMPLETE CANVAS DRAW
// ------------------------------------------------------------

function drawScene() {
    ctx.clearRect(0, 0, W, H);

    drawSky();
    drawOcean();
    drawSpotlight();
    drawLighthouse();
    drawGuides();

    drawFog();
    drawBeam();
    drawTarget();

    game.nodes.forEach(drawPrism);

    drawEnvironmentLabels();

    // Canvas border lighting
    ctx.strokeStyle = "rgba(141,205,217,0.22)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
}

// ------------------------------------------------------------
// UI UPDATE
// ------------------------------------------------------------

function updateUI() {
    const settings = LEVELS[game.level];

    ui.hudLevel.textContent = `LEVEL 0${game.level}`;
    ui.timer.textContent = formatTime(game.timeLeft);
    ui.score.textContent = String(game.score).padStart(5, "0");

    ui.alignmentText.textContent = `${game.alignment}%`;
    ui.alignmentMeter.style.width = `${game.alignment}%`;

    ui.prismOneAngle.textContent =
        `${game.nodes[0]?.angle.toFixed(0) ?? 0}°`;

    ui.prismTwoAngle.textContent =
        `${game.nodes[1]?.angle.toFixed(0) ?? 0}°`;

    if (game.alignment >= 94) {
        ui.outputCondition.textContent = "COLLIMATED BEAM";
        ui.apertureResponse.textContent = "SIGNAL LOCKED";
        ui.targetStatus.textContent = "TARGET ALIGNED";
    } else if (game.alignment >= 70) {
        ui.outputCondition.textContent = "NEARLY PARALLEL";
        ui.apertureResponse.textContent = "SIGNAL DETECTED";
        ui.targetStatus.textContent = "ALIGNMENT IN PROGRESS";
    } else {
        ui.outputCondition.textContent = "SCATTERED RAYS";
        ui.apertureResponse.textContent = "WAITING";
        ui.targetStatus.textContent = "TARGET NOT ALIGNED";
    }

    if (game.level === 2) {
        ui.environmentReadout.textContent = isTargetVisible()
            ? "SPOTLIGHT VISIBILITY: CLEAR"
            : "SPOTLIGHT VISIBILITY: LOW";

        ui.environmentStatus.textContent = isTargetVisible()
            ? "FOG FRONT ACTIVE / VISIBILITY CLEAR"
            : "FOG FRONT ACTIVE / LOW VISIBILITY";
    } else {
        ui.environmentReadout.textContent = "ATMOSPHERE: CLEAR";
        ui.environmentStatus.textContent = "CLEAR ATMOSPHERE";
    }

    ui.missionStatus.textContent = {
        menu: "AWAITING MISSION",
        playing: "MISSION ACTIVE",
        paused: "MISSION PAUSED",
        failed: "MISSION FAILED",
        complete: "MISSION COMPLETE"
    }[game.state];

    ui.levelChallenge.textContent = settings.challenge;
    ui.levelDescription.textContent = settings.description;

    ui.beamToggleBtn.textContent = game.beamOn
        ? "BEAM ON"
        : "BEAM OFF";

    ui.beamToggleBtn.classList.toggle("off", !game.beamOn);
    ui.beamToggleBtn.setAttribute("aria-pressed", String(game.beamOn));

    ui.soundBtn.textContent = game.soundOn
        ? "SOUND ON"
        : "SOUND OFF";

    ui.soundBtn.setAttribute("aria-pressed", String(game.soundOn));

    ui.pauseBtn.textContent = game.state === "paused"
        ? "RESUME"
        : "PAUSE";

    ui.selectPrismOne.classList.toggle(
        "selected",
        game.selectedPrism === 1
    );

    ui.selectPrismTwo.classList.toggle(
        "selected",
        game.selectedPrism === 2
    );

    if (game.timeLeft <= 20) {
        ui.timer.classList.add("warning");
    } else {
        ui.timer.classList.remove("warning");
    }
}

// ------------------------------------------------------------
// GAME LOGIC UPDATE
// ------------------------------------------------------------

function updateGame(deltaTime) {
    if (game.state !== "playing") return;

    game.elapsed += deltaTime;

    game.timeLeft -= deltaTime;

    if (game.timeLeft <= 0) {
        game.timeLeft = 0;
        updateUI();

        showFailureScreen(
            "The calibration window has expired. The beacon could not establish a stable optical path before the mission deadline."
        );

        return;
    }

    // Environmental motion
    if (game.level === 2) {
        game.fogOffset += deltaTime * 65;
        game.spotlightAngle =
            -0.65 + Math.sin(game.elapsed * 0.45) * 0.72;
    }

    // Calculate current optical quality.
    game.alignment = getOpticalQuality();

    if (game.beamOn && game.alignment >= 94) {
        game.stableTime += deltaTime;
    } else {
        game.stableTime = Math.max(0, game.stableTime - deltaTime * 1.8);
    }

    // Require a stable lock, not a momentary alignment.
    if (game.stableTime >= 1.5) {
        showCompletionScreen();
    }

    updateUI();
}

// ------------------------------------------------------------
// MAIN ANIMATION LOOP
// ------------------------------------------------------------

function animationLoop(timestamp) {
    const deltaTime = game.lastTime
        ? Math.min((timestamp - game.lastTime) / 1000, 0.05)
        : 0;

    game.lastTime = timestamp;

    updateGame(deltaTime);
    drawScene();

    game.animationId = requestAnimationFrame(animationLoop);
}

// ------------------------------------------------------------
// BUTTON EVENTS
// ------------------------------------------------------------

ui.soundBtn.addEventListener("click", () => {
    game.soundOn = !game.soundOn;
    updateUI();

    if (game.soundOn) {
        playTone(500, 0.12);
    }
});

ui.levelOneBtn.addEventListener("click", () => {
    startLevel(1);
});

ui.levelTwoBtn.addEventListener("click", () => {
    startLevel(2);
});

ui.selectPrismOne.addEventListener("click", () => {
    selectPrism(1);
});

ui.selectPrismTwo.addEventListener("click", () => {
    selectPrism(2);
});

ui.beamToggleBtn.addEventListener("click", toggleBeam);

ui.pauseBtn.addEventListener("click", () => {
    if (game.state === "paused") {
        resumeGame();
    } else {
        pauseGame();
    }
});

ui.restartBtn.addEventListener("click", restartLevel);

ui.primaryBtn.addEventListener("click", () => {
    if (typeof game.overlayPrimaryAction === "function") {
        game.overlayPrimaryAction();
    }
});

ui.secondaryBtn.addEventListener("click", () => {
    if (typeof game.overlaySecondaryAction === "function") {
        game.overlaySecondaryAction();
    }
});

// ------------------------------------------------------------
// INITIALIZATION
// ------------------------------------------------------------

function initializeGame() {
    createNodes(1);

    game.state = "menu";
    game.level = 1;
    game.timeLeft = LEVELS[1].duration;

    updateLevelButtons();
    updateUI();

    showMainMenu();

    game.lastTime = 0;
    game.animationId = requestAnimationFrame(animationLoop);
}

initializeGame();

// ============================================================
// END OF G1027 - FRESNEL COLLIMATOR
// ============================================================
