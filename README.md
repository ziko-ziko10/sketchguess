# SketchGuess

I built SketchGuess for Hack Club Embassy. It's a multiplayer drawing and guessing game you can play with a mouse or touchscreen.

[Play SketchGuess](https://sketchguess.zikoozelzoz.workers.dev/)

## How to play

Create a room and use **Copy room link** to invite a friend. You can also join with a room code. Enter a nickname and click **Set name**. The first player to set a name becomes the host and can start the game once two players have names.

The drawer picks one of three words and has 75 seconds to sketch it. Everyone else types guesses in chat. The faster you guess correctly, the more points you get. The drawer earns 10 points for each correct guess. The game reveals the word when time runs out, and the host can click **Next round** to pass the turn to the next drawer.

You can change the pen colour and thickness, erase, clear the board, and download the drawing as a PNG. If you join during a round, the board shows the drawing so far. If you refresh, you'll need to set your name again. If the drawer leaves, the round ends so the remaining players can keep playing.

## Run locally

Install Node.js and npm, then run these commands in the project folder.

```sh
npm install
npx wrangler dev
```

Open [localhost:8787](http://localhost:8787). To test a round on your own, open the same room in two tabs and set a different name in each.

The browser files are in `public/`. The TypeScript server is in `src/` and runs on Cloudflare Workers with one Durable Object per room.
