import { DurableObject } from "cloudflare:workers";
import {
  createGame,
  startGame,
  startNextRound,
  chooseWord,
  scoreCorrectGuess,
  isCloseGuess,
  type GameState,
} from "./game";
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

    if (game.phase === "drawing" || game.phase === "reveal") {
      let storage = this.ctx.storage.kv;
      let batchCount = storage.get<number>("board-count") || 0;

      for (let i = 0; i < batchCount; i++) {
        let batch = storage.get<string>("board:" + i);

        if (batch !== undefined) {
          server.send(batch);
        }
      }
    }

    await this.sendPlayerCount();

    server.send(
      JSON.stringify({
        type: "game-state",
        phase: game.phase,
        round: game.round,
        endsAt: game.endsAt,
        word: game.phase === "reveal" ? game.word : undefined,
        endReason: game.endReason,
      }),
    );

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  async sendPlayerCount() {
    let game = await this.ctx.storage.get<GameState>("game");
    let scores = game?.scores || {};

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
        let points = scores[info.id] || 0;
        names.push(name + " (" + points + " pts)");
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
        game.endsAt === undefined ||
        Date.now() >= game.endsAt ||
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

      let game = await this.ctx.storage.get<GameState>("game");

      if (!game) {
        game = createGame();
      }

      let players = this.ctx.getWebSockets().filter(function (player) {
        return (
          player.readyState == WebSocket.OPEN &&
          typeof player.deserializeAttachment()?.id === "string"
        );
      });

      let playerIds = players.map(function (player) {
        return player.deserializeAttachment().id;
      });
      playerIds.sort();

      let choices = getWordChoices();
      let nextGame =
        game.phase === "reveal"
          ? startNextRound(game, playerIds, choices)
          : startGame(game, playerIds.length, info.id, choices);

      if (nextGame === game) {
        return;
      }

      this.clearBoardHistory();

      await this.ctx.storage.put("game", nextGame);

      let update = JSON.stringify({
        type: "game-state",
        phase: nextGame.phase,
        round: nextGame.round,
      });

      for (let player of this.ctx.getWebSockets()) {
        if (player.readyState !== WebSocket.OPEN) {
          continue;
        }

        player.send(JSON.stringify({ type: "clear" }));
        player.send(update);

        let playerInfo = player.deserializeAttachment();

        if (playerInfo?.id === nextGame.drawerId) {
          player.send(
            JSON.stringify({
              type: "word-choices",
              words: nextGame.choices,
            }),
          );
        }
      }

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

      let nextGame = chooseWord(game, info.id, data.index, Date.now());

      if (nextGame === game || nextGame.endsAt === undefined) {
        return;
      }

      await Promise.all([
        this.ctx.storage.put("game", nextGame),
        this.ctx.storage.setAlarm(nextGame.endsAt),
      ]);

      let update = JSON.stringify({
        type: "game-state",
        phase: nextGame.phase,
        round: nextGame.round,
        endsAt: nextGame.endsAt,
      });

      for (let player of this.ctx.getWebSockets()) {
        if (player.readyState == WebSocket.OPEN) {
          player.send(update);
        }
      }

      socket.send(
        JSON.stringify({
          type: "your-word",
          word: nextGame.word,
        }),
      );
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

      let storage = this.ctx.storage.kv;
      let batchCount = storage.get<number>("board-count") || 0;

      storage.put("board:" + batchCount, message);
      storage.put("board-count", batchCount + 1);

      for (let player of this.ctx.getWebSockets()) {
        if (player !== socket && player.readyState == WebSocket.OPEN) {
          player.send(message);
        }
      }
      return;
    }

    if (data.type == "clear") {
      this.clearBoardHistory();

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

      await this.sendPlayerCount();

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

      let game = await this.ctx.storage.get<GameState>("game");

      if (
        game &&
        game.phase === "drawing" &&
        game.word &&
        text.toLowerCase() === game.word.toLowerCase()
      ) {
        if (typeof info.id !== "string") {
          return;
        }

        let result = scoreCorrectGuess(game, info.id, Date.now());

        if (!result) {
          return;
        }

        await this.ctx.storage.put("game", result.game);
        await this.sendPlayerCount();
        text = "guessed it! (+" + result.points + " points)";
      } else if (
        game?.phase === "drawing" &&
        game.word &&
        game.endsAt !== undefined &&
        Date.now() < game.endsAt &&
        info.id !== game.drawerId &&
        !game.guessedIds?.includes(info.id) &&
        isCloseGuess(text, game.word)
      ) {
        socket.send(JSON.stringify({
          type: "chat",
          name: "SketchGuess",
          text: "So close!",
        }));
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

  clearBoardHistory() {
    let storage = this.ctx.storage.kv;
    let batchCount = storage.get<number>("board-count") || 0;

    for (let i = 0; i < batchCount; i++) {
      storage.delete("board:" + i);
    }
    storage.delete("board-count");
  }

  async alarm() {
    let game = await this.ctx.storage.get<GameState>("game");

    if (
      !game ||
      game.phase !== "drawing" ||
      game.endsAt === undefined ||
      Date.now() < game.endsAt
    ) {
      return;
    }

    await this.revealRound(game);
  }

  async revealRound(game: GameState, drawerLeft = false) {
    game.phase = "reveal";

    if (drawerLeft) {
      game.endReason = "drawer-left";
    }

    await this.ctx.storage.put("game", game);

    let update = JSON.stringify({
      type: "game-state",
      phase: game.phase,
      round: game.round,
      word: game.word,
      endReason: game.endReason,
    });

    for (let player of this.ctx.getWebSockets()) {
      if (player.readyState === WebSocket.OPEN) {
        player.send(update);
      }
    }
  }

  async webSocketClose(socket: WebSocket, code: number) {
    let info = socket.deserializeAttachment();

    if (code !== 1006) {
      socket.close();
    }

    let game = await this.ctx.storage.get<GameState>("game");

    if (
      game &&
      info?.id === game.drawerId &&
      (game.phase === "choosing" || game.phase === "drawing")
    ) {
      await this.revealRound(game, true);
    }

    await this.sendPlayerCount();
  }
}
