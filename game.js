(() => {
  const directions = [
    [1, 0], [1, -1], [0, -1],
    [-1, 0], [-1, 1], [0, 1],
  ];
  const basePieceShape = [
    [0, 0], [1, 0],
    [0, 1], [1, 1],
  ];
  const piecesPerPlayer = 4;
  const totalPieces = piecesPerPlayer * 2;
  const fieldRadius = 12;
  const sheepPerPlayer = 16;
  const boardElement = document.querySelector("#board");
  const boardWrap = document.querySelector(".board-wrap");
  const boardSize = document.querySelector("#board-size");
  const zoomOutButton = document.querySelector("#zoom-out");
  const zoomResetButton = document.querySelector("#zoom-reset");
  const zoomInButton = document.querySelector("#zoom-in");
  const placementControls = document.querySelector("#placement-controls");
  const startingControls = document.querySelector("#starting-controls");
  const startingHelp = document.querySelector("#starting-help");
  const confirmStartingButton = document.querySelector("#confirm-starting");
  const startingTileLegend = document.querySelector("#starting-tile-legend");
  const moveControls = document.querySelector("#move-controls");
  const pieceTray = document.querySelector("#piece-tray");
  const pieceCounts = document.querySelector("#piece-counts");
  const orientationPicker = document.querySelector("#orientation-picker");
  const orientationOptions = document.querySelector("#orientation-options");
  const placementHelp = document.querySelector("#placement-help");
  const confirmPlacementButton = document.querySelector("#confirm-placement");
  const cancelPlacementButton = document.querySelector("#cancel-placement");
  const scoreCard = document.querySelector(".score-card");
  const placementRules = document.querySelector("#placement-rules");
  const movementRules = document.querySelector("#movement-rules");
  const sourcePreview = document.querySelector("#source-preview");
  const destinationPreview = document.querySelector("#destination-preview");
  const previewLabel = document.querySelector("#preview-label");
  const splitHelp = document.querySelector("#split-help");
  const confirmMoveButton = document.querySelector("#confirm-move");
  const turnTitle = document.querySelector("#turn-title");
  const turnNumber = document.querySelector("#turn-number");
  const activeDot = document.querySelector("#active-dot");
  const statusMessage = document.querySelector("#status-message");
  const moveHint = document.querySelector("#move-hint");
  const cells = new Map();
  const fieldPieceInventory = {
    1: [1, 2, 3, 4],
    2: [1, 2, 3, 4],
  };
  let phase;
  let currentPlayer;
  let selectedPieceId;
  let pieceRotation;
  let pendingAnchor;
  let orientationChosen;
  let placementAnchors = new Map();
  let placementsMade;
  let pendingStartingKey;
  let selectedKey;
  let targets = new Set();
  let pathCells = new Set();
  let pendingDestinationKey;
  let pendingMovedSheep;
  let boardZoom = 1;
  let pinchState = null;
  let suppressBoardClickUntil = 0;
  let turnCount;
  let gameOver;

  const minBoardZoom = 0.7;
  const maxBoardZoom = 2;
  const boardZoomStep = 0.15;
  const keyOf = (q, r) => `${q},${r}`;
  const coordinateOf = (key) => {
    const [q, r] = key.split(",").map(Number);
    return { q, r };
  };
  const hexDistance = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;

  function getPieceShape(rotation = pieceRotation) {
    let shape = basePieceShape.map(([q, r]) => ({ q, r }));
    for (let i = 0; i < rotation; i += 1) {
      shape = shape.map(({ q, r }) => ({ q: -r, r: q + r }));
    }
    return shape;
  }

  function getAvailableOrientations(anchor) {
    return Array.from({ length: 6 }, (_, rotation) => rotation).filter((rotation) => (
      isValidFieldPlacement(anchor, getPieceShape(rotation))
    ));
  }

  function isValidFieldPlacement(anchor, shape = getPieceShape()) {
    const pieceCells = shape.map(({ q, r }) => ({
      q: anchor.q + q,
      r: anchor.r + r,
    }));
    if (pieceCells.some(({ q, r }) => hexDistance(q, r) > fieldRadius)) return false;
    if (pieceCells.some(({ q, r }) => cells.has(keyOf(q, r)))) return false;
    if (cells.size === 0) return anchor.q === 0 && anchor.r === 0;
    return pieceCells.some(({ q, r }) => (
      directions.some(([dq, dr]) => cells.has(keyOf(q + dq, r + dr)))
    ));
  }

  function getValidAnchors() {
    const shapes = Array.from({ length: 6 }, (_, rotation) => getPieceShape(rotation));
    if (cells.size === 0) {
      const center = { q: 0, r: 0 };
      return shapes.some((shape) => isValidFieldPlacement(center, shape)) ? [center] : [];
    }
    const anchors = [];
    for (let q = -fieldRadius - 2; q <= fieldRadius + 2; q += 1) {
      for (let r = -fieldRadius - 2; r <= fieldRadius + 2; r += 1) {
        const anchor = { q, r };
        if (shapes.some((shape) => isValidFieldPlacement(anchor, shape))) anchors.push(anchor);
      }
    }
    return anchors;
  }

  function resetGame() {
    cells.clear();
    fieldPieceInventory[1] = [1, 2, 3, 4];
    fieldPieceInventory[2] = [1, 2, 3, 4];
    phase = "placement";
    currentPlayer = 1;
    selectedPieceId = 1;
    pieceRotation = 0;
    pendingAnchor = null;
    orientationChosen = false;
    placementAnchors = new Map();
    placementsMade = 0;
    pendingStartingKey = null;
    selectedKey = null;
    targets = new Set();
    pathCells = new Set();
    pendingDestinationKey = null;
    pendingMovedSheep = 0;
    turnCount = 1;
    gameOver = false;
    statusMessage.textContent = "Player 1: choose a field piece and a field location.";
    moveHint.innerHTML = '<span class="hint-icon" aria-hidden="true">↗</span><span>Select a flock with at least 2 sheep.</span>';
    render();
  }

  function selectFieldPiece(pieceId) {
    if (phase !== "placement" || !fieldPieceInventory[currentPlayer].includes(pieceId)) return;
    selectedPieceId = pieceId;
    pendingAnchor = null;
    orientationChosen = false;
    statusMessage.textContent = `Player ${currentPlayer}: choose where to place field piece ${pieceId}.`;
    render();
  }

  function selectPieceOrientation(rotation) {
    if (phase !== "placement" || !pendingAnchor) return;
    if (!getAvailableOrientations(pendingAnchor).includes(rotation)) return;
    pieceRotation = rotation;
    orientationChosen = true;
    statusMessage.textContent = `Orientation ${rotation + 1} selected. Confirm to place the piece.`;
    render();
  }

  function handlePlacementClick(key) {
    if (selectedPieceId === null) {
      statusMessage.textContent = "Choose one of your remaining field pieces first.";
      render();
      return;
    }
    const anchor = placementAnchors.get(key);
    if (anchor) {
      pendingAnchor = anchor;
      const availableOrientations = getAvailableOrientations(anchor);
      if (!availableOrientations.includes(pieceRotation)) pieceRotation = availableOrientations[0];
      orientationChosen = availableOrientations.length > 0;
      statusMessage.textContent = orientationChosen
        ? `Orientation ${pieceRotation + 1} is selected by default. Confirm it or choose another.`
        : "No available orientations fit this spot.";
      render();
      return;
    }
    statusMessage.textContent = pendingAnchor
      ? orientationChosen
        ? "Confirm this placement or cancel to choose another location."
        : "Choose an orientation or cancel to pick another location."
      : "Choose one of the highlighted field locations.";
    render();
  }

  function confirmFieldPlacement() {
    if (phase !== "placement" || !pendingAnchor || !orientationChosen || selectedPieceId === null) return;
    const shape = getPieceShape();
    if (!isValidFieldPlacement(pendingAnchor, shape)) {
      pendingAnchor = null;
      orientationChosen = false;
      statusMessage.textContent = "That placement is no longer available. Choose another field location.";
      render();
      return;
    }
    const pieceKey = `${currentPlayer}-${selectedPieceId}`;
    for (const offset of shape) {
      const q = pendingAnchor.q + offset.q;
      const r = pendingAnchor.r + offset.r;
      cells.set(keyOf(q, r), {
        q,
        r,
        player: null,
        sheep: 0,
        fieldOwner: currentPlayer,
        fieldPiece: pieceKey,
      });
    }
    fieldPieceInventory[currentPlayer] = fieldPieceInventory[currentPlayer].filter(
      (pieceId) => pieceId !== selectedPieceId,
    );
    placementsMade += 1;
    pendingAnchor = null;
    orientationChosen = false;
    selectedPieceId = null;
    pieceRotation = 0;

    if (placementsMade === totalPieces) {
      beginStartingPlacement();
      render();
      return;
    }

    currentPlayer = currentPlayer === 1 ? 2 : 1;
    selectedPieceId = fieldPieceInventory[currentPlayer][0] ?? null;
    statusMessage.textContent = `Player ${currentPlayer}: place a field piece.`;
    moveHint.innerHTML = '<span class="hint-icon" aria-hidden="true">↗</span><span>Choose a location around the field, then select a valid orientation.</span>';
    render();
  }

  function cancelFieldPlacement() {
    if (phase !== "placement" || !pendingAnchor) return;
    pendingAnchor = null;
    orientationChosen = false;
    statusMessage.textContent = "Choose another field location.";
    render();
  }

  function getOuterEdgeKeys() {
    const fieldCells = [...cells.values()];
    const minQ = Math.min(...fieldCells.map(({ q }) => q));
    const maxQ = Math.max(...fieldCells.map(({ q }) => q));
    const minR = Math.min(...fieldCells.map(({ r }) => r));
    const maxR = Math.max(...fieldCells.map(({ r }) => r));
    const outside = new Set();
    const queue = [];
    const addOutside = (q, r) => {
      if (q < minQ - 1 || q > maxQ + 1 || r < minR - 1 || r > maxR + 1) return;
      const key = keyOf(q, r);
      if (!cells.has(key) && !outside.has(key)) {
        outside.add(key);
        queue.push({ q, r });
      }
    };

    for (let q = minQ - 1; q <= maxQ + 1; q += 1) {
      addOutside(q, minR - 1);
      addOutside(q, maxR + 1);
    }
    for (let r = minR; r <= maxR; r += 1) {
      addOutside(minQ - 1, r);
      addOutside(maxQ + 1, r);
    }
    for (let index = 0; index < queue.length; index += 1) {
      const { q, r } = queue[index];
      for (const [dq, dr] of directions) addOutside(q + dq, r + dr);
    }

    return new Set(fieldCells
      .filter(({ q, r }) => directions.some(([dq, dr]) => outside.has(keyOf(q + dq, r + dr))))
      .map(({ q, r }) => keyOf(q, r)));
  }

  function beginStartingPlacement() {
    phase = "starting";
    currentPlayer = 1;
    pendingStartingKey = null;
    statusMessage.textContent = `Player 1: choose an outer-edge tile for your ${sheepPerPlayer}-sheep starting pile.`;
    moveHint.innerHTML = '<span class="hint-icon" aria-hidden="true">↗</span><span>Choose an unoccupied tile highlighted along the meadow edge.</span>';
  }

  function selectStartingTile(key) {
    if (phase !== "starting") return;
    const cell = cells.get(key);
    if (!cell || cell.player !== null || !getOuterEdgeKeys().has(key)) {
      statusMessage.textContent = "Choose one of the highlighted unoccupied outer-edge tiles.";
      render();
      return;
    }

    pendingStartingKey = key;
    statusMessage.textContent = `Player ${currentPlayer}: confirm this starting location.`;
    render();
  }

  function confirmStartingPlacement() {
    if (phase !== "starting" || !pendingStartingKey) return;
    const cell = cells.get(pendingStartingKey);
    if (!cell || cell.player !== null || !getOuterEdgeKeys().has(pendingStartingKey)) {
      pendingStartingKey = null;
      statusMessage.textContent = "That starting location is no longer available. Choose another tile.";
      render();
      return;
    }

    cell.player = currentPlayer;
    cell.sheep = sheepPerPlayer;
    pendingStartingKey = null;
    if (currentPlayer === 1) {
      currentPlayer = 2;
      statusMessage.textContent = `Player 2: choose an outer-edge tile for your ${sheepPerPlayer}-sheep starting pile.`;
    } else {
      phase = "playing";
      currentPlayer = 1;
      turnCount = 1;
      statusMessage.textContent = "Both starting piles are placed. Player 1, choose a flock to move.";
      moveHint.innerHTML = '<span class="hint-icon" aria-hidden="true">↗</span><span>Select a flock with at least 2 sheep.</span>';
    }
    render();
  }

  function getMoveOptions(originKey) {
    const origin = cells.get(originKey);
    const found = new Set();
    if (!origin || origin.sheep < 2) return { targets: found };
    for (const [dq, dr] of directions) {
      let q = origin.q + dq;
      let r = origin.r + dr;
      let lastOpenKey = null;
      while (cells.has(keyOf(q, r))) {
        const key = keyOf(q, r);
        if (cells.get(key).player !== null) break;
        lastOpenKey = key;
        q += dq;
        r += dr;
      }
      if (lastOpenKey) found.add(lastOpenKey);
    }
    return { targets: found };
  }

  function getPathToTarget(originKey, targetKey) {
    const origin = cells.get(originKey);
    const path = new Set();
    if (!origin) return path;
    for (const [dq, dr] of directions) {
      let q = origin.q + dq;
      let r = origin.r + dr;
      const directionPath = new Set();
      while (cells.has(keyOf(q, r))) {
        const key = keyOf(q, r);
        if (key === targetKey) return directionPath;
        if (cells.get(key).player !== null) break;
        directionPath.add(key);
        q += dq;
        r += dr;
      }
    }
    return path;
  }

  function playerCanMove(player) {
    for (const [key, cell] of cells) {
      if (cell.player === player && getMoveOptions(key).targets.size > 0) return true;
    }
    return false;
  }

  function handleCellClick(key) {
    if (phase === "placement") {
      handlePlacementClick(key);
      return;
    }
    if (phase === "starting") {
      selectStartingTile(key);
      return;
    }
    if (gameOver) return;
    const cell = cells.get(key);
    if (!cell) return;
    if (pendingDestinationKey) {
      if (key === selectedKey) {
        if (pendingMovedSheep > 1) {
          pendingMovedSheep -= 1;
          statusMessage.textContent = `Keeping ${cells.get(selectedKey).sheep - pendingMovedSheep} sheep at the source.`;
        } else {
          statusMessage.textContent = "At least 1 sheep must move to the target.";
        }
        render();
        return;
      }
      if (key === pendingDestinationKey) {
        const source = cells.get(selectedKey);
        const stayingSheep = source.sheep - pendingMovedSheep;
        if (stayingSheep > 1) {
          pendingMovedSheep += 1;
          statusMessage.textContent = `Moving ${pendingMovedSheep} sheep to the target.`;
        } else {
          statusMessage.textContent = "At least 1 sheep must stay at the source.";
        }
        render();
        return;
      }
      if (targets.has(key)) {
        pendingDestinationKey = key;
        pendingMovedSheep = cells.get(selectedKey).sheep - 1;
        pathCells = getPathToTarget(selectedKey, key);
        statusMessage.textContent = `Moving ${pendingMovedSheep} sheep to the new target.`;
        render();
        return;
      }
      if (cell.player === currentPlayer) {
        pendingDestinationKey = null;
        pendingMovedSheep = 0;
        selectedKey = null;
        targets = new Set();
        pathCells = new Set();
      }
    }
    if (selectedKey && targets.has(key)) {
      pendingDestinationKey = key;
      pendingMovedSheep = cells.get(selectedKey).sheep - 1;
      pathCells = getPathToTarget(selectedKey, key);
      statusMessage.textContent = `Moving ${pendingMovedSheep} sheep to the target. Tap either highlighted flock to adjust.`;
      moveHint.innerHTML = '<span class="hint-icon" aria-hidden="true">+</span><span>Tap the source to keep 1 more, or the target to move 1 more.</span>';
      render();
      return;
    }
    if (cell.player === currentPlayer) {
      if (cell.sheep < 2) {
        selectedKey = null;
        targets = new Set();
        pathCells = new Set();
        statusMessage.textContent = "This flock needs at least 2 sheep to split.";
        moveHint.innerHTML = '<span class="hint-icon" aria-hidden="true">!</span><span>Choose a larger flock to make a move.</span>';
      } else {
        selectedKey = key;
        const options = getMoveOptions(key);
        targets = options.targets;
        pathCells = new Set();
        pendingDestinationKey = null;
        pendingMovedSheep = 0;
        statusMessage.textContent = targets.size
          ? "Choose a highlighted tile at the end of an open path."
          : "This flock is blocked in every direction.";
        moveHint.innerHTML = targets.size
          ? '<span class="hint-icon" aria-hidden="true">↗</span><span>Move to the furthest open tile in that direction.</span>'
          : '<span class="hint-icon" aria-hidden="true">!</span><span>Try another flock with an open path.</span>';
      }
      render();
      return;
    }
    if (cell.player !== null) {
      statusMessage.textContent = "That flock belongs to your rival.";
      return;
    }
    statusMessage.textContent = selectedKey
      ? "Choose a darker endpoint tile; the lighter tiles show the path."
      : "Choose one of your flocks to begin.";
  }

  function confirmMove() {
    if (!selectedKey || !pendingDestinationKey || gameOver || phase !== "playing") return;
    const source = cells.get(selectedKey);
    const destination = cells.get(pendingDestinationKey);
    const movedSheep = pendingMovedSheep;
    source.sheep -= movedSheep;
    destination.player = currentPlayer;
    destination.sheep = movedSheep;
    selectedKey = null;
    targets = new Set();
    pathCells = new Set();
    pendingDestinationKey = null;
    pendingMovedSheep = 0;
    const mover = currentPlayer;
    turnCount += 1;
    const opponent = mover === 1 ? 2 : 1;
    if (playerCanMove(opponent)) {
      currentPlayer = opponent;
      statusMessage.textContent = `Player ${mover} moved ${movedSheep} sheep. Player ${opponent}, you're up.`;
      moveHint.innerHTML = '<span class="hint-icon" aria-hidden="true">↗</span><span>Select one of your flocks to move.</span>';
    } else if (playerCanMove(mover)) {
      const scores = getScores();
      if (scores[mover].tiles > scores[opponent].tiles) {
        finishGame();
      } else {
        currentPlayer = mover;
        statusMessage.textContent = `Player ${opponent} is blocked. Player ${mover} gets another turn.`;
        moveHint.innerHTML = '<span class="hint-icon" aria-hidden="true">↻</span><span>Your rival has no open moves.</span>';
      }
    } else {
      finishGame();
    }
    render();
  }

  function finishGame() {
    const scores = getScores();
    gameOver = true;
    const winner = scores[1].tiles === scores[2].tiles
      ? (scores[1].sheep === scores[2].sheep ? 0 : scores[1].sheep > scores[2].sheep ? 1 : 2)
      : scores[1].tiles > scores[2].tiles ? 1 : 2;
    statusMessage.textContent = winner
      ? `Player ${winner} wins the meadow!`
      : "A perfect tie! The meadow is shared.";
    moveHint.innerHTML = '<span class="hint-icon" aria-hidden="true">★</span><span>Start a new game to play again.</span>';
  }

  function getScores() {
    const scores = {
      1: { tiles: 0, sheep: 0 },
      2: { tiles: 0, sheep: 0 },
    };
    cells.forEach((cell) => {
      if (cell.player !== null) {
        scores[cell.player].tiles += 1;
        scores[cell.player].sheep += cell.sheep;
      }
    });
    return scores;
  }

  function renderZoomControls() {
    zoomOutButton.disabled = boardZoom <= minBoardZoom;
    zoomInButton.disabled = boardZoom >= maxBoardZoom;
    zoomResetButton.disabled = boardZoom === 1;
    zoomResetButton.textContent = `${Math.round(boardZoom * 100)}%`;
    zoomResetButton.setAttribute("aria-label", `Reset board zoom, currently ${Math.round(boardZoom * 100)} percent`);
  }

  function clampBoardZoom(zoom) {
    return Math.min(maxBoardZoom, Math.max(minBoardZoom, Math.round(zoom * 100) / 100));
  }

  function setBoardZoom(zoom) {
    boardZoom = clampBoardZoom(zoom);
    renderZoomControls();
    renderBoard();
  }

  function getTouchDistance(first, second) {
    return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
  }

  function handlePinchStart(event) {
    if (event.touches.length !== 2) return;
    event.preventDefault();
    const [first, second] = event.touches;
    const distance = getTouchDistance(first, second);
    if (distance === 0) return;
    const boardBounds = boardElement.getBoundingClientRect();
    pinchState = {
      distance,
      zoom: boardZoom,
      nextZoom: boardZoom,
      originX: (first.clientX + second.clientX) / 2 - boardBounds.left,
      originY: (first.clientY + second.clientY) / 2 - boardBounds.top,
    };
  }

  function handlePinchMove(event) {
    if (!pinchState || event.touches.length !== 2) return;
    event.preventDefault();
    const nextZoom = clampBoardZoom(
      pinchState.zoom * getTouchDistance(event.touches[0], event.touches[1]) / pinchState.distance,
    );
    pinchState.nextZoom = nextZoom;
    boardElement.style.transformOrigin = `${pinchState.originX}px ${pinchState.originY}px`;
    boardElement.style.transform = `scale(${nextZoom / pinchState.zoom})`;
    suppressBoardClickUntil = performance.now() + 500;
  }

  function handlePinchEnd(event) {
    if (!pinchState || event.touches.length >= 2) return;
    const nextZoom = pinchState.nextZoom;
    pinchState = null;
    if (nextZoom !== boardZoom) setBoardZoom(nextZoom);
  }

  function handleBoardWheel(event) {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const nextZoom = clampBoardZoom(boardZoom * Math.exp(-event.deltaY * 0.002));
    if (nextZoom === boardZoom) return;

    const boardBounds = boardElement.getBoundingClientRect();
    const pointX = event.clientX - boardBounds.left;
    const oldZoom = boardZoom;
    setBoardZoom(nextZoom);
    const newBoardBounds = boardElement.getBoundingClientRect();
    boardWrap.scrollLeft += newBoardBounds.left + pointX * (nextZoom / oldZoom) - event.clientX;
  }

  function renderPlacementControls() {
    const availablePieces = fieldPieceInventory[currentPlayer];
    pieceTray.replaceChildren();
    for (let pieceId = 1; pieceId <= piecesPerPlayer; pieceId += 1) {
      const button = document.createElement("button");
      const available = availablePieces.includes(pieceId);
      button.type = "button";
      button.className = "field-piece-choice";
      button.textContent = `Piece ${pieceId}`;
      button.disabled = !available;
      button.setAttribute("aria-label", `Field piece ${pieceId}, 4 hexes${available ? "" : ", already placed"}`);
      button.setAttribute("aria-pressed", String(selectedPieceId === pieceId));
      if (selectedPieceId === pieceId) button.classList.add("is-active");
      button.addEventListener("click", () => selectFieldPiece(pieceId));
      pieceTray.append(button);
    }
    pieceCounts.textContent = `P1 ${fieldPieceInventory[1].length} · P2 ${fieldPieceInventory[2].length} left`;
    const availableOrientations = pendingAnchor ? getAvailableOrientations(pendingAnchor) : [];
    orientationPicker.hidden = !pendingAnchor;
    orientationOptions.replaceChildren();
    for (const rotation of availableOrientations) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "orientation-choice";
      button.classList.toggle("is-active", orientationChosen && pieceRotation === rotation);
      button.setAttribute("aria-label", `Choose orientation ${rotation + 1} of 6`);
      button.setAttribute("aria-pressed", String(orientationChosen && pieceRotation === rotation));
      button.title = `Orientation ${rotation + 1}`;

      const icon = document.createElement("span");
      icon.className = "orientation-icon";
      icon.setAttribute("aria-hidden", "true");
      const shape = getPieceShape(rotation);
      const projectedShape = shape.map(({ q, r }) => ({ x: q + r / 2, r }));
      const minX = Math.min(...projectedShape.map(({ x }) => x));
      const maxX = Math.max(...projectedShape.map(({ x }) => x));
      const minR = Math.min(...projectedShape.map(({ r }) => r));
      const maxR = Math.max(...projectedShape.map(({ r }) => r));
      const scale = 4.5;
      const hexWidth = 7;
      const hexHeight = 8.1;
      const rowStep = scale * Math.sqrt(3) / 2;
      icon.style.width = `${hexWidth + (maxX - minX) * scale + 4}px`;
      icon.style.height = `${hexHeight + (maxR - minR) * rowStep + 4}px`;
      for (const { x, r } of projectedShape) {
        const hex = document.createElement("span");
        hex.className = "orientation-icon-hex";
        hex.style.left = `${2 + hexWidth / 2 + (x - minX) * scale}px`;
        hex.style.top = `${2 + hexHeight / 2 + (r - minR) * rowStep}px`;
        icon.append(hex);
      }

      const number = document.createElement("span");
      number.className = "orientation-number";
      number.textContent = String(rotation + 1);
      button.append(icon, number);
      button.addEventListener("click", () => selectPieceOrientation(rotation));
      orientationOptions.append(button);
    }
    confirmPlacementButton.disabled = !pendingAnchor || !orientationChosen || availableOrientations.length === 0;
    cancelPlacementButton.hidden = !pendingAnchor;
    placementHelp.textContent = pendingAnchor
      ? orientationChosen
        ? `${availableOrientations.length} orientation${availableOrientations.length === 1 ? "" : "s"} fit here. The default is selected; choose another or confirm.`
        : `${availableOrientations.length} orientation${availableOrientations.length === 1 ? "" : "s"} fit here. Choose one to place it.`
      : "Choose a field location to see the orientations that fit there.";
  }

  function renderBoard() {
    boardElement.replaceChildren();
    boardElement.style.removeProperty("--hex-w");
    boardElement.style.removeProperty("transform");
    boardElement.style.removeProperty("transform-origin");
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;width:var(--hex-w);height:0;visibility:hidden;pointer-events:none;";
    boardElement.append(probe);
    const preferredTileWidth = probe.getBoundingClientRect().width || 48;
    probe.remove();

    placementAnchors = new Map();
    const display = new Map();
    const outerEdgeKeys = phase === "starting" ? getOuterEdgeKeys() : new Set();
    cells.forEach((cell, key) => display.set(key, { type: "field", cell }));
    if (phase === "placement" && !pendingAnchor && selectedPieceId !== null) {
      for (const anchor of getValidAnchors()) {
        const key = keyOf(anchor.q, anchor.r);
        placementAnchors.set(key, anchor);
        if (!display.has(key)) display.set(key, { type: "anchor", anchor });
      }
    }
    if (phase === "placement" && pendingAnchor && selectedPieceId !== null) {
      for (const offset of getPieceShape()) {
        const q = pendingAnchor.q + offset.q;
        const r = pendingAnchor.r + offset.r;
        display.set(keyOf(q, r), { type: "ghost", q, r });
      }
    }

    const coordinates = [...display.values()].map((item) => {
      if (item.type === "field") return item.cell;
      if (item.type === "anchor") return item.anchor;
      return item;
    });
    if (coordinates.length === 0) return;
    const minX = Math.min(...coordinates.map(({ q, r }) => q + r / 2));
    const maxX = Math.max(...coordinates.map(({ q, r }) => q + r / 2));
    const minR = Math.min(...coordinates.map(({ r }) => r));
    const maxR = Math.max(...coordinates.map(({ r }) => r));
    const columns = maxX - minX + 1;
    const tileWidth = preferredTileWidth * boardZoom;
    const tileHeight = tileWidth * (2 / Math.sqrt(3));
    const rowStep = tileHeight * .75;
    const boardWidth = columns * tileWidth;
    const boardHeight = (maxR - minR) * rowStep + tileHeight;
    boardElement.style.setProperty("--hex-w", `${tileWidth}px`);
    boardElement.style.width = `${boardWidth}px`;
    boardElement.style.height = `${boardHeight}px`;
    boardWrap.style.minHeight = "";
    const baseMinHeight = Number.parseFloat(getComputedStyle(boardWrap).minHeight) || 396;
    if (boardHeight + 30 > baseMinHeight) boardWrap.style.minHeight = `${boardHeight + 30}px`;

    for (const [key, item] of display) {
      const button = document.createElement("button");
      const { q, r } = item.type === "field" ? item.cell : item.type === "anchor" ? item.anchor : item;
      button.type = "button";
      button.className = "hex";
      button.style.left = `${(q + r / 2 - minX) * tileWidth}px`;
      button.style.top = `${(r - minR) * rowStep}px`;

      if (item.type === "anchor") {
        button.classList.add("is-anchor");
        button.setAttribute("aria-label", `Placement marker at ${q}, ${r}`);
      } else if (item.type === "ghost") {
        button.classList.add("is-ghost");
        button.disabled = true;
        button.setAttribute("aria-label", `Preview field hex at ${q}, ${r}`);
      } else {
        const cell = item.cell;
        if (cell.player === null) button.classList.add(`field-player-${cell.fieldOwner}`);
        if (cell.player !== null) button.classList.add(`player-${cell.player}`);
        if (phase === "starting") {
          const canStartHere = cell.player === null && outerEdgeKeys.has(key);
          if (canStartHere) {
            button.classList.add("is-start-candidate");
            button.setAttribute("aria-pressed", String(key === pendingStartingKey));
            if (key === pendingStartingKey) button.classList.add("is-start-selected");
          } else {
            button.disabled = true;
          }
          if (cell.player !== null) {
            const flock = document.createElement("span");
            flock.className = "flock-mark";
            flock.setAttribute("aria-hidden", "true");
            const count = document.createElement("span");
            count.className = "sheep-count";
            count.textContent = cell.sheep;
            button.append(flock, count);
            button.setAttribute("aria-label", `Player ${cell.player} starting pile, ${cell.sheep} sheep, coordinates ${q}, ${r}`);
          } else {
            button.setAttribute("aria-label", canStartHere
              ? `${key === pendingStartingKey ? "Selected " : ""}outer-edge starting tile, coordinates ${q}, ${r}`
              : `Unavailable inner tile, coordinates ${q}, ${r}`);
          }
        } else if (phase === "playing") {
          const isPreviewSource = pendingDestinationKey && key === selectedKey;
          const isPreviewDestination = key === pendingDestinationKey;
          const visiblePlayer = isPreviewDestination ? currentPlayer : cell.player;
          const visibleSheep = isPreviewSource
            ? cell.sheep - pendingMovedSheep
            : isPreviewDestination ? pendingMovedSheep : cell.sheep;
          if (visiblePlayer !== null) {
            button.classList.add(`player-${visiblePlayer}`);
            const flock = document.createElement("span");
            flock.className = "flock-mark";
            flock.setAttribute("aria-hidden", "true");
            const count = document.createElement("span");
            count.className = "sheep-count";
            count.textContent = visibleSheep;
            button.append(flock, count);
          }
          if (key === selectedKey) button.classList.add("is-selected");
          if (pathCells.has(key) && !targets.has(key)) button.classList.add("is-path");
          if (targets.has(key)) button.classList.add("is-target");
          if (isPreviewSource || isPreviewDestination) button.classList.add("is-adjustable");
          if (isPreviewDestination) button.classList.add("is-pending-destination");
          button.disabled = pathCells.has(key) && !targets.has(key);
          button.setAttribute("aria-label", isPreviewSource
            ? `Player ${currentPlayer}, ${visibleSheep} sheep staying at source, click to keep one more`
            : isPreviewDestination
              ? `Player ${currentPlayer}, ${visibleSheep} sheep moving to target, click to move one more`
              : cell.player === null
                ? `Empty tile, coordinates ${q}, ${r}${targets.has(key) ? ", valid landing space" : pathCells.has(key) ? ", path only, cannot land here" : ""}`
                : `Player ${cell.player}, ${cell.sheep} sheep, coordinates ${q}, ${r}${key === selectedKey ? ", selected" : ""}`);
          button.setAttribute("aria-pressed", String(key === selectedKey));
        } else {
          button.setAttribute("aria-label", `Field hex placed by Player ${cell.fieldOwner}, coordinates ${q}, ${r}`);
        }
      }
      button.addEventListener("click", () => {
        if (performance.now() < suppressBoardClickUntil) return;
        handleCellClick(key);
      });
      display.set(key, { ...item, element: button });
      boardElement.append(button);
    }
  }

  function render() {
    const scores = getScores();
    document.querySelector("#p1-tiles").textContent = scores[1].tiles;
    document.querySelector("#p1-sheep").textContent = scores[1].sheep;
    document.querySelector("#p2-tiles").textContent = scores[2].tiles;
    document.querySelector("#p2-sheep").textContent = scores[2].sheep;
    turnTitle.textContent = gameOver ? "Game over" : `Player ${currentPlayer}`;
    turnNumber.textContent = phase === "placement"
      ? `PIECE ${placementsMade + 1} OF ${totalPieces}`
      : phase === "starting" ? `START ${currentPlayer} OF 2` : `TURN ${Math.max(1, turnCount)}`;
    activeDot.className = `player-dot ${currentPlayer === 1 ? "coral" : "blue"}`;
    document.querySelector(".turn-card-top .round-label").textContent = gameOver
      ? "FINAL RESULT"
      : phase === "placement" ? "FIELD SETUP" : phase === "starting" ? "START POSITIONS" : "YOUR TURN";
    boardSize.textContent = phase === "placement"
      ? `· ${cells.size} / ${piecesPerPlayer * 2 * basePieceShape.length} tiles`
      : `· ${cells.size} tiles`;
    renderZoomControls();
    placementControls.hidden = phase !== "placement";
    startingControls.hidden = phase !== "starting";
    startingTileLegend.hidden = phase !== "starting";
    moveControls.hidden = phase !== "playing";
    moveHint.hidden = phase !== "playing";
    scoreCard.hidden = phase !== "playing";
    placementRules.hidden = phase === "playing";
    movementRules.hidden = phase !== "playing";
    if (phase === "placement") {
      renderPlacementControls();
    } else if (phase === "starting") {
      startingHelp.textContent = pendingStartingKey
        ? `Confirm the highlighted tile for Player ${currentPlayer}'s ${sheepPerPlayer}-sheep pile.`
        : `Player ${currentPlayer}: select a highlighted tile for your ${sheepPerPlayer}-sheep pile.`;
      confirmStartingButton.disabled = !pendingStartingKey;
    } else {
      const selected = selectedKey ? cells.get(selectedKey) : null;
      if (selected && pendingDestinationKey) {
        sourcePreview.textContent = selected.sheep - pendingMovedSheep;
        destinationPreview.textContent = pendingMovedSheep;
        previewLabel.textContent = "Pending move";
        splitHelp.textContent = "Tap source to keep +1 sheep; tap target to move +1 sheep.";
      } else if (selected) {
        sourcePreview.textContent = selected.sheep;
        destinationPreview.textContent = "—";
        previewLabel.textContent = "Choose a destination";
        splitHelp.textContent = `${selected.sheep - 1} sheep will move by default.`;
      } else {
        sourcePreview.textContent = "—";
        destinationPreview.textContent = "—";
        previewLabel.textContent = "Choose a destination";
        splitHelp.textContent = "Choose a flock, then tap an open tile.";
      }
      confirmMoveButton.disabled = !pendingDestinationKey || gameOver;
    }
    renderBoard();
  }

  confirmPlacementButton.addEventListener("click", confirmFieldPlacement);
  cancelPlacementButton.addEventListener("click", cancelFieldPlacement);
  confirmStartingButton.addEventListener("click", confirmStartingPlacement);
  confirmMoveButton.addEventListener("click", confirmMove);
  zoomOutButton.addEventListener("click", () => setBoardZoom(boardZoom - boardZoomStep));
  zoomResetButton.addEventListener("click", () => setBoardZoom(1));
  zoomInButton.addEventListener("click", () => setBoardZoom(boardZoom + boardZoomStep));
  boardWrap.addEventListener("wheel", handleBoardWheel, { passive: false });
  boardWrap.addEventListener("touchstart", handlePinchStart, { passive: false });
  boardWrap.addEventListener("touchmove", handlePinchMove, { passive: false });
  boardWrap.addEventListener("touchend", handlePinchEnd);
  boardWrap.addEventListener("touchcancel", handlePinchEnd);
  document.querySelector("#restart-top").addEventListener("click", resetGame);
  document.querySelector("#restart-bottom").addEventListener("click", resetGame);
  window.addEventListener("resize", renderBoard);
  resetGame();
})();
