(() => {
  const canvas = document.getElementById("airportCanvas");
  const ctx = canvas.getContext("2d");

  const statLevel = document.getElementById("stat-level");
  const statTimer = document.getElementById("stat-timer");
  const statObjectives = document.getElementById("stat-objectives");
  const statScore = document.getElementById("stat-score");
  const step1El = document.getElementById("step-1");
  const step2El = document.getElementById("step-2");
  const endOverlay = document.getElementById("end-overlay");
  const endCard = document.getElementById("end-card");
  const endTitle = document.getElementById("end-title");
  const endSubtitle = document.getElementById("end-subtitle");
  const endScore = document.getElementById("end-score");
  const endTime = document.getElementById("end-time");
  const endObj = document.getElementById("end-obj");
  const btnEndAction = document.getElementById("btn-end-action");
  const startOverlay = document.getElementById("start-overlay");
  const btnStartGame = document.getElementById("btn-start-game");
  const btnPlay = document.getElementById("btn-play");
  const btnSpeed = document.getElementById("btn-speed");
  const btnSpawn = document.getElementById("btn-spawn");
  const btnReset = document.getElementById("btn-reset");
  const statusToast = document.getElementById("status-toast");

  const W = canvas.width;  // 1280
  const H = canvas.height; // 720

  // Airport geometry (logical 1280x720 coordinate space)
  const RUNWAY = { x: 80, y: 120, w: 1120, h: 96, cy: 168 };
  const PARALLEL_TW = { x: 180, y: 295, w: 920, h: 48, cy: 319 };
  const CONNECTORS = [
    { name: "A", x: 180, y: 216, w: 48, h: 79, cx: 204 },
    { name: "B", x: 616, y: 216, w: 48, h: 79, cx: 640 },
    { name: "C", x: 1052, y: 216, w: 48, h: 79, cx: 1076 },
  ];
  const APRON = { x: 200, y: 343, w: 880, h: 200 };
  const TERMINAL = { x: 280, y: 550, w: 720, h: 120 };
  const TOWER = { x: 1105, y: 560, r: 34 };

  const GATES = [
    { id: "G1", x: 340, y: 472, occupiedBy: null },
    { id: "G2", x: 540, y: 472, occupiedBy: null },
    { id: "G3", x: 740, y: 472, occupiedBy: null },
    { id: "G4", x: 940, y: 472, occupiedBy: null },
  ];

  const AIRLINES = [
    { code: "SK", color: "#0ea5e9", accent: "#e0f2fe" },
    { code: "AF", color: "#ef4444", accent: "#fee2e2" },
    { code: "BA", color: "#1d4ed8", accent: "#dbeafe" },
    { code: "LH", color: "#f59e0b", accent: "#fef3c7" },
    { code: "SQ", color: "#10b981", accent: "#d1fae5" },
  ];

  let paused = false;
  let speedMult = 1;
  let simTime = 0;
  let lastFrame = performance.now();
  let spawnTimer = 2;
  let nextFlightNum = 104;
  let servedCount = 0;
  let score = 0;
  let planes = [];
  let selectedPlaneId = null;

  // Controllable player aircraft starting on Taxiway T
  const PLAYER_START = { x: 260, y: PARALLEL_TW.cy, angle: 0 };
  const playerAircraft = {
    id: "YOU-01",
    color: "#38bdf8",
    x: PLAYER_START.x,
    y: PLAYER_START.y,
    angle: PLAYER_START.angle,
    speed: 0,
    maxSpeed: 130,
    reverseSpeed: -55,
    turnRate: 2.3, // radians/sec
    scale: 1,
    target: null,
    setPosition(x, y, angle = this.angle) {
      this.x = Math.max(40, Math.min(W - 40, x));
      this.y = Math.max(40, Math.min(H - 40, y));
      this.angle = angle;
      this.target = null;
      this.speed = 0;
    },
    moveTo(x, y) {
      this.target = { x, y };
    },
    reset() {
      this.setPosition(PLAYER_START.x, PLAYER_START.y, PLAYER_START.angle);
    },
  };
  window.playerAircraft = playerAircraft;

  // Separate controllable ground service vehicles
  const VEHICLE_STARTS = {
    "FUEL-1": { x: 260, y: APRON.y + APRON.h - 14, angle: 0 },
    "BAG-1": { x: 360, y: APRON.y + APRON.h - 14, angle: 0 },
  };
  const serviceVehicles = [
    {
      id: "FUEL-1",
      type: "fuel",
      color: "#f59e0b",
      x: VEHICLE_STARTS["FUEL-1"].x,
      y: VEHICLE_STARTS["FUEL-1"].y,
      angle: VEHICLE_STARTS["FUEL-1"].angle,
      speed: 0,
      maxSpeed: 105,
      reverseSpeed: -48,
      turnRate: 2.9,
      target: null,
      moveTo(x, y) {
        this.target = { x, y };
      },
      reset() {
        const s = VEHICLE_STARTS[this.id];
        this.x = s.x;
        this.y = s.y;
        this.angle = s.angle;
        this.speed = 0;
        this.target = null;
      },
    },
    {
      id: "BAG-1",
      type: "baggage",
      color: "#facc15",
      x: VEHICLE_STARTS["BAG-1"].x,
      y: VEHICLE_STARTS["BAG-1"].y,
      angle: VEHICLE_STARTS["BAG-1"].angle,
      speed: 0,
      maxSpeed: 115,
      reverseSpeed: -52,
      turnRate: 3.1,
      target: null,
      moveTo(x, y) {
        this.target = { x, y };
      },
      reset() {
        const s = VEHICLE_STARTS[this.id];
        this.x = s.x;
        this.y = s.y;
        this.angle = s.angle;
        this.speed = 0;
        this.target = null;
      },
    },
  ];
  window.serviceVehicles = serviceVehicles;

  // Highlighted destinations (updated per level)
  const AIRCRAFT_DEST = { id: "G2", x: GATES[1].x, y: GATES[1].y, r: 42 };
  const SERVICE_DEST = { x: 1004, y: 494, w: 124, h: 46, cx: 1066, cy: 517 };

  const LEVEL_CONFIGS = {
    1: {
      title: "LEVEL 1 — GROUND OPS",
      timeLimit: 90,
      gateIndex: 1, // G2
      requireBothVehicles: false,
      step1: "Park <strong>YOU-01</strong> at Gate <strong>G2</strong>",
      step2: "Guide <strong>FUEL-1</strong> (or <strong>BAG-1</strong>) to <strong>Service Area</strong>",
      extraBarriers: [],
    },
    2: {
      title: "LEVEL 2 — RUSH HOUR",
      timeLimit: 60,
      gateIndex: 3, // G4
      requireBothVehicles: true,
      step1: "Park <strong>YOU-01</strong> at Gate <strong>G4</strong>",
      step2: "Guide <strong>BOTH FUEL-1 &amp; BAG-1</strong> to <strong>Service Area</strong>",
      extraBarriers: [
        { kind: "barrier", x: 460, y: 348, w: 58, h: 12 },
        { kind: "barrier", x: 640, y: 382, w: 16, h: 52 },
        { kind: "barrier", x: 820, y: 492, w: 48, h: 12 },
      ],
    },
  };

  // Tracks which player-controllable unit receives keyboard input
  let activeUnitId = playerAircraft.id; // "YOU-01" | "FUEL-1" | "BAG-1"

  const keys = Object.create(null);
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
    }
    keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  function setToast(msg) {
    statusToast.textContent = msg;
  }

  const LEVEL_TIME_LIMIT = 90; // seconds for Level 1 countdown
  let currentLevel = 1;
  let timeLeft = LEVEL_TIME_LIMIT;
  let gameState = "playing"; // "playing" | "win" | "lose"
  let objAircraftDone = false;
  let objFuelDone = false;
  let objBagDone = false;
  let objServiceDone = false;
  let collisionsCount = 0;
  let routeViolationsCount = 0;
  let lastTimerSec = -1;

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  // Lightweight Web Audio API sound effects (no external files)
  let audioCtx = null;
  function playSound(kind) {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      const now = audioCtx.currentTime;
      if (kind === "select") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.08);
      } else if (kind === "collision") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.16);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.18);
      } else if (kind === "task") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880, now + 0.09);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (kind === "win") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.1);
        osc.frequency.setValueAtTime(783.99, now + 0.2);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.45);
      } else if (kind === "lose") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.35);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.start(now);
        osc.stop(now + 0.38);
      }
    } catch (_) {
      // Ignore audio errors if blocked by browser autoplay policy
    }
  }

  function showEndScreen(state) {
    gameState = state;
    paused = true;
    playSound(state === "win" ? "win" : "lose");
    if (state === "win") {
      const timeBonus = Math.floor(timeLeft) * 2;
      const safeBonus = collisionsCount === 0 && routeViolationsCount === 0 ? 50 : 0;
      score += timeBonus + safeBonus;
    }
    const doneCount = (objAircraftDone ? 1 : 0) + (objServiceDone ? 1 : 0);
    endOverlay.classList.remove("hidden");
    endCard.classList.toggle("lose", state === "lose");
    endTitle.textContent = state === "win" ? `LEVEL ${currentLevel} COMPLETE!` : "TIME'S UP — TRY AGAIN";
    endSubtitle.textContent =
      `Collisions: ${collisionsCount}  •  Route violations: ${routeViolationsCount}  •  ` +
      (state === "win"
        ? `Time bonus: +${Math.floor(timeLeft) * 2}`
        : "Complete all objectives before 00:00.");
    endScore.textContent = String(score);
    endTime.textContent = formatTime(timeLeft);
    endObj.textContent = `${doneCount}/2`;
    btnEndAction.textContent = state === "win" && currentLevel === 1 ? "Next Level" : "Restart";
    updateHUD();
  }

  function updateHUD() {
    const doneCount = (objAircraftDone ? 1 : 0) + (objServiceDone ? 1 : 0);
    if (statLevel) statLevel.textContent = String(currentLevel);
    if (statTimer) statTimer.textContent = formatTime(timeLeft);
    if (statObjectives) statObjectives.textContent = `${doneCount}/2`;
    if (statScore) statScore.textContent = String(score);
    if (step1El) step1El.classList.toggle("done", objAircraftDone);
    if (step2El) step2El.classList.toggle("done", objServiceDone);
  }

  function checkObjectives() {
    const acIn = Math.hypot(playerAircraft.x - AIRCRAFT_DEST.x, playerAircraft.y - AIRCRAFT_DEST.y) < 34;
    if (acIn && !objAircraftDone) {
      objAircraftDone = true;
      score += 100;
      playSound("task");
      setToast("Objective complete! YOU-01 parked at Gate G2 (+100 score).");
      updateHUD();
    }

    const fuelIn =
      serviceVehicles[0].x >= SERVICE_DEST.x &&
      serviceVehicles[0].x <= SERVICE_DEST.x + SERVICE_DEST.w &&
      serviceVehicles[0].y >= SERVICE_DEST.y &&
      serviceVehicles[0].y <= SERVICE_DEST.y + SERVICE_DEST.h;
    const bagIn =
      serviceVehicles[1].x >= SERVICE_DEST.x &&
      serviceVehicles[1].x <= SERVICE_DEST.x + SERVICE_DEST.w &&
      serviceVehicles[1].y >= SERVICE_DEST.y &&
      serviceVehicles[1].y <= SERVICE_DEST.y + SERVICE_DEST.h;

    if (fuelIn && !objFuelDone) {
      objFuelDone = true;
      score += 50;
      setToast("FUEL-1 reached the Service Area! (+50 score)");
      updateHUD();
    }
    if (bagIn && !objBagDone) {
      objBagDone = true;
      score += 50;
      setToast("BAG-1 reached the Service Area! (+50 score)");
      updateHUD();
    }

    const cfg = LEVEL_CONFIGS[currentLevel] || LEVEL_CONFIGS[1];
    const bothDone = cfg.requireBothVehicles ? objFuelDone && objBagDone : objFuelDone || objBagDone;
    if (bothDone && !objServiceDone) {
      objServiceDone = true;
      score += 100;
      setToast(
        cfg.requireBothVehicles
          ? "Objective 2 complete! Both service vehicles reached the Service Area (+100 bonus)."
          : "Objective 2 complete! Service vehicle reached the Service Area (+100 bonus)."
      );
      updateHUD();
    }

    if (objAircraftDone && objServiceDone && gameState === "playing") {
      updateHUD();
      showEndScreen("win");
    }
  }

  function makePlane() {
    const airline = AIRLINES[Math.floor(Math.random() * AIRLINES.length)];
    const id = `${airline.code}${nextFlightNum++}`;
    return {
      id,
      color: airline.color,
      accent: airline.accent,
      x: W + 90,
      y: RUNWAY.cy,
      angle: Math.PI, // heading west (landing 27)
      speed: 220,
      state: "landing", // landing | waiting_gate | taxi_to_gate | servicing | ready_depart | taxi_to_runway | takeoff
      targetGate: null,
      waypoints: [],
      serviceProgress: 0,
      scale: 1.08,
    };
  }

  function spawnArrival() {
    if (planes.length >= 6) {
      setToast("Airspace busy — clear parked flights first.");
      return;
    }
    const someoneOnRunway = planes.some(
      (p) =>
        (p.state === "landing" || p.state === "takeoff") &&
        p.x > RUNWAY.x - 40 &&
        p.x < RUNWAY.x + RUNWAY.w + 100
    );
    if (someoneOnRunway) {
      setToast("Runway occupied — hold arrival.");
      return;
    }
    const p = makePlane();
    planes.push(p);
    setToast(`${p.id} on final approach for Runway 27.`);
    updateHUD();
  }

  function assignGate(plane, gate) {
    if (gate.occupiedBy && gate.occupiedBy !== plane.id) {
      setToast(`${gate.id} is already occupied.`);
      return;
    }
    gate.occupiedBy = plane.id;
    plane.targetGate = gate;
    plane.state = "taxi_to_gate";
    plane.waypoints = [
      { x: gate.x, y: PARALLEL_TW.cy },
      { x: gate.x, y: gate.y },
    ];
    selectedPlaneId = null;
    setToast(`${plane.id} cleared to taxi to ${gate.id}.`);
  }

  function clearForDeparture(plane) {
    if (plane.targetGate) {
      plane.targetGate.occupiedBy = null;
      plane.targetGate = null;
    }
    plane.state = "taxi_to_runway";
    plane.waypoints = [
      { x: plane.x, y: PARALLEL_TW.cy },
      { x: CONNECTORS[2].cx, y: PARALLEL_TW.cy },
      { x: CONNECTORS[2].cx, y: RUNWAY.cy },
    ];
    selectedPlaneId = null;
    setToast(`${plane.id} taxiing via Taxiway C to Runway 27.`);
  }

  function getSelectedPlane() {
    return planes.find((p) => p.id === selectedPlaneId) || null;
  }

  function resetSim(level = currentLevel) {
    planes = [];
    selectedPlaneId = null;
    servedCount = 0;
    score = 0;
    applyLevelConfig(level);
    gameState = "playing";
    paused = false;
    btnPlay.textContent = "Pause";
    if (endOverlay) endOverlay.classList.add("hidden");
    simTime = 0;
    lastTimerSec = -1;
    objAircraftDone = false;
    objFuelDone = false;
    objBagDone = false;
    objServiceDone = false;
    collisionsCount = 0;
    routeViolationsCount = 0;
    nextFlightNum = 104;
    spawnTimer = 1.2;
    GATES.forEach((g) => (g.occupiedBy = null));
    playerAircraft.reset();
    serviceVehicles.forEach((v) => v.reset());
    activeUnitId = playerAircraft.id;
    setToast("Click YOU-01, FUEL-1, or BAG-1 to select & drive with Arrow keys / WASD.");
    updateHUD();
    spawnArrival();
  }

  function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // Static airport obstacles (terminal, tower, barriers, parked staging vehicles)
  const BASE_OBSTACLES = [
    { kind: "terminal", x: TERMINAL.x, y: TERMINAL.y, w: TERMINAL.w, h: TERMINAL.h },
    { kind: "tower", x: TOWER.x - TOWER.r, y: TOWER.y - TOWER.r, w: TOWER.r * 2, h: TOWER.r * 2 },
    // Orange/white safety barriers on apron corners
    { kind: "barrier", x: 210, y: 348, w: 66, h: 12 },
    { kind: "barrier", x: 1004, y: 348, w: 66, h: 12 },
    { kind: "barrier", x: 210, y: 506, w: 40, h: 10 },
    // Parked staging pad vehicles (bottom-left)
    { kind: "parked", x: 152, y: 570, w: 24, h: 12 },
    { kind: "parked", x: 152, y: 594, w: 24, h: 12 },
    { kind: "parked", x: 198, y: 570, w: 24, h: 12 },
  ];
  let OBSTACLES = [...BASE_OBSTACLES];

  function applyLevelConfig(level) {
    currentLevel = LEVEL_CONFIGS[level] ? level : 1;
    const cfg = LEVEL_CONFIGS[currentLevel];
    const targetGate = GATES[cfg.gateIndex];
    AIRCRAFT_DEST.id = targetGate.id;
    AIRCRAFT_DEST.x = targetGate.x;
    AIRCRAFT_DEST.y = targetGate.y;
    OBSTACLES = [...BASE_OBSTACLES, ...cfg.extraBarriers];
    timeLeft = cfg.timeLimit;
    const titleEl = document.querySelector(".briefing-title");
    if (titleEl) titleEl.textContent = cfg.title;
    if (step1El) step1El.innerHTML = cfg.step1;
    if (step2El) step2El.innerHTML = cfg.step2;
  }

  // Predictable moving ground vehicles acting as dynamic obstacles
  const dynamicObstacles = [
    {
      id: "PATROL-1",
      color: "#ef4444",
      x: 340,
      y: 368,
      minX: 290,
      maxX: 990,
      vx: 72,
      angle: 0,
      warn: false,
    },
    {
      id: "PATROL-2",
      color: "#a855f7",
      x: 920,
      y: 526,
      minX: 250,
      maxX: 960,
      vx: -62,
      angle: Math.PI,
      warn: false,
    },
    {
      id: "PATROL-3",
      color: "#f97316",
      axis: "y",
      x: 780,
      y: 380,
      minY: 358,
      maxY: 516,
      vy: 66,
      angle: Math.PI / 2,
      warn: false,
    },
  ];

  function updateDynamicObstacles(dt) {
    const activeUnit =
      activeUnitId === playerAircraft.id
        ? playerAircraft
        : serviceVehicles.find((v) => v.id === activeUnitId) || playerAircraft;

    const activePatrols = currentLevel === 2 ? dynamicObstacles : dynamicObstacles.slice(0, 2);
    activePatrols.forEach((d) => {
      if (d.axis === "y") {
        d.y += d.vy * dt;
        if (d.y <= d.minY) {
          d.y = d.minY;
          d.vy = Math.abs(d.vy);
        } else if (d.y >= d.maxY) {
          d.y = d.maxY;
          d.vy = -Math.abs(d.vy);
        }
        d.angle = d.vy >= 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        d.x += d.vx * dt;
        if (d.x <= d.minX) {
          d.x = d.minX;
          d.vx = Math.abs(d.vx);
        } else if (d.x >= d.maxX) {
          d.x = d.maxX;
          d.vx = -Math.abs(d.vx);
        }
        d.angle = d.vx >= 0 ? 0 : Math.PI;
      }
      d.warn = Math.hypot(activeUnit.x - d.x, activeUnit.y - d.y) < 95;
    });
  }

  let collisionFlash = 0; // seconds remaining for red warning tint
  let collisionCooldown = 0; // prevents spamming score penalty every frame

  function circleHitsRect(cx, cy, r, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  }

  function applyCollisionPenalty(unitId, reason) {
    if (collisionCooldown > 0) return;
    collisionCooldown = 0.8;
    collisionFlash = 0.35;
    collisionsCount += 1;
    score = Math.max(0, score - 10);
    playSound("collision");
    setToast(`⚠ Collision! ${unitId} hit ${reason} (-10 score).`);
    updateHUD();
  }

  function hitsAnyObstacle(x, y, radius) {
    for (const o of OBSTACLES) {
      if (circleHitsRect(x, y, radius, o)) return o.kind;
    }
    return null;
  }

  function updatePlayerAircraft(dt) {
    const prevX = playerAircraft.x;
    const prevY = playerAircraft.y;
    const controlled = activeUnitId === playerAircraft.id;
    const forward = controlled && (keys["arrowup"] || keys["w"]);
    const backward = controlled && (keys["arrowdown"] || keys["s"]);
    const left = controlled && (keys["arrowleft"] || keys["a"]);
    const right = controlled && (keys["arrowright"] || keys["d"]);

    if (forward || backward || left || right) {
      playerAircraft.target = null;
      if (forward) {
        playerAircraft.speed = Math.min(playerAircraft.maxSpeed, playerAircraft.speed + 165 * dt);
      } else if (backward) {
        playerAircraft.speed = Math.max(playerAircraft.reverseSpeed, playerAircraft.speed - 140 * dt);
      } else {
        // Gentle rolling friction when coasting
        playerAircraft.speed *= Math.max(0, 1 - 3.8 * dt);
        if (Math.abs(playerAircraft.speed) < 2) playerAircraft.speed = 0;
      }

      // Realistic nose-wheel steering: turn only while moving, scaled by speed
      const speedFactor = Math.min(1, Math.abs(playerAircraft.speed) / 45);
      const steerDir = playerAircraft.speed >= 0 ? 1 : -1;
      if (left) playerAircraft.angle -= playerAircraft.turnRate * speedFactor * steerDir * dt;
      if (right) playerAircraft.angle += playerAircraft.turnRate * speedFactor * steerDir * dt;

      playerAircraft.x += Math.cos(playerAircraft.angle) * playerAircraft.speed * dt;
      playerAircraft.y += Math.sin(playerAircraft.angle) * playerAircraft.speed * dt;
    } else if (playerAircraft.target) {
      const dx = playerAircraft.target.x - playerAircraft.x;
      const dy = playerAircraft.target.y - playerAircraft.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) {
        playerAircraft.x = playerAircraft.target.x;
        playerAircraft.y = playerAircraft.target.y;
        playerAircraft.target = null;
        playerAircraft.speed = 0;
      } else {
        const targetAngle = Math.atan2(dy, dx);
        playerAircraft.angle += angleDiff(playerAircraft.angle, targetAngle) * Math.min(1, dt * 6);
        playerAircraft.speed = Math.min(playerAircraft.maxSpeed, dist * 1.4 + 25);
        playerAircraft.x += (dx / dist) * playerAircraft.speed * dt;
        playerAircraft.y += (dy / dist) * playerAircraft.speed * dt;
      }
    } else {
      playerAircraft.speed *= Math.max(0, 1 - 3.8 * dt);
      if (Math.abs(playerAircraft.speed) < 2) playerAircraft.speed = 0;
      playerAircraft.x += Math.cos(playerAircraft.angle) * playerAircraft.speed * dt;
      playerAircraft.y += Math.sin(playerAircraft.angle) * playerAircraft.speed * dt;
    }

    // Prevent leaving the playable airfield area (inside the perimeter fence)
    const minX = 52;
    const maxX = W - 52;
    const minY = 52;
    const maxY = H - 52;
    if (playerAircraft.x < minX) {
      playerAircraft.x = minX;
      playerAircraft.speed = 0;
    } else if (playerAircraft.x > maxX) {
      playerAircraft.x = maxX;
      playerAircraft.speed = 0;
    }
    if (playerAircraft.y < minY) {
      playerAircraft.y = minY;
      playerAircraft.speed = 0;
    } else if (playerAircraft.y > maxY) {
      playerAircraft.y = maxY;
      playerAircraft.speed = 0;
    }
    // Check collisions with static airport obstacles, service vehicles & dynamic patrol vehicles
    const obsHit = hitsAnyObstacle(playerAircraft.x, playerAircraft.y, 18);
    const vehHit = serviceVehicles.find(
      (v) => Math.hypot(playerAircraft.x - v.x, playerAircraft.y - v.y) < 30
    );
    const dynHit = dynamicObstacles.find(
      (d) => Math.hypot(playerAircraft.x - d.x, playerAircraft.y - d.y) < 30
    );
    if (obsHit || vehHit || dynHit) {
      playerAircraft.x = prevX;
      playerAircraft.y = prevY;
      playerAircraft.speed = 0;
      playerAircraft.target = null;
      applyCollisionPenalty(
        playerAircraft.id,
        obsHit ? `the ${obsHit}` : vehHit ? vehHit.id : dynHit.id
      );
    }
  }

  function updateServiceVehicles(dt) {
    serviceVehicles.forEach((v) => {
      const prevX = v.x;
      const prevY = v.y;
      const controlled = activeUnitId === v.id;
      const forward = controlled && (keys["arrowup"] || keys["w"]);
      const backward = controlled && (keys["arrowdown"] || keys["s"]);
      const left = controlled && (keys["arrowleft"] || keys["a"]);
      const right = controlled && (keys["arrowright"] || keys["d"]);

      if (forward) {
        v.speed = Math.min(v.maxSpeed, v.speed + 190 * dt);
      } else if (backward) {
        v.speed = Math.max(v.reverseSpeed, v.speed - 160 * dt);
      } else {
        v.speed *= Math.max(0, 1 - 5.2 * dt);
        if (Math.abs(v.speed) < 2) v.speed = 0;
      }

      const speedFactor = Math.min(1, Math.abs(v.speed) / 35);
      const steerDir = v.speed >= 0 ? 1 : -1;
      if (left) v.angle -= v.turnRate * speedFactor * steerDir * dt;
      if (right) v.angle += v.turnRate * speedFactor * steerDir * dt;

      v.x += Math.cos(v.angle) * v.speed * dt;
      v.y += Math.sin(v.angle) * v.speed * dt;

  // Valid paved route rectangles for service vehicles (prevents leaving valid routes)
  const VEHICLE_ROUTES = [
    { x: APRON.x, y: APRON.y, w: APRON.w, h: APRON.h }, // apron & apron service lane
    { x: 108, y: 343, w: 28, h: 315 }, // west perimeter service road
    { x: 1144, y: 343, w: 28, h: 315 }, // east perimeter service road
    { x: 108, y: 636, w: 1064, h: 28 }, // south perimeter service road
    { x: 136, y: 517, w: 64, h: 24 }, // west connector
    { x: 1080, y: 517, w: 64, h: 24 }, // east connector
    { x: 148, y: 560, w: 108, h: 64 }, // staging pad
  ];

  function isOnValidVehicleRoute(x, y) {
    return VEHICLE_ROUTES.some(
      (r) => x >= r.x + 6 && x <= r.x + r.w - 6 && y >= r.y + 6 && y <= r.y + r.h - 6
    );
  }

  // Clamp to playable airfield area
      v.x = Math.max(40, Math.min(W - 40, v.x));
      v.y = Math.max(40, Math.min(H - 40, v.y));

      // Prevent service vehicles from moving outside valid paved routes
      if (!isOnValidVehicleRoute(v.x, v.y)) {
        v.x = prevX;
        v.y = prevY;
        v.speed = 0;
        if (collisionCooldown <= 0) {
          collisionCooldown = 0.7;
          routeViolationsCount += 1;
          score = Math.max(0, score - 5);
          setToast(`${v.id}: Route violation! Stay on designated routes (-5 score).`);
          updateHUD();
        }
      }

      // Check collisions with obstacles, other vehicle, player aircraft & dynamic patrol vehicles
      const obsHit = hitsAnyObstacle(v.x, v.y, 14);
      const otherVeh = serviceVehicles.find(
        (o) => o.id !== v.id && Math.hypot(v.x - o.x, v.y - o.y) < 26
      );
      const hitPlane = Math.hypot(v.x - playerAircraft.x, v.y - playerAircraft.y) < 30;
      const dynHit = dynamicObstacles.find(
        (d) => Math.hypot(v.x - d.x, v.y - d.y) < 26
      );
      if (obsHit || otherVeh || hitPlane || dynHit) {
        v.x = prevX;
        v.y = prevY;
        v.speed = 0;
        applyCollisionPenalty(
          v.id,
          obsHit ? `the ${obsHit}` : otherVeh ? otherVeh.id : dynHit ? dynHit.id : playerAircraft.id
        );
      }
    });
  }

  function update(dt) {
    if (paused || gameState !== "playing") return;
    simTime += dt;
    timeLeft = Math.max(0, timeLeft - dt);
    if (collisionFlash > 0) collisionFlash = Math.max(0, collisionFlash - dt);
    if (collisionCooldown > 0) collisionCooldown = Math.max(0, collisionCooldown - dt);
    updateDynamicObstacles(dt);
    updatePlayerAircraft(dt);
    updateServiceVehicles(dt);
    checkObjectives();

    if (timeLeft <= 0 && gameState === "playing") {
      updateHUD();
      showEndScreen("lose");
      return;
    }

    const sec = Math.ceil(timeLeft);
    if (sec !== lastTimerSec) {
      lastTimerSec = sec;
      updateHUD();
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      if (planes.length < 4) spawnArrival();
      spawnTimer = 9 + Math.random() * 5;
    }

    for (let i = planes.length - 1; i >= 0; i--) {
      const p = planes[i];

      if (p.state === "landing") {
        // Decelerate along runway 27, exit onto Taxiway B
        const targetX = CONNECTORS[1].cx;
        const dist = p.x - targetX;
        p.speed = Math.max(70, Math.min(240, dist * 0.55 + 45));
        p.x -= p.speed * dt;
        p.scale = Math.max(1, 1 + Math.max(0, (p.x - RUNWAY.x - RUNWAY.w + 180) / 800));
        if (p.x <= targetX) {
          p.x = targetX;
          p.state = "taxi_exit";
          p.waypoints = [{ x: CONNECTORS[1].cx, y: PARALLEL_TW.cy }];
        }
      } else if (p.state === "taxi_exit") {
        moveAlongWaypoints(p, dt, 65, () => {
          p.state = "waiting_gate";
          setToast(`${p.id} holding on Taxiway T. Select it and click a Gate (G1–G4).`);
        });
      } else if (p.state === "taxi_to_gate") {
        moveAlongWaypoints(p, dt, 68, () => {
          p.state = "servicing";
          p.serviceProgress = 0;
          p.angle = Math.PI / 2; // nose toward terminal
          setToast(`${p.id} arrived at ${p.targetGate.id}. Servicing...`);
        });
      } else if (p.state === "servicing") {
        p.serviceProgress += dt / 5.5;
        if (p.serviceProgress >= 1) {
          p.serviceProgress = 1;
          p.state = "ready_depart";
          score += 50;
          setToast(`${p.id} ready for departure! Select it and click the Runway.`);
          updateHUD();
        }
      } else if (p.state === "taxi_to_runway") {
        moveAlongWaypoints(p, dt, 72, () => {
          p.state = "takeoff";
          p.angle = Math.PI;
          p.speed = 60;
          setToast(`${p.id} rolling for takeoff on Runway 27!`);
        });
      } else if (p.state === "takeoff") {
        p.speed = Math.min(340, p.speed + 120 * dt);
        p.x -= p.speed * dt;
        if (p.x < RUNWAY.x + 280) {
          p.scale = Math.min(1.25, 1 + (RUNWAY.x + 280 - p.x) / 900);
        }
        if (p.x < -120) {
          planes.splice(i, 1);
          servedCount += 1;
          score += 100;
          if (selectedPlaneId === p.id) selectedPlaneId = null;
          updateHUD();
        }
      }
    }
  }

  function moveAlongWaypoints(p, dt, speed, onDone) {
    if (!p.waypoints.length) {
      onDone();
      return;
    }
    const wp = p.waypoints[0];
    const dx = wp.x - p.x;
    const dy = wp.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      p.x = wp.x;
      p.y = wp.y;
      p.waypoints.shift();
      if (!p.waypoints.length) onDone();
      return;
    }
    const targetAngle = Math.atan2(dy, dx);
    p.angle += angleDiff(p.angle, targetAngle) * Math.min(1, dt * 8);
    p.x += (dx / dist) * speed * dt;
    p.y += (dy / dist) * speed * dt;
  }

  // ===== Drawing =====
  function drawGrass() {
    ctx.fillStyle = "#3b6e42";
    ctx.fillRect(0, 0, W, H);

    // Subtle mowing stripes
    ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
    for (let x = 0; x < W; x += 64) {
      ctx.fillRect(x, 0, 32, H);
    }

    // Perimeter fence line
    ctx.strokeStyle = "rgba(226, 232, 240, 0.18)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.setLineDash([]);
  }

  function drawApronAndTaxiways() {
    // Apron concrete slab
    ctx.fillStyle = "#64748b";
    roundRect(APRON.x, APRON.y, APRON.w, APRON.h, 16);
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Concrete expansion grid
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    for (let x = APRON.x + 40; x < APRON.x + APRON.w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, APRON.y);
      ctx.lineTo(x, APRON.y + APRON.h);
      ctx.stroke();
    }

    // Apron service road along the terminal edge
    ctx.fillStyle = "#3f4a5a";
    ctx.fillRect(APRON.x, APRON.y + APRON.h - 26, APRON.w, 24);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(APRON.x + 8, APRON.y + APRON.h - 14);
    ctx.lineTo(APRON.x + APRON.w - 8, APRON.y + APRON.h - 14);
    ctx.stroke();
    ctx.setLineDash([]);

    // Red/white apron edge safety line
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(APRON.x + 8, APRON.y + APRON.h - 28);
    ctx.lineTo(APRON.x + APRON.w - 8, APRON.y + APRON.h - 28);
    ctx.stroke();

    // Parallel taxiway asphalt
    ctx.fillStyle = "#334155";
    roundRect(PARALLEL_TW.x - 16, PARALLEL_TW.y, PARALLEL_TW.w + 32, PARALLEL_TW.h, 10);
    ctx.fill();

    // Connectors A, B, C
    CONNECTORS.forEach((c) => {
      ctx.fillStyle = "#334155";
      ctx.fillRect(c.x, c.y, c.w, c.h);

      // Yellow centerline
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c.cx, c.y + 4);
      ctx.lineTo(c.cx, PARALLEL_TW.cy);
      ctx.stroke();

      // Hold-short double yellow lines near runway
      const hy = c.y + 12;
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x + 6, hy);
      ctx.lineTo(c.x + c.w - 6, hy);
      ctx.stroke();
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(c.x + 6, hy - 5);
      ctx.lineTo(c.x + c.w - 6, hy - 5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Taxiway sign badge
      ctx.fillStyle = "#facc15";
      roundRect(c.x - 24, c.y + 24, 20, 20, 4);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(c.name, c.x - 14, c.y + 34);
    });

    // Parallel taxiway centerline
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(PARALLEL_TW.x + 24, PARALLEL_TW.cy);
    ctx.lineTo(PARALLEL_TW.x + PARALLEL_TW.w - 24, PARALLEL_TW.cy);
    ctx.stroke();

    // Taxiway T label
    ctx.fillStyle = "#0f172a";
    roundRect(142, PARALLEL_TW.cy - 11, 22, 22, 4);
    ctx.fill();
    ctx.fillStyle = "#facc15";
    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("T", 153, PARALLEL_TW.cy);

    // Subtle route lane captions
    ctx.fillStyle = "rgba(241, 245, 249, 0.55)";
    ctx.font = "bold 9.5px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TAXIWAY LANE", 640, PARALLEL_TW.y + 12);
    ctx.fillText("DESIGNATED VEHICLE ROUTE", 640, APRON.y + APRON.h - 36);
  }

  function drawRunway() {
    const sel = getSelectedPlane();
    const highlight = sel && sel.state === "ready_depart";

    // Runway shoulder
    ctx.fillStyle = "#475569";
    roundRect(RUNWAY.x - 12, RUNWAY.y - 8, RUNWAY.w + 24, RUNWAY.h + 16, 10);
    ctx.fill();

    // Asphalt surface
    ctx.fillStyle = "#1e293b";
    roundRect(RUNWAY.x, RUNWAY.y, RUNWAY.w, RUNWAY.h, 6);
    ctx.fill();

    if (highlight) {
      ctx.strokeStyle = `rgba(74, 222, 128, ${0.65 + 0.35 * Math.sin(simTime * 7)})`;
      ctx.lineWidth = 4;
      roundRect(RUNWAY.x, RUNWAY.y, RUNWAY.w, RUNWAY.h, 6);
      ctx.stroke();
    }

    // White edge lines
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(RUNWAY.x + 12, RUNWAY.y + 7);
    ctx.lineTo(RUNWAY.x + RUNWAY.w - 12, RUNWAY.y + 7);
    ctx.moveTo(RUNWAY.x + 12, RUNWAY.y + RUNWAY.h - 7);
    ctx.lineTo(RUNWAY.x + RUNWAY.w - 12, RUNWAY.y + RUNWAY.h - 7);
    ctx.stroke();

    // Centerline dashes
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 4;
    ctx.setLineDash([28, 22]);
    ctx.beginPath();
    ctx.moveTo(RUNWAY.x + 108, RUNWAY.cy);
    ctx.lineTo(RUNWAY.x + RUNWAY.w - 108, RUNWAY.cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Threshold piano keys (both ends)
    ctx.fillStyle = "#f8fafc";
    for (let i = 0; i < 6; i++) {
      const y = RUNWAY.y + 15 + i * 12;
      ctx.fillRect(RUNWAY.x + 16, y, 28, 6);
      ctx.fillRect(RUNWAY.x + RUNWAY.w - 44, y, 28, 6);
    }

    // Aiming points
    ctx.fillRect(RUNWAY.x + 170, RUNWAY.y + 20, 44, 12);
    ctx.fillRect(RUNWAY.x + 170, RUNWAY.y + RUNWAY.h - 32, 44, 12);
    ctx.fillRect(RUNWAY.x + RUNWAY.w - 214, RUNWAY.y + 20, 44, 12);
    ctx.fillRect(RUNWAY.x + RUNWAY.w - 214, RUNWAY.y + RUNWAY.h - 32, 44, 12);

    // Runway numbers 09 / 27
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 24px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    ctx.translate(RUNWAY.x + 76, RUNWAY.cy);
    ctx.rotate(Math.PI / 2);
    ctx.fillText("09", 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(RUNWAY.x + RUNWAY.w - 76, RUNWAY.cy);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("27", 0, 0);
    ctx.restore();

    // Animated runway edge lights
    const pulse = 0.65 + 0.35 * Math.sin(simTime * 4);
    for (let x = RUNWAY.x + 24; x <= RUNWAY.x + RUNWAY.w - 24; x += 64) {
      ctx.fillStyle = `rgba(254, 249, 195, ${pulse})`;
      ctx.beginPath();
      ctx.arc(x, RUNWAY.y - 4, 2.5, 0, Math.PI * 2);
      ctx.arc(x, RUNWAY.y + RUNWAY.h + 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGates() {
    const sel = getSelectedPlane();
    const canAssign = sel && (sel.state === "waiting_gate" || sel.state === "taxi_exit");

    GATES.forEach((g) => {
      // Yellow taxi-in guideline
      ctx.strokeStyle = "rgba(250, 204, 21, 0.75)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(g.x, PARALLEL_TW.cy);
      ctx.lineTo(g.x, g.y + 18);
      ctx.stroke();

      // Stand box
      const isAvail = !g.occupiedBy;
      const highlight = canAssign && isAvail;
      ctx.fillStyle = highlight
        ? `rgba(56, 189, 248, ${0.22 + 0.12 * Math.sin(simTime * 7)})`
        : "rgba(15, 23, 42, 0.18)";
      roundRect(g.x - 42, g.y - 44, 84, 92, 10);
      ctx.fill();

      ctx.strokeStyle = highlight
        ? "#38bdf8"
        : isAvail
        ? "rgba(241, 245, 249, 0.35)"
        : "rgba(248, 113, 113, 0.65)";
      ctx.lineWidth = highlight ? 3 : 1.5;
      ctx.stroke();

      // Nose-wheel stop bar (yellow T-mark)
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(g.x - 16, g.y + 18);
      ctx.lineTo(g.x + 16, g.y + 18);
      ctx.stroke();

      // Jetbridge connecting terminal to gate
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(g.x - 9, g.y + 34, 18, 46);
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(g.x - 12, g.y + 30, 24, 8);

      // Gate label pill
      ctx.fillStyle = "#0f172a";
      roundRect(g.x - 20, g.y - 60, 40, 20, 6);
      ctx.fill();
      ctx.fillStyle = highlight ? "#7dd3fc" : "#e2e8f0";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(g.id, g.x, g.y - 50);
    });
  }

  function drawTerminalAndTower() {
    // Terminal drop shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
    roundRect(TERMINAL.x + 8, TERMINAL.y + 10, TERMINAL.w, TERMINAL.h, 14);
    ctx.fill();

    // Terminal building roof
    const grad = ctx.createLinearGradient(0, TERMINAL.y, 0, TERMINAL.y + TERMINAL.h);
    grad.addColorStop(0, "#e2e8f0");
    grad.addColorStop(1, "#cbd5e1");
    ctx.fillStyle = grad;
    roundRect(TERMINAL.x, TERMINAL.y, TERMINAL.w, TERMINAL.h, 14);
    ctx.fill();

    // Glass facade band facing apron
    ctx.fillStyle = "#0284c7";
    ctx.fillRect(TERMINAL.x + 22, TERMINAL.y + 6, TERMINAL.w - 44, 12);

    // Skylight panels
    ctx.fillStyle = "#38bdf8";
    ctx.globalAlpha = 0.28;
    for (let x = TERMINAL.x + 48; x < TERMINAL.x + TERMINAL.w - 60; x += 88) {
      roundRect(x, TERMINAL.y + 34, 56, 52, 6);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Terminal sign
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 18px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TERMINAL 1", TERMINAL.x + TERMINAL.w / 2, TERMINAL.y + TERMINAL.h / 2 + 2);

    // Control tower shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.3)";
    ctx.beginPath();
    ctx.arc(TOWER.x + 6, TOWER.y + 8, TOWER.r, 0, Math.PI * 2);
    ctx.fill();

    // Control tower body
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.arc(TOWER.x, TOWER.y, TOWER.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 5;
    ctx.stroke();

    // Inner glass cap
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(TOWER.x, TOWER.y, TOWER.r - 12, 0, Math.PI * 2);
    ctx.fill();

    // Rotating radar sweep
    ctx.save();
    ctx.translate(TOWER.x, TOWER.y);
    ctx.rotate(simTime * 2.2);
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(18, 0);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#f1f5f9";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TWR", TOWER.x, TOWER.y + TOWER.r + 14);
  }

  function drawPlane(p) {
    const isSel = p.id === selectedPlaneId;
    ctx.save();
    ctx.translate(p.x, p.y);

    // Selection ring or attention ring
    if (isSel) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.state === "waiting_gate" || p.state === "ready_depart") {
      ctx.strokeStyle =
        p.state === "ready_depart"
          ? `rgba(74, 222, 128, ${0.45 + 0.45 * Math.sin(simTime * 6)})`
          : `rgba(250, 204, 21, ${0.45 + 0.45 * Math.sin(simTime * 6)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Service progress arc
    if (p.state === "servicing") {
      ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.serviceProgress);
      ctx.stroke();
    }

    ctx.rotate(p.angle);
    ctx.scale(p.scale, p.scale);

    // Shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.32)";
    ctx.beginPath();
    ctx.ellipse(2, 6, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wings
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(-8, -22);
    ctx.lineTo(-14, -22);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-14, 22);
    ctx.lineTo(-8, 22);
    ctx.closePath();
    ctx.fill();

    // Tailplane
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-22, -9);
    ctx.lineTo(-25, -9);
    ctx.lineTo(-21, 0);
    ctx.lineTo(-25, 9);
    ctx.lineTo(-22, 9);
    ctx.closePath();
    ctx.fill();

    // Fuselage
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Airline nose/tail stripe
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(-15, 0, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-10, -2, 18, 4);

    // Cockpit windshield
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.ellipse(13, 0, 3.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Flight callsign tag
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    roundRect(p.x - 24, p.y - 42, 48, 16, 4);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 10.5px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.id, p.x, p.y - 34);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawServiceRoads() {
    const roadColor = "#2e3746";
    const edgeColor = "rgba(226, 232, 240, 0.32)";

    // West & East vertical service roads connecting terminal area to perimeter
    ctx.fillStyle = roadColor;
    ctx.fillRect(108, 343, 28, 315);
    ctx.fillRect(1144, 343, 28, 315);

    // South perimeter service road behind terminal
    ctx.fillRect(108, 636, 1064, 28);

    // Connectors from apron service lane to perimeter roads
    ctx.fillRect(136, 517, 64, 24);
    ctx.fillRect(1080, 517, 64, 24);

    // Service vehicle staging pad (bottom-left)
    ctx.fillStyle = "#475569";
    roundRect(148, 560, 108, 64, 8);
    ctx.fill();
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Dashed white centerlines on service roads
    ctx.strokeStyle = "rgba(241, 245, 249, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(122, 348);
    ctx.lineTo(122, 650);
    ctx.moveTo(1158, 348);
    ctx.lineTo(1158, 650);
    ctx.moveTo(122, 650);
    ctx.lineTo(1158, 650);
    ctx.stroke();
    ctx.setLineDash([]);

    // Parked service vehicles on staging pad
    drawServiceTruck(164, 576, "#f59e0b"); // fuel truck
    drawServiceTruck(164, 600, "#38bdf8"); // catering van
    drawServiceTruck(210, 576, "#facc15"); // baggage tug

    // Moving service tug along apron service lane
    const tugX = APRON.x + 80 + ((simTime * 38) % (APRON.w - 160));
    drawServiceTruck(tugX, APRON.y + APRON.h - 14, "#facc15");
  }

  function drawServiceTruck(x, y, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
    ctx.fillRect(-10, -4, 22, 11);
    ctx.fillStyle = color;
    roundRect(-11, -5, 22, 10, 3);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(4, -3.5, 4, 7);
    ctx.restore();
  }

  function drawControllableVehicle(v) {
    const isSel = activeUnitId === v.id;
    ctx.save();
    ctx.translate(v.x, v.y);

    if (isSel) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(v.angle);
    if (v.type === "fuel") {
      // Fuel truck: shadow, rear cylindrical tank, front cab
      ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
      ctx.fillRect(-15, -6, 32, 15);
      ctx.fillStyle = "#e2e8f0";
      roundRect(-16, -7, 22, 14, 4);
      ctx.fill();
      ctx.fillStyle = v.color;
      roundRect(-13, -5, 16, 10, 3);
      ctx.fill();
      ctx.fillStyle = "#f59e0b";
      roundRect(6, -6, 10, 12, 3);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(10, -4, 4, 8);
    } else {
      // Baggage vehicle: tug + hitched baggage cart
      ctx.fillStyle = "rgba(15, 23, 42, 0.32)";
      ctx.fillRect(-18, -5, 34, 13);
      ctx.fillStyle = "#cbd5e1";
      roundRect(-18, -6, 14, 12, 2);
      ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(-15, -4, 4, 4);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(-11, 0, 4, 4);
      // Hitch bar
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(1, 0);
      ctx.stroke();
      // Tug cab
      ctx.fillStyle = v.color;
      roundRect(1, -5, 13, 10, 3);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(8, -3.5, 4, 7);
    }
    ctx.restore();

    // Label pill
    ctx.fillStyle = isSel ? "#0284c7" : "rgba(15, 23, 42, 0.85)";
    roundRect(v.x - 22, v.y - 28, 44, 14, 4);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 9.5px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(v.id, v.x, v.y - 21);
  }

  function drawDestinationMarkers() {
    const pulse = 0.55 + 0.45 * Math.sin(simTime * 5);

    // 1. Aircraft destination marker at parking stand G2
    const acArrived = Math.hypot(playerAircraft.x - AIRCRAFT_DEST.x, playerAircraft.y - AIRCRAFT_DEST.y) < 34;
    ctx.save();
    ctx.strokeStyle = acArrived
      ? "#4ade80"
      : `rgba(56, 189, 248, ${pulse})`;
    ctx.lineWidth = acArrived ? 4 : 3;
    ctx.setLineDash(acArrived ? [] : [8, 6]);
    ctx.beginPath();
    ctx.arc(AIRCRAFT_DEST.x, AIRCRAFT_DEST.y, AIRCRAFT_DEST.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Target badge above G2
    ctx.fillStyle = acArrived ? "#16a34a" : "#0284c7";
    roundRect(AIRCRAFT_DEST.x - 54, AIRCRAFT_DEST.y - 84, 108, 18, 6);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 10.5px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      acArrived ? "YOU-01 PARKED ✓" : "PARK YOU-01 HERE",
      AIRCRAFT_DEST.x,
      AIRCRAFT_DEST.y - 75
    );
    ctx.restore();

    // 2. Separate Service Area destination marker for FUEL-1 & BAG-1
    const fuelIn =
      serviceVehicles[0].x >= SERVICE_DEST.x &&
      serviceVehicles[0].x <= SERVICE_DEST.x + SERVICE_DEST.w &&
      serviceVehicles[0].y >= SERVICE_DEST.y &&
      serviceVehicles[0].y <= SERVICE_DEST.y + SERVICE_DEST.h;
    const bagIn =
      serviceVehicles[1].x >= SERVICE_DEST.x &&
      serviceVehicles[1].x <= SERVICE_DEST.x + SERVICE_DEST.w &&
      serviceVehicles[1].y >= SERVICE_DEST.y &&
      serviceVehicles[1].y <= SERVICE_DEST.y + SERVICE_DEST.h;
    const allIn = fuelIn && bagIn;

    ctx.save();
    ctx.fillStyle = allIn
      ? "rgba(74, 222, 128, 0.25)"
      : `rgba(250, 204, 21, ${0.14 + 0.1 * Math.sin(simTime * 5)})`;
    roundRect(SERVICE_DEST.x, SERVICE_DEST.y, SERVICE_DEST.w, SERVICE_DEST.h, 8);
    ctx.fill();
    ctx.strokeStyle = allIn ? "#4ade80" : `rgba(250, 204, 21, ${pulse})`;
    ctx.lineWidth = 3;
    ctx.setLineDash(allIn ? [] : [8, 5]);
    roundRect(SERVICE_DEST.x, SERVICE_DEST.y, SERVICE_DEST.w, SERVICE_DEST.h, 8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Service zone label pill
    ctx.fillStyle = allIn ? "#16a34a" : "#ca8a04";
    roundRect(SERVICE_DEST.cx - 58, SERVICE_DEST.y - 24, 116, 18, 6);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 10.5px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      allIn ? "SERVICE READY ✓" : "SERVICE AREA (F/B)",
      SERVICE_DEST.cx,
      SERVICE_DEST.y - 15
    );
    ctx.restore();
  }

  function drawObstacles() {
    OBSTACLES.forEach((o) => {
      if (o.kind !== "barrier") return;
      ctx.save();
      ctx.fillStyle = "#f97316";
      roundRect(o.x, o.y, o.w, o.h, 3);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      for (let sx = o.x + 8; sx < o.x + o.w - 6; sx += 16) {
        ctx.fillRect(sx, o.y + 1, 6, o.h - 2);
      }
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1;
      roundRect(o.x, o.y, o.w, o.h, 3);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawDynamicObstacles() {
    const activePatrols = currentLevel === 2 ? dynamicObstacles : dynamicObstacles.slice(0, 2);
    activePatrols.forEach((d) => {
      ctx.save();
      ctx.translate(d.x, d.y);

      // Visual warning ring when active unit's path is close / blocked
      if (d.warn) {
        const pulse = 0.55 + 0.45 * Math.sin(simTime * 10);
        ctx.strokeStyle = `rgba(239, 68, 68, ${pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(250, 204, 21, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.rotate(d.angle);
      ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
      ctx.fillRect(-13, -5, 26, 12);
      ctx.fillStyle = d.color;
      roundRect(-13, -6, 26, 12, 3);
      ctx.fill();
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(-3, -2, 6, 4); // roof beacon
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(7, -4, 4, 8);
      ctx.restore();

      if (d.warn) {
        ctx.fillStyle = "#ef4444";
        roundRect(d.x - 32, d.y - 34, 64, 15, 4);
        ctx.fill();
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("⚠ BLOCKED", d.x, d.y - 26.5);
      }
    });
  }

  function render() {
    drawGrass();
    drawServiceRoads();
    drawApronAndTaxiways();
    drawRunway();
    drawGates();
    drawDestinationMarkers();
    drawObstacles();
    drawDynamicObstacles();
    drawTerminalAndTower();
    serviceVehicles.forEach(drawControllableVehicle);
    planes.forEach(drawPlane);
    drawPlane(playerAircraft);

    // Subtle red border flash on collision
    if (collisionFlash > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${collisionFlash * 2.2})`;
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 6, W - 12, H - 12);
      ctx.restore();
    }
  }

  function loop(now) {
    const rawDt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    update(rawDt * speedMult);
    render();
    requestAnimationFrame(loop);
  }

  // ===== Interaction =====
  canvas.addEventListener("click", (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;

    // 0. Check click on player-controllable aircraft or service vehicles
    if (Math.hypot(playerAircraft.x - x, playerAircraft.y - y) < 30) {
      activeUnitId = playerAircraft.id;
      selectedPlaneId = null;
      setToast("YOU-01 selected — drive to highlighted Parking Stand G2 using Arrow keys / WASD.");
      return;
    }
    const clickedVehicle = serviceVehicles.find((v) => Math.hypot(v.x - x, v.y - y) < 24);
    if (clickedVehicle) {
      activeUnitId = clickedVehicle.id;
      selectedPlaneId = null;
      setToast(`${clickedVehicle.id} selected — drive to the yellow SERVICE AREA using Arrow keys / WASD.`);
      return;
    }

    // 1. Did player click a plane?
    const clickedPlane = planes.find((p) => Math.hypot(p.x - x, p.y - y) < 30);
    if (clickedPlane) {
      selectedPlaneId = clickedPlane.id;
      if (clickedPlane.state === "waiting_gate") {
        setToast(`${clickedPlane.id} selected — click a glowing Gate (G1–G4).`);
      } else if (clickedPlane.state === "ready_depart") {
        setToast(`${clickedPlane.id} selected — click the Runway to clear for takeoff.`);
      } else {
        setToast(`${clickedPlane.id} (${clickedPlane.state.replace(/_/g, " ")})`);
      }
      return;
    }

    const sel = getSelectedPlane();
    if (!sel) return;

    // 2. If waiting for gate, check click on a Gate
    if (sel.state === "waiting_gate" || sel.state === "taxi_exit") {
      const gate = GATES.find(
        (g) => Math.abs(x - g.x) <= 44 && y >= g.y - 48 && y <= g.y + 52
      );
      if (gate) {
        assignGate(sel, gate);
        return;
      }
    }

    // 3. If ready to depart, check click on Runway
    if (sel.state === "ready_depart") {
      if (
        x >= RUNWAY.x &&
        x <= RUNWAY.x + RUNWAY.w &&
        y >= RUNWAY.y - 12 &&
        y <= RUNWAY.y + RUNWAY.h + 12
      ) {
        clearForDeparture(sel);
        return;
      }
    }

    selectedPlaneId = null;
  });

  btnPlay.addEventListener("click", () => {
    paused = !paused;
    btnPlay.textContent = paused ? "Resume" : "Pause";
    setToast(paused ? "Simulation paused." : "Simulation resumed.");
  });

  btnSpeed.addEventListener("click", () => {
    speedMult = speedMult === 1 ? 2 : 1;
    btnSpeed.textContent = `${speedMult}x`;
  });

  btnSpawn.addEventListener("click", spawnArrival);
  btnReset.addEventListener("click", () => {
    if (startOverlay) startOverlay.classList.add("hidden");
    resetSim(1);
  });
  if (btnStartGame) {
    btnStartGame.addEventListener("click", () => {
      if (startOverlay) startOverlay.classList.add("hidden");
      paused = false;
      btnPlay.textContent = "Pause";
      setToast("Click YOU-01, FUEL-1, or BAG-1 to select & drive with Arrow keys / WASD.");
    });
  }
  if (btnEndAction) {
    btnEndAction.addEventListener("click", () => {
      if (gameState === "win" && currentLevel === 1) {
        resetSim(2);
      } else {
        resetSim(currentLevel);
      }
    });
  }

  // Boot paused behind the start screen
  resetSim(1);
  paused = true;
  btnPlay.textContent = "Resume";
  requestAnimationFrame(loop);
})();
