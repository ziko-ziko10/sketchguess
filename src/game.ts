export type GameState = {
  phase: "lobby" | "choosing" | "drawing" | "reveal";
  round: number;
  drawerId: string | null;
  choices: string[];
  word?: string;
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
    index: number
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
        word: game.choices[index],
        choices: []
    };
}