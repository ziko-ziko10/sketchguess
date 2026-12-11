# SketchGuess

I am developing a multiplayer game called SketchGuess for Hack Club Embassy. So far it allows users to create rooms or join using a code, select words, and watch the drawer sketch. Later I will add functionality to check and score players' guesses.

## What works

Players can create or join a room using a code. Two players can play together by opening the same room in separate browser tabs. Players also enter display names. The first player to enter a name becomes the host for a room. If the host exits, another named player becomes the new host.

Once two or more players have entered names, the host may start a game. They are then the first to draw. They receive three randomly chosen words; only they see these words and select one. The drawer can draw and clear the board while all other players view and chat. The server also controls who may draw and clear.

Drawing options include pen colour and thickness, an eraser, and the ability to save drawings as a PNG file. Changes to drawings are transmitted in chunks approximately every 50 milliseconds, or when a player finishes a stroke.

## Run locally

Install Node.js and npm. Then run these commands in the project directory:

```sh
npm install
npx wrangler dev
```

Open [localhost:8787](http://localhost:8787). Create a new room and paste its URL into another browser tab. Enter different names for players in each tab and click **Set name**. As host, click **Start game**, then select a word.

The frontend code is in `public/`. Server code is in `src/`. The frontend uses plain HTML, CSS, and JavaScript. The server uses TypeScript on Cloudflare Workers. Each room is supported by a single Durable Object.

## Still unfinished

Basic text chat is in place. Checking correct answers, adding scores, controlling the round timer, displaying answers, and rotating the player who draws have yet to be added. To begin a new game at this checkpoint, create a new room.

The game phase and round are restored after a page refresh. Player names, drawing privileges, and drawings are not restored when players reconnect. Further work is required to replay past drawings and recover a round if the drawer disconnects. Touch input uses pointer events, but testing on mobile devices is still needed.
