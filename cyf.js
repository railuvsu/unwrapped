// ----- Storage (we'll swap this part out in step 4) -----
function loadWishes() {
  return JSON.parse(localStorage.getItem("wishes") || "[]");
}

function saveWishes(list) {
  localStorage.setItem("wishes", JSON.stringify(list));
}

// Each device gets an ID so it knows which wish is "mine"
let myId = localStorage.getItem("myId");
if (!myId) {
  myId = "id" + Date.now();
  localStorage.setItem("myId", myId);
}

// ----- Grab elements from the page -----
const tree = document.getElementById("tree");
const form = document.getElementById("wishForm");
const codeInput = document.getElementById("codeName");
const wishInput = document.getElementById("wishText");
const button = form.querySelector("button");
const popup = document.getElementById("popup");
const deleteBtn = document.getElementById("deleteBtn");

const colors = ["#c62f3b", "#e8b230", "#2d6fd1", "#8a3fc2", "#e8742a"];

// ----- Draw the ornaments on the tree -----
function drawTree() {
  tree.innerHTML = ""; // clear old ornaments
  const wishes = loadWishes();

  wishes.forEach(function (item, i) {
    // Work out which row and spot this ornament goes in
    let row = 0;
    let left = i;
    while (left > row) {
      left = left - (row + 1);
      row++;
    }
    const inRow = row + 1;
    const half = 4 + row * 4.4;               // tree width at this row
    const y = Math.min(14 + row * 8.1, 86);   // % from the top
    const x = inRow === 1 ? 50 : 50 - half + (2 * half) * (left / (inRow - 1)); 

    const orn = document.createElement("button");
    orn.className = "ornament" + (item.id === myId ? " mine" : "");
    orn.style.left = x + "%";
    orn.style.top = y + "%";
    orn.style.background = colors[i % colors.length];
    orn.textContent = item.code.charAt(0).toUpperCase();
    orn.onclick = function () { showPopup(item); };
tree.appendChild(orn);

// the name label sits just below the ornament
const label = document.createElement("span");
label.className = "ornament-name";
label.textContent = item.code;
label.style.left = x + "%";
label.style.top = y + "%";
tree.appendChild(label);
  });

  // If I already posted, fill the form so I can edit
  const mine = wishes.find(function (w) { return w.id === myId; });
  if (mine) {
  codeInput.value = mine.code;
  wishInput.value = mine.wish;
  button.textContent = "Save changes";
  deleteBtn.hidden = false;      // show the remove button
} else {
  button.textContent = "Post to tree";
  deleteBtn.hidden = true;       // nothing to remove yet
}
}

// Turns links inside text into clickable links
// Adds text to an element, turning links into clickable links
function addTextWithLinks(element, text) {
  const parts = text.split(/(https?:\/\/[^\s]+|www\.[^\s]+)/g);

  parts.forEach(function (part) {
    if (/^(https?:\/\/|www\.)[^\s]+$/.test(part)) {
      const a = document.createElement("a");
      a.textContent = part;
      a.href = part.startsWith("www.") ? "https://" + part : part;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      element.appendChild(a);
    } else {
      element.appendChild(document.createTextNode(part));
    }
  });
}

// Builds the whole wishlist: bullets, numbers, and plain lines
function renderWish(container, text) {
  container.textContent = "";
  let list = null;      // the list we're currently building
  let listType = "";

  text.split("\n").forEach(function (line) {
    line = line.trim();

    if (line === "") {  // a blank line ends the current list
      list = null;
      return;
    }

    const bullet = line.match(/^[-*•]\s+(.*)/);
    const number = line.match(/^\d+[.)]\s+(.*)/);

    if (bullet || number) {
      const type = bullet ? "ul" : "ol";
      if (!list || listType !== type) {   // start a new list if needed
        list = document.createElement(type);
        listType = type;
        container.appendChild(list);
      }
      const li = document.createElement("li");
      addTextWithLinks(li, (bullet || number)[1]);
      list.appendChild(li);
    } else {
      list = null;
      const p = document.createElement("p");
      addTextWithLinks(p, line);
      container.appendChild(p);
    }
  });
}

// ----- Show a wishlist in the popup -----
function showPopup(item) {
  document.getElementById("popupName").textContent = "🎁 " + item.code;
  renderWish(document.getElementById("popupWish"), item.wish);
  popup.showModal();
}

document.getElementById("popupClose").onclick = function () {
  popup.close();
};

// ----- When the form is submitted: add or edit -----
form.addEventListener("submit", function (event) {
  event.preventDefault(); // stop the page from reloading

  const wishes = loadWishes();
  const mine = wishes.find(function (w) { return w.id === myId; });

  if (mine) {
    mine.code = codeInput.value.trim();   // edit existing
    mine.wish = wishInput.value.trim();
  } else {
    wishes.push({                          // add new
      id: myId,
      code: codeInput.value.trim(),
      wish: wishInput.value.trim()
    });
  }

  saveWishes(wishes);
  drawTree();
});
// ----- Remove my ornament -----
deleteBtn.addEventListener("click", function () {
  if (!confirm("Remove your ornament from the tree?")) return;

  const wishes = loadWishes().filter(function (w) {
    return w.id !== myId;      // keep everyone except me
  });

  saveWishes(wishes);
  codeInput.value = "";
  wishInput.value = "";
  drawTree();
});


drawTree();

// ----- Countdown to the year-end fellowship -----
// +08:00 means Philippine time, so it's correct on every device
const fellowshipDate = new Date("2026-12-28T17:00:00+08:00");

function updateCountdown() {
  const diff = fellowshipDate - new Date(); // milliseconds left

  if (diff <= 0) {
    document.getElementById("timer").textContent = "🎉 It's fellowship time! Praise God!";
    clearInterval(countdownTimer);
    return;
  }

  const seconds = Math.floor(diff / 1000);
  document.getElementById("days").textContent = Math.floor(seconds / 86400);
  document.getElementById("hours").textContent = Math.floor((seconds % 86400) / 3600);
  document.getElementById("minutes").textContent = Math.floor((seconds % 3600) / 60);
  document.getElementById("seconds").textContent = seconds % 60;
}

updateCountdown();
const countdownTimer = setInterval(updateCountdown, 1000);