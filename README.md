SketchGuess

I developed SketchGuess – a multi-player game which allows players to draw and guess (using either a mouse or touch screen).

Play SketchGuess

Game play

Set up a room and share a link (Copy room link) to allow friends to join. Alternatively rooms can be joined using a room code. Once players have entered their names (the first person to enter a name becomes the host), the host can begin a game for two players.

Players take turns to draw (choosing from 3 words) for 75 seconds. Other players enter their guesses into a chat box. Points are awarded for correct guesses – the quicker you guess correctly the more points you receive. For every correct guess the drawer also receives 10 points. At the end of the 75 seconds the word is shown. The host can then click Next round to hand over to the next drawer for another go.

Players can alter the colour and size of their drawing pen. They can also delete drawings and save them as a PNG file. Whilst a game is in progress, if you join a game then you will see what has been drawn. However, if you refresh your browser you will need to re-enter your name. Should the drawer exit a game, the current round finishes and the remaining players can continue to play.

Local execution

Firstly, download and install Node.js and npm. Then execute the following commands in the directory containing this project.

npm install

npx wrangler dev

To play a game by yourself, open two browser windows (tabs) of the same room and enter different names for each window.

The client side code is stored in the public/ directory. The server-side code (written in TypeScript) uses Cloudflare Workers. Each room corresponds to a single Durable Object.
