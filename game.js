(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const nextCanvas = document.getElementById("next");
  const nextCtx = nextCanvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const linesEl = document.getElementById("lines");
  const levelEl = document.getElementById("level");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayText = document.getElementById("overlayText");
  const startBtn = document.getElementById("startBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const overlayStartBtn = document.getElementById("overlayStartBtn");
  const overlayMuteBtn = document.getElementById("overlayMuteBtn");

  const COLS = 10;
  const ROWS = 20;
  const CELL = canvas.width / COLS;
  const NEXT_CELL = nextCanvas.width / 6;
  const DROP_INTERVAL = 800;
  const CLEAR_FLASH_DURATION = 650;
  const HOLD_INITIAL_DELAY = 150;
  const HOLD_REPEAT_DELAY = 45;
  const SOFT_HOLD_INITIAL_DELAY = 90;
  const SOFT_HOLD_REPEAT_DELAY = 35;
  const STORAGE_KEY = "chocolate-tetris-best-score";

  const flavors = {
    I: { base: "#d7b07b", light: "#e7c797", dark: "#a87342", shadow: "#5f4028", grain: "#7f5a35", knots: "#6a4a2f", texture: "pine" },
    J: { base: "#8b5a33", light: "#a87344", dark: "#5f371f", shadow: "#2d1b12", grain: "#6f4528", knots: "#4a2b19", texture: "walnut" },
    L: { base: "#c78b5e", light: "#ddb184", dark: "#8e5c34", shadow: "#4b2c1c", grain: "#9b6a43", knots: "#71492d", texture: "cedar" },
    O: { base: "#e1b47a", light: "#f0cd9d", dark: "#a66d35", shadow: "#5c3d24", grain: "#b0804b", knots: "#7c5534", texture: "oak" },
    S: { base: "#9c6a3d", light: "#ba8455", dark: "#6d4324", shadow: "#362319", grain: "#84512d", knots: "#5b371f", texture: "mahogany" },
    T: { base: "#b77d4a", light: "#d39a63", dark: "#7f4f2d", shadow: "#43291b", grain: "#9a5f36", knots: "#6b4128", texture: "cherry" },
    Z: { base: "#7c5434", light: "#9a6b45", dark: "#4f311f", shadow: "#261911", grain: "#62412a", knots: "#3f2819", texture: "darkwood" }
  };

  const shapes = {
    I: [[[1, 1, 1, 1]], [[1], [1], [1], [1]]],
    J: [
      [[1, 0, 0], [1, 1, 1]],
      [[1, 1], [1, 0], [1, 0]],
      [[1, 1, 1], [0, 0, 1]],
      [[0, 1], [0, 1], [1, 1]]
    ],
    L: [
      [[0, 0, 1], [1, 1, 1]],
      [[1, 0], [1, 0], [1, 1]],
      [[1, 1, 1], [1, 0, 0]],
      [[1, 1], [0, 1], [0, 1]]
    ],
    O: [[[1, 1], [1, 1]]],
    S: [
      [[0, 1, 1], [1, 1, 0]],
      [[1, 0], [1, 1], [0, 1]]
    ],
    T: [
      [[0, 1, 0], [1, 1, 1]],
      [[1, 0], [1, 1], [1, 0]],
      [[1, 1, 1], [0, 1, 0]],
      [[0, 1], [1, 1], [0, 1]]
    ],
    Z: [
      [[1, 1, 0], [0, 1, 1]],
      [[0, 1], [1, 1], [1, 0]]
    ]
  };

  const pieceTypes = Object.keys(shapes);
  let bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);

  let board;
  let current;
  let nextPiece;
  let score = 0;
  let lines = 0;
  let level = 1;
  let running = false;
  let paused = false;
  let gameOver = false;
  let dropCounter = 0;
  let lastTime = 0;
  let soundEnabled = true;
  let audioCtx = null;
  let musicTimer = null;
  let musicStep = 0;
  let musicBars = 0;
  let clearingRows = [];
  let clearElapsed = 0;
  let clearCommitted = false;
  let particles = [];
  let leftHeld = false;
  let rightHeld = false;
  let downHeld = false;
  let horizontalDirection = 0;
  let horizontalHoldTime = 0;
  let horizontalRepeatTime = 0;
  let downHoldTime = 0;
  let downRepeatTime = 0;

  bestEl.textContent = bestScore;

  function createBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function randomPiece() {
    const type = pieceTypes[(Math.random() * pieceTypes.length) | 0];
    return {
      type,
      color: flavors[type],
      rotations: shapes[type],
      rotation: 0,
      x: 0,
      y: 0,
      seed: Math.random()
    };
  }

  function getShape(piece, rotation = piece.rotation) {
    return piece.rotations[rotation % piece.rotations.length];
  }

  function collides(piece, offsetX, offsetY, testRotation = piece.rotation) {
    const shape = getShape(piece, testRotation);
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        const boardX = piece.x + x + offsetX;
        const boardY = piece.y + y + offsetY;
        if (boardX < 0 || boardX >= COLS || boardY >= ROWS) return true;
        if (boardY >= 0 && board[boardY][boardX]) return true;
      }
    }
    return false;
  }

  function updateHud() {
    scoreEl.textContent = score;
    bestEl.textContent = bestScore;
    linesEl.textContent = lines;
    levelEl.textContent = level;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(STORAGE_KEY, String(score));
      bestEl.textContent = score;
    }
  }

  function spawnPiece(fromNext = false) {
    current = fromNext && nextPiece ? nextPiece : randomPiece();
    nextPiece = randomPiece();
    current.rotation = 0;
    current.x = Math.floor(COLS / 2) - Math.ceil(current.rotations[0][0].length / 2);
    current.y = 0;
    if (collides(current, 0, 0, current.rotation)) {
      finishGame();
    }
  }

  function resetGame() {
    stopMusic();
    board = createBoard();
    score = 0;
    lines = 0;
    level = 1;
    running = true;
    paused = false;
    gameOver = false;
    dropCounter = 0;
    lastTime = 0;
    clearingRows = [];
    clearElapsed = 0;
    clearCommitted = false;
    particles = [];
    leftHeld = false;
    rightHeld = false;
    downHeld = false;
    horizontalDirection = 0;
    horizontalHoldTime = 0;
    horizontalRepeatTime = 0;
    downHoldTime = 0;
    downRepeatTime = 0;
    overlay.classList.remove("visible");
    overlayTitle.textContent = "Press Start";
    overlayText.textContent = "Use the arrow keys to move and rotate. Press space to hard drop the wooden blocks.";
    pauseBtn.textContent = "Pause";
    nextPiece = randomPiece();
    spawnPiece(true);
    updateHud();
    playStartTone();
    startMusic();
  }

  function finishGame() {
    gameOver = true;
    running = false;
    paused = false;
    pauseBtn.textContent = "Pause";
    overlayTitle.textContent = "Game Over";
    overlayText.textContent = `Final score ${score}. Press Start / Restart for another round.`;
    overlay.classList.add("visible");
    playGameOverTone();
    stopMusic();
    updateHud();
  }

  function mergePiece() {
    const shape = getShape(current);
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        const boardY = current.y + y;
        const boardX = current.x + x;
        if (boardY >= 0) {
          board[boardY][boardX] = current.type;
        }
      }
    }
  }

  function getFullRows() {
    const rows = [];
    for (let y = 0; y < ROWS; y++) {
      if (board[y].every(Boolean)) rows.push(y);
    }
    return rows;
  }

  function beginClearAnimation(rows) {
    clearingRows = rows.slice();
    clearElapsed = 0;
    clearCommitted = false;
    current = null;
    spawnClearSparkles(rows);
    playClearTone(rows.length);
  }

  function commitClearAnimation() {
    if (clearCommitted) return;
    clearCommitted = true;
    for (let i = clearingRows.length - 1; i >= 0; i--) {
      board.splice(clearingRows[i], 1);
    }
    for (let i = 0; i < clearingRows.length; i++) {
      board.unshift(Array(COLS).fill(null));
    }
    const cleared = clearingRows.length;
    const points = [0, 100, 300, 500, 800];
    score += points[cleared] * level;
    lines += cleared;
    level = 1 + Math.floor(lines / 10);
    updateHud();
    clearingRows = [];
    clearElapsed = 0;
    clearCommitted = false;
  }

  function lockPiece() {
    const lockedPiece = {
      x: current.x,
      y: current.y,
      type: current.type,
      color: current.color,
      rotations: current.rotations,
      rotation: current.rotation,
      seed: current.seed
    };
    mergePiece();
    playLockTone();
    spawnCandyBurstFromPiece(lockedPiece);
    const rows = getFullRows();
    if (rows.length > 0) {
      beginClearAnimation(rows);
    } else {
      spawnPiece(true);
      updateHud();
      draw();
    }
  }

  function move(dx) {
    if (!running || paused || gameOver || clearingRows.length) return;
    if (!collides(current, dx, 0)) {
      current.x += dx;
      playMoveTone();
      draw();
    }
  }

  function moveHeld(dx) {
    if (!running || paused || gameOver || clearingRows.length || !current) return false;
    if (!collides(current, dx, 0)) {
      current.x += dx;
      playMoveTone();
      return true;
    }
    return false;
  }

  function softDrop() {
    if (!running || paused || gameOver || clearingRows.length) return;
    if (!collides(current, 0, 1)) {
      current.y++;
      score += 1;
      updateHud();
      playMoveTone(360);
      draw();
    } else {
      lockPiece();
    }
  }

  function softDropHeld() {
    if (!running || paused || gameOver || clearingRows.length || !current) return false;
    if (!collides(current, 0, 1)) {
      current.y++;
      score += 1;
      updateHud();
      playMoveTone(360);
      return true;
    }
    lockPiece();
    return false;
  }

  function hardDrop() {
    if (!running || paused || gameOver || clearingRows.length) return;
    let drop = 0;
    while (!collides(current, 0, drop + 1)) drop++;
    current.y += drop;
    score += drop * 2;
    updateHud();
    playDropTone();
    lockPiece();
  }

  function rotate() {
    if (!running || paused || gameOver || clearingRows.length) return;
    const nextRotation = (current.rotation + 1) % current.rotations.length;
    const kicks = [0, -1, 1, -2, 2];
    for (const kick of kicks) {
      if (!collides(current, kick, 0, nextRotation)) {
        current.x += kick;
        current.rotation = nextRotation;
        playRotateTone();
        draw();
        return;
      }
    }
  }

  function togglePause() {
    if (!running || gameOver || clearingRows.length) return;
    paused = !paused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    if (paused) {
      stopMusic();
      overlayTitle.textContent = "Paused";
      overlayText.textContent = "Take a breath, then press Pause or P to continue stacking timber blocks.";
      overlay.classList.add("visible");
    } else {
      overlay.classList.remove("visible");
      overlayTitle.textContent = "Press Start";
      overlayText.textContent = "Use the arrow keys to move and rotate. Press space to hard drop the wooden blocks.";
      startMusic();
    }
  }

  function drawCell(context, x, y, color, alpha = 1, seed = 0) {
    const size = context.canvas.width === canvas.width ? CELL : NEXT_CELL * 0.9;
    const px = context.canvas.width === canvas.width ? x * CELL : x * NEXT_CELL;
    const py = context.canvas.width === canvas.width ? y * CELL : y * NEXT_CELL;
    const pad = Math.max(3, size * 0.08);
    const inner = size - pad * 2;
    const isGhost = color.style === "ghost";
    const base = color.base || color.accent || "#b07a49";
    const light = color.light || mixColors(base, "#ffffff", 0.22);
    const dark = color.dark || mixColors(base, "#3a2416", 0.28);
    const shadow = color.shadow || "#5d4633";
    const grain = color.grain || mixColors(base, "#3e2718", 0.3);
    const knots = color.knots || mixColors(base, "#2f1c12", 0.26);
    const texture = color.texture || "oak";
    const wobble = (seed % 0.13) - 0.065;
    const grainSeed = (seed * 1000) | 0;

    context.save();
    context.globalAlpha = alpha;
    context.translate(px, py);

    if (isGhost) {
      const ghostFill = context.createLinearGradient(pad, pad, pad + inner, pad + inner);
      ghostFill.addColorStop(0, "#f1f2f4");
      ghostFill.addColorStop(1, "#aeb4be");
      context.fillStyle = "rgba(88, 94, 104, 0.18)";
      roundRect(context, pad + 2, pad + 4, inner, inner, size * 0.17);
      context.fill();
      context.strokeStyle = "rgba(120, 128, 140, 0.6)";
      context.lineWidth = 1.4;
      roundRect(context, pad, pad, inner, inner, size * 0.17);
      context.stroke();
      context.fillStyle = ghostFill;
      roundRect(context, pad, pad, inner, inner, size * 0.17);
      context.fill();
      context.restore();
      return;
    }

    const outer = context.createLinearGradient(pad, pad, pad + inner, pad + inner);
    outer.addColorStop(0, light);
    outer.addColorStop(0.52, base);
    outer.addColorStop(1, dark);
    const topEdge = context.createLinearGradient(pad, pad, pad + inner, pad + inner);
    topEdge.addColorStop(0, mixColors(light, "#ffffff", 0.55));
    topEdge.addColorStop(1, base);

    context.fillStyle = mixColors(shadow, "#000000", 0.25);
    roundRect(context, pad + 2, pad + 4, inner, inner, size * 0.16);
    context.fill();

    context.fillStyle = outer;
    roundRect(context, pad, pad, inner, inner, size * 0.16);
    context.fill();

    context.fillStyle = topEdge;
    roundRect(context, pad + 1.2, pad + 1.2, inner - 2.4, inner - 2.4, size * 0.13);
    context.globalAlpha *= 0.96;
    context.fill();

    context.globalAlpha = alpha;
    context.strokeStyle = "rgba(255,255,255,0.18)";
    context.lineWidth = 1;
    roundRect(context, pad + 0.5, pad + 0.5, inner - 1, inner - 1, size * 0.16);
    context.stroke();

    context.strokeStyle = "rgba(56, 35, 22, 0.42)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(pad + 2, pad + inner * 0.18);
    context.lineTo(pad + inner - 2, pad + inner * 0.12);
    context.moveTo(pad + 2, pad + inner * 0.88);
    context.lineTo(pad + inner - 2, pad + inner * 0.78);
    context.stroke();

    drawWoodGrain(context, texture, pad, inner, grain, knots, grainSeed, wobble);

    context.fillStyle = "rgba(255,255,255,0.18)";
    context.beginPath();
    context.moveTo(pad + inner * 0.13, pad + inner * 0.16);
    context.lineTo(pad + inner * 0.55, pad + inner * 0.09);
    context.lineTo(pad + inner * 0.51, pad + inner * 0.19);
    context.lineTo(pad + inner * 0.12, pad + inner * 0.24);
    context.closePath();
    context.fill();

    context.restore();
  }

  function drawWoodGrain(context, texture, pad, inner, grain, knots, grainSeed, wobble) {
    context.save();
    context.strokeStyle = grain;
    context.fillStyle = knots;
    context.lineWidth = 1;

    const x0 = pad + 2;
    const y0 = pad + 2;
    const x1 = pad + inner - 2;
    const y1 = pad + inner - 2;

    if (texture === "pine") {
      for (let i = 0; i < 4; i++) {
        const y = y0 + inner * (0.2 + i * 0.18) + wobble * 6;
        context.beginPath();
        context.moveTo(x0, y);
        context.quadraticCurveTo((x0 + x1) / 2, y - 2 - i, x1, y + 1);
        context.stroke();
      }
    } else if (texture === "walnut") {
      for (let i = 0; i < 5; i++) {
        const y = y0 + inner * (0.16 + i * 0.16);
        context.beginPath();
        context.moveTo(x0 + 2, y);
        context.bezierCurveTo(x0 + inner * 0.2, y - 3, x0 + inner * 0.5, y + 4, x1 - 2, y + 1);
        context.stroke();
      }
    } else if (texture === "cedar") {
      for (let i = 0; i < 4; i++) {
        const offset = i * inner * 0.18;
        context.beginPath();
        context.moveTo(x0 + offset * 0.5, y1 - 2);
        context.lineTo(x0 + offset + 8, y0 + 8);
        context.stroke();
      }
    } else if (texture === "oak") {
      for (let i = 0; i < 4; i++) {
        const cx = x0 + inner * (0.24 + i * 0.14);
        const cy = y0 + inner * (0.34 + (i % 2) * 0.16);
        context.beginPath();
        context.arc(cx, cy, inner * (0.08 + i * 0.01), 0.1, Math.PI * 1.5);
        context.stroke();
      }
    } else if (texture === "mahogany") {
      for (let i = 0; i < 5; i++) {
        const y = y0 + inner * (0.14 + i * 0.16);
        context.beginPath();
        context.moveTo(x0 + 1, y);
        context.lineTo(x1 - 1, y + ((i % 2) ? 1 : -1));
        context.stroke();
      }
    } else if (texture === "cherry") {
      for (let i = 0; i < 4; i++) {
        const cx = x0 + inner * (0.26 + i * 0.13);
        const cy = y0 + inner * (0.22 + (i % 2) * 0.22);
        context.beginPath();
        context.arc(cx, cy, inner * 0.07, 0.4, Math.PI * 1.9);
        context.stroke();
      }
    } else if (texture === "darkwood") {
      for (let i = 0; i < 6; i++) {
        const y = y0 + inner * (0.1 + i * 0.13);
        context.beginPath();
        context.moveTo(x0 + 1, y);
        context.bezierCurveTo(x0 + inner * 0.25, y + (i % 2 ? 2 : -2), x0 + inner * 0.65, y - (i % 3), x1 - 1, y + 1);
        context.stroke();
      }
    }

    const knotCount = 1 + (grainSeed % 2);
    for (let i = 0; i < knotCount; i++) {
      const cx = x0 + inner * (0.28 + ((grainSeed >> (i * 2)) & 3) * 0.14);
      const cy = y0 + inner * (0.34 + ((grainSeed >> (i * 3)) & 1) * 0.18);
      context.beginPath();
      context.arc(cx, cy, inner * (0.035 + i * 0.01), 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = mixColors(knots, "#ffffff", 0.2);
      context.beginPath();
      context.arc(cx, cy, inner * (0.06 + i * 0.01), 0.2, Math.PI * 1.8);
      context.stroke();
      context.strokeStyle = grain;
    }

    context.restore();
  }

  function spawnCandyBurstFromPiece(piece) {
    const shape = getShape(piece, piece.rotation);
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        const cx = (piece.x + x + 0.5) * CELL;
        const cy = (piece.y + y + 0.5) * CELL;
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.4 + Math.random() * 1.8;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          life: 0,
          maxLife: 520 + Math.random() * 220,
          size: 1.5 + Math.random() * 2.8,
          color: mixColors(piece.color.light || piece.color.base, "#ffffff", 0.35),
          glow: piece.color.shadow || "#5d4633"
        });
      }
    }
  }

  function spawnClearSparkles(rows) {
    for (const row of rows) {
      const y = row * CELL + CELL / 2;
      for (let i = 0; i < 10; i++) {
        const x = ((i + 0.5) / 10) * canvas.width + (Math.random() - 0.5) * CELL * 0.3;
        const angle = (Math.PI / 2) + (Math.random() - 0.5) * 1.6;
        const speed = 0.6 + Math.random() * 2.4;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.0,
          life: 0,
          maxLife: 420 + Math.random() * 180,
          size: 1.4 + Math.random() * 2.2,
          color: "#ffffff",
          glow: "#c7f0ff"
        });
      }
    }
  }

  function updateParticles(delta) {
    const gravity = 0.0032;
    particles = particles.filter((p) => {
      p.life += delta;
      p.vy += gravity * delta;
      p.x += p.vx * delta;
      p.y += p.vy * delta;
      return p.life < p.maxLife;
    });
  }

  function drawParticles() {
    for (const particle of particles) {
      const t = 1 - particle.life / particle.maxLife;
      const alpha = Math.max(0, t);
      const pulse = 0.6 + 0.4 * Math.sin((1 - t) * Math.PI * 6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(particle.x, particle.y);
      ctx.fillStyle = particle.glow;
      ctx.beginPath();
      ctx.arc(0, 0, particle.size * (1.8 + pulse), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.moveTo(0, -particle.size * 2.2);
      ctx.lineTo(particle.size * 0.7, -particle.size * 0.4);
      ctx.lineTo(particle.size * 2.2, 0);
      ctx.lineTo(particle.size * 0.7, particle.size * 0.4);
      ctx.lineTo(0, particle.size * 2.2);
      ctx.lineTo(-particle.size * 0.7, particle.size * 0.4);
      ctx.lineTo(-particle.size * 2.2, 0);
      ctx.lineTo(-particle.size * 0.7, -particle.size * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function mixColors(colorA, colorB, amount) {
    const a = hexToRgb(colorA);
    const b = hexToRgb(colorB);
    const mixed = {
      r: Math.round(a.r + (b.r - a.r) * amount),
      g: Math.round(a.g + (b.g - a.g) * amount),
      b: Math.round(a.b + (b.b - a.b) * amount)
    };
    return `rgb(${mixed.r}, ${mixed.g}, ${mixed.b})`;
  }

  function hexToRgb(hex) {
    const value = hex.replace("#", "");
    const bigint = Number.parseInt(value.length === 3 ? value.split("").map((c) => c + c).join("") : value, 16);
    return {
      r: (bigint >> 16) & 255,
      g: (bigint >> 8) & 255,
      b: bigint & 255
    };
  }

  function roundRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawGridBackground() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    bg.addColorStop(0, "#fffaf4");
    bg.addColorStop(0.5, "#fff0f5");
    bg.addColorStop(1, "#f1fbff");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const glow = ctx.createRadialGradient(canvas.width * 0.5, canvas.height * 0.2, 20, canvas.width * 0.5, canvas.height * 0.25, canvas.width * 0.7);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.5)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(173, 129, 137, 0.07)";
    ctx.lineWidth = 1;
    for (let x = 1; x < COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, canvas.height);
      ctx.stroke();
    }
    for (let y = 1; y < ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL);
      ctx.lineTo(canvas.width, y * CELL);
      ctx.stroke();
    }

    for (let i = 0; i < 28; i++) {
      const x = (i * 37) % canvas.width;
      const y = (i * 83) % canvas.height;
      ctx.fillStyle = i % 3 === 0 ? "rgba(255, 180, 214, 0.11)" : i % 3 === 1 ? "rgba(160, 236, 255, 0.10)" : "rgba(255, 207, 126, 0.09)";
      ctx.beginPath();
      ctx.arc(x + 10, y + 10, 2 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBoard() {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const type = board[y][x];
        if (type) drawCell(ctx, x, y, flavors[type], 1, x * 0.19 + y * 0.31 + type.charCodeAt(0) * 0.07);
      }
    }
  }

  function drawClearingOverlay() {
    if (!clearingRows.length) return;
    const progress = Math.min(1, clearElapsed / CLEAR_FLASH_DURATION);
    const pulse = 0.5 + 0.5 * Math.sin(progress * Math.PI * 8);
    for (const row of clearingRows) {
      const y = row * CELL;
      ctx.save();
      ctx.fillStyle = `rgba(255, 244, 214, ${0.18 + pulse * 0.25})`;
      ctx.fillRect(0, y, canvas.width, CELL);
      ctx.fillStyle = `rgba(255, 150, 120, ${0.08 + pulse * 0.18})`;
      ctx.fillRect(0, y + CELL * 0.12, canvas.width, CELL * 0.76);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.12 + pulse * 0.25})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(1, y + 1, canvas.width - 2, CELL - 2);
      ctx.restore();
    }
  }

  function drawPiece(piece, context = ctx, alpha = 1) {
    const shape = getShape(piece);
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        drawCell(context, piece.x + x, piece.y + y, piece.color, alpha, piece.seed + x * 0.17 + y * 0.23);
      }
    }
  }

  function drawGhost() {
    if (!running || paused || gameOver) return;
    let ghostY = current.y;
    while (!collides(current, 0, ghostY - current.y + 1)) ghostY++;
    const originalY = current.y;
    current.y = ghostY;
    const ghostColor = {
      accent: "#dde2ea",
      shadow: "#7f8794",
      style: "ghost"
    };
    const ghostShape = getShape(current);
    for (let y = 0; y < ghostShape.length; y++) {
      for (let x = 0; x < ghostShape[y].length; x++) {
        if (!ghostShape[y][x]) continue;
        drawCell(ctx, current.x + x, current.y + y, ghostColor, 0.22, current.seed + x * 0.17 + y * 0.23);
      }
    }
    current.y = originalY;
  }

  function drawNext() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    nextCtx.fillStyle = "#140b0f";
    nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (!nextPiece) return;
    const shape = getShape(nextPiece);
    const width = shape[0].length * NEXT_CELL;
    const height = shape.length * NEXT_CELL;
    const startX = Math.floor((nextCanvas.width - width) / 2 / NEXT_CELL);
    const startY = Math.floor((nextCanvas.height - height) / 2 / NEXT_CELL);
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        drawCell(nextCtx, startX + x, startY + y, nextPiece.color, 1, nextPiece.seed + x * 0.17 + y * 0.23);
      }
    }
  }

  function draw() {
    drawGridBackground();
    drawBoard();
    drawClearingOverlay();
    if (current && !gameOver) {
      drawGhost();
      drawPiece(current);
    }
    drawParticles();
    drawNext();
  }

  function update(time = 0) {
    const delta = time - lastTime;
    lastTime = time;
    if (clearingRows.length) {
      clearElapsed += delta;
      if (clearElapsed >= CLEAR_FLASH_DURATION) {
        commitClearAnimation();
        if (!gameOver) {
          spawnPiece(true);
          draw();
        }
      }
    } else if (running && !paused && !gameOver) {
      dropCounter += delta;
      const speed = Math.max(100, DROP_INTERVAL - (level - 1) * 65);
      if (dropCounter > speed) {
        softDrop();
        dropCounter = 0;
      }
      processHeldInput(delta);
    }
    updateParticles(delta);
    draw();
    requestAnimationFrame(update);
  }

  function processHeldInput(delta) {
    if (!current) return;

    if (leftHeld && !rightHeld) {
      horizontalDirection = -1;
    } else if (rightHeld && !leftHeld) {
      horizontalDirection = 1;
    } else {
      horizontalDirection = 0;
      horizontalHoldTime = 0;
      horizontalRepeatTime = 0;
    }

    if (horizontalDirection !== 0) {
      horizontalHoldTime += delta;
      if (horizontalHoldTime >= HOLD_INITIAL_DELAY) {
        horizontalRepeatTime += delta;
        while (horizontalRepeatTime >= HOLD_REPEAT_DELAY) {
          if (!moveHeld(horizontalDirection)) break;
          horizontalRepeatTime -= HOLD_REPEAT_DELAY;
        }
      }
    }

    if (downHeld) {
      downHoldTime += delta;
      if (downHoldTime >= SOFT_HOLD_INITIAL_DELAY) {
        downRepeatTime += delta;
        while (downRepeatTime >= SOFT_HOLD_REPEAT_DELAY) {
          if (!softDropHeld()) break;
          downRepeatTime -= SOFT_HOLD_REPEAT_DELAY;
        }
      }
    } else {
      downHoldTime = 0;
      downRepeatTime = 0;
    }
  }

  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function tone(freq, duration, type = "sine", gain = 0.04) {
    const ctxAudio = ensureAudio();
    if (!ctxAudio) return;
    const osc = ctxAudio.createOscillator();
    const amp = ctxAudio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.value = gain;
    osc.connect(amp);
    amp.connect(ctxAudio.destination);
    osc.start();
    amp.gain.exponentialRampToValueAtTime(0.0001, ctxAudio.currentTime + duration);
    osc.stop(ctxAudio.currentTime + duration);
  }

  function playMoveTone(freq = 260) {
    if (!soundEnabled) return;
    tone(freq, 0.06, "triangle", 0.03);
  }

  function playRotateTone() {
    if (!soundEnabled) return;
    tone(420, 0.08, "square", 0.025);
  }

  function playDropTone() {
    if (!soundEnabled) return;
    tone(150, 0.12, "sawtooth", 0.04);
  }

  function playLockTone() {
    if (!soundEnabled) return;
    tone(210, 0.04, "triangle", 0.025);
    setTimeout(() => tone(170, 0.05, "triangle", 0.02), 30);
  }

  function playClearTone(count) {
    if (!soundEnabled) return;
    const base = 330 + count * 55;
    tone(base, 0.06, "sine", 0.04);
    setTimeout(() => tone(base * 1.5, 0.08, "sine", 0.035), 60);
  }

  function playStartTone() {
    if (!soundEnabled) return;
    tone(330, 0.08, "triangle", 0.03);
    setTimeout(() => tone(440, 0.08, "triangle", 0.03), 90);
    setTimeout(() => tone(554, 0.1, "triangle", 0.03), 180);
  }

  function playGameOverTone() {
    if (!soundEnabled) return;
    tone(220, 0.15, "sawtooth", 0.03);
    setTimeout(() => tone(165, 0.2, "sawtooth", 0.035), 120);
  }

  function startMusic() {
    if (!soundEnabled || paused || gameOver || !running) return;
    ensureAudio();
    if (musicTimer) return;
    musicStep = 0;
    musicBars = 0;
    musicTimer = setInterval(musicTick, 180);
    musicTick();
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function musicTick() {
    if (!soundEnabled || paused || gameOver || !running) return;
    const ctxAudio = ensureAudio();
    if (!ctxAudio) return;

    const scale = [0, 3, 5, 7, 10, 7, 5, 3];
    const bassPattern = [0, -5, -3, -5, 0, -5, -7, -5];
    const step = musicStep % 16;
    const phrase = Math.floor(musicStep / 16) % scale.length;
    const note = 220 * Math.pow(2, scale[phrase] / 12);
    const bass = 110 * Math.pow(2, bassPattern[step % bassPattern.length] / 12);

    if (step % 4 === 0) {
      tone(bass, 0.16, "triangle", 0.018);
    }
    if (step % 2 === 0) {
      tone(note, 0.09, "square", 0.02);
      setTimeout(() => tone(note * 1.25, 0.06, "square", 0.014), 40);
    }
    if (step === 15) {
      musicBars++;
      const sparkle = 440 * Math.pow(2, (musicBars % 3) / 12);
      setTimeout(() => tone(sparkle, 0.12, "triangle", 0.02), 80);
    }

    musicStep++;
  }

  function setSoundEnabled(enabled) {
    soundEnabled = enabled;
    overlayMuteBtn.textContent = soundEnabled ? "Sound On" : "Sound Off";
    if (soundEnabled && running && !paused && !gameOver) {
      startMusic();
    } else {
      stopMusic();
    }
  }

  function handleDirectionKey(key, isDown) {
    if (key === "ArrowLeft") {
      leftHeld = isDown;
      if (isDown) {
        horizontalDirection = -1;
        horizontalHoldTime = 0;
        horizontalRepeatTime = 0;
        move(-1);
      } else if (horizontalDirection === -1) {
        horizontalDirection = rightHeld ? 1 : 0;
        horizontalHoldTime = 0;
        horizontalRepeatTime = 0;
      }
      return true;
    }

    if (key === "ArrowRight") {
      rightHeld = isDown;
      if (isDown) {
        horizontalDirection = 1;
        horizontalHoldTime = 0;
        horizontalRepeatTime = 0;
        move(1);
      } else if (horizontalDirection === 1) {
        horizontalDirection = leftHeld ? -1 : 0;
        horizontalHoldTime = 0;
        horizontalRepeatTime = 0;
      }
      return true;
    }

    if (key === "ArrowDown") {
      downHeld = isDown;
      if (isDown) {
        downHoldTime = 0;
        downRepeatTime = 0;
        softDrop();
      } else {
        downHoldTime = 0;
        downRepeatTime = 0;
      }
      return true;
    }

    return false;
  }

  document.addEventListener("keydown", (event) => {
    const key = event.key;
    if (event.repeat && ["ArrowLeft", "ArrowRight", "ArrowDown"].includes(key)) {
      event.preventDefault();
      return;
    }
    if (handleDirectionKey(key, true)) {
      event.preventDefault();
    } else if (key === "ArrowUp") {
      event.preventDefault();
      rotate();
    } else if (key === " ") {
      event.preventDefault();
      hardDrop();
    } else if (key.toLowerCase() === "p") {
      togglePause();
    } else if (key.toLowerCase() === "r") {
      resetGame();
    } else if (!running) {
      resetGame();
    }
  });

  document.addEventListener("keyup", (event) => {
    if (handleDirectionKey(event.key, false)) {
      event.preventDefault();
    }
  });

  startBtn.addEventListener("click", resetGame);
  overlayStartBtn.addEventListener("click", resetGame);
  pauseBtn.addEventListener("click", togglePause);
  overlayMuteBtn.addEventListener("click", () => setSoundEnabled(!soundEnabled));

  setSoundEnabled(true);
  resetGame();
  draw();
  requestAnimationFrame(update);
})();
