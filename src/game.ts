export type GameState = {
  phase: "lobby" | "choosing" | "drawing" | "reveal";
  round: number;
  drawerId: string | null;
  choices: string[];
  word?: string;
  endsAt?: number;
  scores?: Record<string, number>;
  guessedIds?: string[];
  endReason?: "drawer-left";
};

export function createGame(): GameState {
  return {
    phase: "lobby",
    round: 0,
    drawerId: null,
    choices: [],
  };
}

export function startGame(
  game: GameState,
  playerCount: number,
  drawerId: string,
  choices: string[],
): GameState {
  if (
    game.phase !== "lobby" ||
    playerCount < 2 ||
    !drawerId ||
    choices.length !== 3
  ) {
    return game;
  }

  return {
    phase: "choosing",
    round: 1,
    drawerId: drawerId,
    choices: choices.slice()
  };
}

export function chooseWord(
    game: GameState,
    playerId: string,
    index: number,
    now: number
): GameState {
    if (
        game.phase !== "choosing" ||
        game.drawerId !== playerId ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= game.choices.length
    ) {
        return game;
    }

    return {
        ...game,
        phase: "drawing",
        endsAt: now + 75_000,
        word: game.choices[index],
        choices: []
    };
}

export function scoreCorrectGuess(game: GameState, playerId: string, now: number) {
  let drawerId = game.drawerId;
  let guessedIds = game.guessedIds || [];

  if (
    game.phase !== "drawing" ||
    !drawerId ||
    playerId === drawerId ||
    game.endsAt === undefined ||
    now >= game.endsAt ||
    guessedIds.includes(playerId)
  ) {
    return null;
  }

  let points = Math.ceil((game.endsAt - now) / 1000);
  let scores = { ...game.scores };

  scores[playerId] = (scores[playerId] || 0) + points;
  scores[drawerId] = (scores[drawerId] || 0) + 10;

  return {
    points: points,
    game: {
      ...game,
      scores: scores,
      guessedIds: [...guessedIds, playerId],
    },
  };
}

export function startNextRound(
  game: GameState,
  playerIds: string[],
  choices: string[],
): GameState {
  if (game.phase !== "reveal" || playerIds.length < 2 || choices.length !== 3) {
    return game;
  }

  let previousIndex = game.drawerId ? playerIds.indexOf(game.drawerId) : -1;
  let nextIndex = (previousIndex + 1) % playerIds.length;

  return {
    phase: "choosing",
    round: game.round + 1,
    drawerId: playerIds[nextIndex],
    choices: choices.slice(),
    scores: game.scores,
  };
}

export function isCloseGuess(guess: string, word: string) {
  let shorter = guess.toLowerCase();
  let longer = word.toLowerCase();

  if (shorter === longer) {
    return false;
  }

  if (shorter.length > longer.length) {
    [shorter, longer] = [longer, shorter];
  }

  if (longer.length - shorter.length > 1) {
    return false;
  }

  let i = 0;
  while (i < shorter.length && shorter[i] === longer[i]) {
    i++;
  }

  if (shorter.length === longer.length) {
    return shorter.slice(i + 1) === longer.slice(i + 1);
  }

  return shorter.slice(i) === longer.slice(i + 1);
}