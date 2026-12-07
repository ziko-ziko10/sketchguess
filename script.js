let canvas = document.getElementById("drawing-board");
let pen = canvas.getContext("2d");
let drawing = false;

pen.lineWidth = 4;
pen.lineCap = "round";

canvas.onpointerdown = function (event) {
  drawing = true;
  canvas.setPointerCapture(event.pointerId);

  pen.beginPath();
  pen.moveTo(
    (event.offsetX * canvas.width) / canvas.clientWidth,
    (event.offsetY * canvas.height) / canvas.clientHeight,
  );
};

canvas.onpointermove = function (event) {
  if (drawing == false) {
    return;
  }

  pen.lineTo(
    (event.offsetX * canvas.width) / canvas.clientWidth,
    (event.offsetY * canvas.height) / canvas.clientHeight,
  );
  pen.stroke();
};

function stopDrawing() {
  drawing = false;
}

canvas.onpointerup = stopDrawing;
canvas.onpointercancel = stopDrawing;

let clearButton = document.getElementById("clear-button");

clearButton.onclick = function () {
  pen.clearRect(0, 0, canvas.width, canvas.height);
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
