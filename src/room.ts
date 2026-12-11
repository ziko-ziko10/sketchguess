import { DurableObject } from "cloudflare:workers";
import { createGame, startGame, chooseWord, type GameState } from "./game";
import { getWordChoices } from "./words";

export class Room extends DurableObject {
  async fetch(request: Request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("game room reached!!");
    }

    let game = await this.ctx.storage.get<GameState>("game");

    if (!game) {
      game = createGame();
    }

    let pair = new WebSocketPair();
    let client = pair[0];
    let server = pair[1];

    this.ctx.acceptWebSocket(server);
    this.sendPlayerCount();

    server.send(
      JSON.stringify({
        type: "game-state",
        phase: game.phase,
        round: game.round,
      }),
    );

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  sendPlayerCount() {
    let players = this.ctx.getWebSockets().filter(function (player) {
      return player.readyState == WebSocket.OPEN;
    });

    let host = players.find(function (player) {
      let info = player.deserializeAttachment();
      return info && info.isHost == true;
    });

    if (!host) {
      host = players.find(function (player) {
        return player.deserializeAttachment();
      });

      if (host) {
        let info = host.deserializeAttachment();
        info.isHost = true;
        host.serializeAttachment(info);
      }
    }

    let names = [];

    for (let player of players) {
      let info = player.deserializeAttachment();

      if (info) {
        let name = info.name;

        if (player === host) {
          name = name + " (host)";
        }
        names.push(name);
      }
    }

    let message = JSON.stringify({
      type: "player-count",
      count: players.length,
      names: names,
    });

    for (let player of players) {
      player.send(message);

      player.send(
        JSON.stringify({
          type: "room-role",
          canStart: player === host && names.length >= 2,
        }),
      );
    }
  }

  isValidLine(data: any) {
    if (data === null || typeof data !== "object") {
      return false;
    }

    let coordinates = [data.x1, data.y1, data.x2, data.y2];

    let validCoordinates = coordinates.every(function (value) {
      return typeof value === "number" && Number.isFinite(value);
    });

    if (!validCoordinates) {
      return false;
    }

    if (!Number.isFinite(data.size) || data.size <= 0 || data.size > 0.1) {
      return false;
    }

    return (
      typeof data.color === "string" &&
      /^#[0-9a-f]{6}$/i.test(data.color) &&
      typeof data.erase === "boolean"
    );
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    if (typeof message !== "string") {
      return;
    }

    let data;

    try {
      data = JSON.parse(message);
    } catch {
      return;
    }

    if (data === null || typeof data !== "object") {
      return;
    }

    if (data.type == "draw-batch" || data.type == "clear") {
      let info = socket.deserializeAttachment();
      let game = await this.ctx.storage.get<GameState>("game");

      if (
        !info ||
        typeof info.id !== "string" ||
        !game ||
        game.phase !== "drawing" ||
        info.id !== game.drawerId
      ) {
        return;
      }
    }

    if (data.type == "start") {
      let info = socket.deserializeAttachment();

      if (!info || info.isHost !== true) {
        return;
      }

      let players = this.ctx.getWebSockets().filter(function (player) {
        return (
          player.readyState == WebSocket.OPEN &&
          player.deserializeAttachment() !== null
        );
      });

      let game = await this.ctx.storage.get<GameState>("game");

      if (!game) {
        game = createGame();
      }

      let nextGame = startGame(game, players.length, info.id, getWordChoices());

      if (nextGame === game) {
        return;
      }

      await this.ctx.storage.put("game", nextGame);

      let update = JSON.stringify({
        type: "game-state",
        phase: nextGame.phase,
        round: nextGame.round,
      });

      for (let player of this.ctx.getWebSockets()) {
        if (player.readyState == WebSocket.OPEN) {
          player.send(update);
        }
      }

      socket.send(JSON.stringify({
        type: "word-choices",
        words: nextGame.choices
      }));

      return;
    }

    if (data.type == "choose-word") {
      let info = socket.deserializeAttachment();

      if (!info || typeof info.id !== "string") {
        return;
      }

      let game = await this.ctx.storage.get<GameState>("game");

      if (!game) {
        return;
      }

      let nextGame = chooseWord(game, info.id, data.index);

      if (nextGame === game) {
        return;
      }

      await this.ctx.storage.put("game", nextGame);

      let update = JSON.stringify({
        type: "game-state",
        phase: nextGame.phase,
        round: nextGame.round
      });

      for (let player of this.ctx.getWebSockets()) {
        if (player.readyState == WebSocket.OPEN) {
          player.send(update);
        }
      }

      socket.send(JSON.stringify({
        type: "your-word",
        word: nextGame.word
      }));
      return;
    }

    if (data.type == "draw-batch") {
      if (
        !Array.isArray(data.lines) ||
        data.lines.length == 0 ||
        data.lines.length > 100
      ) {
        return;
      }

      for (let line of data.lines) {
        if (!this.isValidLine(line)) {
          return;
        }
      }

      for (let player of this.ctx.getWebSockets()) {
        if (player !== socket && player.readyState == WebSocket.OPEN) {
          player.send(message);
        }
      }
      return;
    }

    if (data.type == "clear") {
      let message = JSON.stringify({
        type: "clear",
      });

      for (let player of this.ctx.getWebSockets()) {
        if (player.readyState == WebSocket.OPEN) {
          player.send(message);
        }
      }
      return;
    }

    if (data.type == "join") {
      if (typeof data.name !== "string") {
        return;
      }

      let name = data.name.trim().slice(0, 20);

      if (name == "") {
        return;
      }

      let info = socket.deserializeAttachment() || {};

      if (!info.id) {
        info.id = crypto.randomUUID();
      }

      info.name = name;
      socket.serializeAttachment(info);

      this.sendPlayerCount();

      socket.send(
        JSON.stringify({
          type: "joined",
          name: name,
        }),
      );

      return;
    }

    if (data.type == "chat") {
      let info = socket.deserializeAttachment();
      if (!info || typeof data.text !== "string") {
        return;
      }

      let text = data.text.trim().slice(0, 200);

      if (text == "") {
        return;
      }

      let message = JSON.stringify({
        type: "chat",
        name: info.name,
        text: text,
      });

      let players = this.ctx.getWebSockets();

      for (let player of players) {
        if (player.readyState == WebSocket.OPEN) {
          player.send(message);
        }
      }
    }
  }

  webSocketClose(socket: WebSocket, code: number) {
    if (code !== 1006) {
      socket.close();
    }
    this.sendPlayerCount();
  }
}
