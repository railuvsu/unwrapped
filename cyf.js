import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, deleteDoc, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDns9xbim87frgQhEYyN1sW1Y2XGqHumOg",
  authDomain: "unwrapped-tree.firebaseapp.com",
  projectId: "unwrapped-tree",
  storageBucket: "unwrapped-tree.firebasestorage.app",
  messagingSenderId: "614666509331",
  appId: "1:614666509331:web:85b9cdbd6f8b91a03633e6"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let myId = null;     // this device's hidden ID
let wishes = [];     // everyone's wishlists
let filled = false;  // have we filled the form with my wish yet?

// ----- Grab elements from the page -----
const tree = document.getElementById("tree");
const form = document.getElementById("wishForm");
const codeInput = document.getElementById("codeName");
const wishInput = document.getElementById("wishText");
const button = form.querySelector("button");
const popup = document.getElementById("popup");
const deleteBtn = document.getElementById("deleteBtn");

const colors = ["#c62f3b", "#e8b230", "#2d6fd1", "#8a3fc2", "#e8742a"];

// ----- Connect: sign in quietly, then listen for changes -----
let listening = false;

onAuthStateChanged(auth, function (user) {
  if (!user) {
    signInAnonymously(auth);
    return;
  }
  myId = user.uid;
  if (listening) return;
  listening = true;

  const q = query(collection(db, "wishes"), orderBy("created"));
  onSnapshot(q, function (snapshot) {
    wishes = snapshot.docs.map(function (d) {
      return { id: d.id, ...d.data() };
    });
    drawTree();   // redraws live whenever anyone posts, edits, or deletes
  }, function (error) {
    console.error(error);
  });
});

// ----- Draw the ornaments on the tree -----
function drawTree() {
  tree.innerHTML = "";

  wishes.forEach(function (item, i) {
    let row = 0;
    let left = i;
    while (left > row) {
      left = left - (row + 1);
      row++;
    }
    const inRow = row + 1;
    const half = 4 + row * 4.4;
    const y = Math.min(14 + row * 8.1, 86);
    const x = inRow === 1 ? 50 : 50 - half + (2 * half) * (left / (inRow - 1));

    const orn = document.createElement("button");
    orn.className = "ornament" + (item.id === myId ? " mine" : "");
    orn.style.left = x + "%";
    orn.style.top = y + "%";
    orn.style.background = colors[i % colors.length];
    orn.textContent = item.code.charAt(0).toUpperCase();
    orn.onclick = function () { showPopup(item); };
    tree.appendChild(orn);

    const label = document.createElement("span");
    label.className = "ornament-name";
    label.textContent = item.code;
    label.style.left = x + "%";
    label.style.top = y + "%";
    tree.appendChild(label);
  });

  const mine = wishes.find(function (w) { return w.id === myId; });
  if (mine) {
    if (!filled) {                    // fill the form only once, so we never
      codeInput.value = mine.code;    // overwrite what you're typing
      wishInput.value = mine.wish;
      filled = true;
    }
    button.textContent = "Save changes";
    deleteBtn.hidden = false;
  } else {
    button.textContent = "Post to tree";
    deleteBtn.hidden = true;
  }
}

// ----- Add or edit my wishlist -----
form.addEventListener("submit", async function (event) {
  event.preventDefault();
  if (!myId) {
    alert("Still connecting. Please try again in a moment.");
    return;
  }
  const mine = wishes.find(function (w) { return w.id === myId; });

  try {
    await setDoc(doc(db, "wishes", myId), {
      code: codeInput.value.trim(),
      wish: wishInput.value.trim(),
      created: mine ? mine.created : Date.now()
    });
  } catch (error) {
    console.error(error);
    alert("Couldn't save. Please check your internet and try again.");
  }
});

// ----- Remove my ornament -----
deleteBtn.addEventListener("click", async function () {
  if (!confirm("Remove your ornament from the tree?")) return;
  try {
    await deleteDoc(doc(db, "wishes", myId));
    codeInput.value = "";
    wishInput.value = "";
    filled = false;
  } catch (error) {
    console.error(error);
    alert("Couldn't remove it. Please try again.");
  }
});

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
  let list = null;
  let listType = "";

  text.split("\n").forEach(function (line) {
    line = line.trim();

    if (line === "") {
      list = null;
      return;
    }

    const bullet = line.match(/^[-*•]\s+(.*)/);
    const number = line.match(/^\d+[.)]\s+(.*)/);

    if (bullet || number) {
      const type = bullet ? "ul" : "ol";
      if (!list || listType !== type) {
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

// ----- Countdown to the year-end fellowship -----
const fellowshipDate = new Date("2026-12-28T17:00:00+08:00");

function updateCountdown() {
  const diff = fellowshipDate - new Date();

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