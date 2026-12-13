let canvas = document.getElementById("drawing-board");
let pen = canvas.getContext("2d");
let drawing = false;
let gamePhase = "lobby";
let hostCanStart = false;
let roundEndsAt = 0;
let pendingLines = [];
let canDraw = false;

let lastX = 0;
let lastY = 0;

function drawLine(x1, y1, x2, y2) {
  pen.beginPath();
  pen.moveTo(x1 * canvas.width, y1 * canvas.height);
  pen.lineTo(x2 * canvas.width, y2 * canvas.height);
  pen.stroke();
}

pen.lineWidth = 4;
pen.lineCap = "round";

canvas.onpointerdown = function (event) {
  if (!canDraw) {
    return;
  }

  drawing = true;
  canvas.setPointerCapture(event.pointerId);

  lastX = event.offsetX / canvas.clientWidth;
  lastY = event.offsetY / canvas.clientHeight;
};

canvas.onpointermove = function (event) {
  if (drawing == false) {
    return;
  }

  let x = event.offsetX / canvas.clientWidth;
  let y = event.offsetY / canvas.clientHeight;

  drawLine(lastX, lastY, x, y);

  if (socket.readyState == WebSocket.OPEN) {
    pendingLines.push({
      x1: lastX,
      y1: lastY,
      x2: x,
      y2: y,
      color: colorPicker.value,
      size: Number(sizeSlider.value) / canvas.width,
      erase: eraser.checked,
    });
  }

  lastX = x;
  lastY = y;
};

function stopDrawing() {
  drawing = false;
  sendDrawing();
}

canvas.onpointerup = stopDrawing;
canvas.onpointercancel = stopDrawing;

let clearButton = document.getElementById("clear-button");

clearButton.onclick = function () {
  if (!canDraw || socket.readyState !== WebSocket.OPEN) {
    return;
  }

  pendingLines = [];

  socket.send(
    JSON.stringify({
      type: "clear",
    }),
  );
};

let colorPicker = document.getElementById("pen-color");

colorPicker.oninput = function () {
  pen.strokeStyle = colorPicker.value;
};

let sizeSlider = document.getElementById("pen-size");

sizeSlider.oninput = function () {
  pen.lineWidth = Number(sizeSlider.value);
};

let eraser = document.getElementById("eraser");

eraser.onchange = function () {
  if (eraser.checked) {
    pen.globalCompositeOperation = "destination-out";
  } else {
    pen.globalCompositeOperation = "source-over";
  }
};

let saveButton = document.getElementById("save-button");

saveButton.onclick = function () {
  let link = document.createElement("a");

  link.download = "sketchguess.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
};

let connectionStatus = document.getElementById("connection-status");

let settings = new URLSearchParams(location.search);
let roomCode = settings.get("room") || "ABC";

let address = "ws://" + location.host + "/room/" + encodeURIComponent(roomCode);

if (location.protocol == "https:") {
  address = "wss://" + location.host + "/room/" + encodeURIComponent(roomCode);
}

let socket = new WebSocket(address);
let messages = document.getElementById("messages");

socket.onopen = function () {
  connectionStatus.textContent = "Connected to room " + roomCode;
};

socket.onmessage = function (event) {
  let data = JSON.parse(event.data);

  if (data.type == "your-word") {
    document.getElementById("game-status").textContent = "draw: " + data.word;

    setCanDraw(true);
  }

  if (data.type == "word-choices") {
    let choices = document.getElementById("word-choices");
    choices.textContent = "";

    for (let i = 0; i < data.words.length; i++) {
      let button = document.createElement("button");
      button.textContent = data.words[i];

      button.onclick = function() {
        if (socket.readyState !== WebSocket.OPEN) {
          return;
        }
        socket.send(JSON.stringify({
          type: "choose-word",
          index: i
        }));
      };
      choices.appendChild(button);
    }
  }

  if (data.type == "game-state") {
    gamePhase = data.phase;

    roundEndsAt = data.endsAt || 0;
    updateTimer();

    if (gamePhase !== "drawing") {
      setCanDraw(false);
    }

    let gameStatus = document.getElementById("game-status");

    if (gamePhase !== "choosing") {
      document.getElementById("word-choices").textContent = "";
    }

    if (gamePhase == "choosing") {
      gameStatus.textContent = "Round " + data.round + ": choosing a word";
    }

    if (gamePhase == "drawing") {
      gameStatus.textContent = "Round " + data.round + ":drawing";
    }

    if (gamePhase === "reveal") {
      if (data.endReason === "drawer-left") {
        gameStatus.textContent = "the drawer left.";
        if (data.word) {
          gameStatus.textContent += " The wors was " + data.word + ".";
        }
      } else {
        gameStatus.textContent = "time's up! the word was " + data.word;
      }
    }

    updateStartButton();
  }

  if (data.type == "room-role") {
    hostCanStart = data.canStart;
    updateStartButton();
  }

  if (data.type == "draw-batch") {
    for (let line of data.lines) {
      pen.save();

      pen.strokeStyle = line.color;
      pen.lineWidth = line.size * canvas.width;

      if (line.erase) {
        pen.globalCompositeOperation = "destination-out";
      } else {
        pen.globalCompositeOperation = "source-over";
      }

      drawLine(line.x1, line.y1, line.x2, line.y2);

      pen.restore();
    }
  }

  if (data.type == "clear") {
    drawing = false;

    pendingLines = [];

    pen.beginPath();
    pen.clearRect(0, 0, canvas.width, canvas.height);
  }

  if (data.type == "joined") {
    connectionStatus.textContent = "In room " + roomCode + " as " + data.name;
  }

  if (data.type == "player-count") {
    let playerCount = document.getElementById("player-count");

    playerCount.textContent = "players: " + data.count;

    let playerList = document.getElementById("player-list");
    playerList.textContent = "";

    for (let name of data.names) {
      let item = document.createElement("li");
      item.textContent = name;
      playerList.appendChild(item);
    }
  }

  if (data.type == "chat") {
    let message = document.createElement("li");
    message.textContent = data.name + ": " + data.text;
    messages.appendChild(message);
  }
};

socket.onclose = function () {
  connectionStatus.textContent = "Disconnected";
  document.getElementById("start-game").disabled = true;

  setCanDraw(false);
};

let messageInput = document.getElementById("message-input");
let sendButton = document.getElementById("send-message");
let nicknameInput = document.getElementById("nickname");

sendButton.onclick = function () {
  if (socket.readyState !== WebSocket.OPEN) {
    return;
  }

  let name = nicknameInput.value.trim();
  let text = messageInput.value.trim();

  if (name == "" || text == "") {
    return;
  }

  let message = {
    type: "chat",
    name: name,
    text: text,
  };

  socket.send(JSON.stringify(message));
  messageInput.value = "";
};

let roomInput = document.getElementById("room-code");
let joinButton = document.getElementById("join-room");

roomInput.value = roomCode;

joinButton.onclick = function () {
  let newCode = roomInput.value.trim().toUpperCase();

  if (newCode == "") {
    return;
  }
  location.search = "?room=" + encodeURIComponent(newCode);
};

let createButton = document.getElementById("create-room");

createButton.onclick = function () {
  let letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let code = "";

  for (let i = 0; i < 6; i++) {
    let randomNumber = Math.floor(Math.random() * letters.length);
    code = code + letters[randomNumber];
  }
  location.search = "?room=" + code;
};

messageInput.onkeydown = function (event) {
  if (event.key == "Enter") {
    sendButton.click();
  }
};

let nameButton = document.getElementById("set-name");

nameButton.onclick = function () {
  if (socket.readyState !== WebSocket.OPEN) {
    return;
  }

  let name = nicknameInput.value.trim();

  if (name == "") {
    return;
  }

  socket.send(
    JSON.stringify({
      type: "join",
      name: name,
    }),
  );
};

function sendDrawing() {
  if (socket.readyState !== WebSocket.OPEN) {
    pendingLines = [];
    return;
  }

  while (pendingLines.length > 0) {
    socket.send(
      JSON.stringify({
        type: "draw-batch",
        lines: pendingLines.splice(0, 100),
      }),
    );
  }
}

setInterval(sendDrawing, 50);

let startButton = document.getElementById("start-game");

startButton.onclick = function() {
  if (socket.readyState !== WebSocket.OPEN) {
    return;
  }

  socket.send(JSON.stringify({
    type: "start"
  }));
};

function setCanDraw(allowed) {
  canDraw = allowed;
  clearButton.disabled = !allowed;

  if (!allowed) {
    drawing = false;
    pendingLines = [];
  }
}

setCanDraw(false);

function updateTimer() {
  let timer = document.getElementById("round-timer");

  if (gamePhase !== "drawing" || !roundEndsAt) {
    timer.textContent = "";
    return;
  }

  let seconds = Math.max(0, Math.ceil((roundEndsAt - Date.now()) / 1000));
  timer.textContent = "time left:" + seconds + "s";
}

setInterval(updateTimer, 250);

function updateStartButton() {
  startButton.textContent = gamePhase === "reveal" ? "next round" : "start game";
  startButton.disabled = !hostCanStart || (gamePhase !== "lobby" && gamePhase !== "reveal");
}

let copyRoomButton = document.getElementById("copy-room-link");

copyRoomButton.onclick = async function () {
  let link = location.origin + location.pathname + "?room=" + encodeURIComponent(roomCode);

  try {
    await navigator.clipboard.writeText(link);
    copyRoomButton.textContent = "link copied";
    setTimeout(function () {
      copyRoomButton.textContent = "copy room link";
    }, 1500);
  } catch {
    window.prompt("copy this room link", link);
  }
};