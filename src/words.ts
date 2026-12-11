const words = [
  "apple",
  "banana",
  "carrot",
  "pizza",
  "cake",
  "chair",
  "table",
  "bed",
  "door",
  "window",
  "house",
  "castle",
  "bridge",
  "boat",
  "train",
  "bicycle",
  "airplane",
  "rocket",
  "robot",
  "spider",
  "turtle",
  "rabbit",
  "elephant",
  "giraffe",
  "octopus",
  "umbrella",
  "ladder",
  "hammer",
  "scissors",
  "clock",
  "crown",
  "hat",
  "shoe",
  "book",
  "candle",
  "balloon",
  "tree",
  "mountain",
  "flower",
  "snowman",
  "dog",
  "cat",
  "fish",
  "bird",
  "butterfly",
  "camera",
  "backpack",
  "pencil",
  "pumpkin",
  "toothbrush",
];

export function getWordChoices() {
    let available = words.slice();
    let choices = [];

    for (let i = 0; i < 3; i++) {
        let index = Math.floor(Math.random() * available.length);
        let word = available.splice(index, 1)[0];

        choices.push(word);
    }
    return choices;
}
