import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, setDoc, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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

// ----- The songs (the PINs are NOT here; they live privately in Firebase) -----
// Song number 1 has the id "s01", number 2 is "s02", and so on.
const SONGS = [
  "Been So Good",
  "I Know a Name",
  "For All You’ve Done",
  "Set a Fire",
  "Because of Jesus",
  "Blessed",
  "Praise",
  "Tribes",
  "The Joy",
  "Trading My Sorrows",
  "Here’s My Life",
  "I Thank God",
  "Trust In God",
  "Washed",
  "Sinking Deep",
  "Nararapat",
  "Lilim",
  "One Way",
  "Our God",
  "My Redeemer Lives",
  "Araw-Araw",
  "Worthy is the Lamb",
  "God is Here",
  "Ating Paninindigan",
  "Salamat Salamat",
  "Mighty to Save",
  "Lumakad sa Liwanag",
  "Pag Pangalan ay Tinawag",
  "Hossana",
  "Turn It Up",
  "Holy Forever",
  "Living Hope",
  "O Come To The Altar",
  "In Jesus Name",
  "Build My Life",
  "Goodness of God",
  "All For Love",
  "I Speak Jesus",
  "Born To Praise",
  "This is Amazing Grace",
  "Goodbye Yesterday",
  "Who You Say I Am",
  "Echo"
];

const songId = function (i) { return "s" + String(i + 1).padStart(2, "0"); };
const nameOf = function (id) { return SONGS[parseInt(id.slice(1), 10) - 1]; };
const $ = function (id) { return document.getElementById(id); };

// Browsers can block storage (private mode), so we wrap it safely
const store = {
  get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  remove: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
};

// ----- State -----
let myId = null;                    // hidden ID of this device
let mySong = store.get("mySong");   // e.g. "s05"
let myPin = store.get("myPin");     // e.g. "0005"
let claims = {};                    // songId -> { owner, created }
let claimOrder = [];                // songIds, oldest first
let loaded = false;                 // have we heard from the database yet?
let hasWish = false;
let screen = (mySong && myPin) ? "tree" : "pick";
let listening = false;
let askingId = null;

const colors = ["#c62f3b", "#e8b230", "#2d6fd1", "#8a3fc2", "#e8742a"];

// ----- Screens -----
function showScreen(name) {
  screen = name;
  $("pickScreen").hidden = name !== "pick";
  $("pinScreen").hidden = name !== "pin";
  $("treeScreen").hidden = name !== "tree";
  if (name === "pin") {
    $("pinSong").textContent = "🎵 " + nameOf(mySong);
    $("pinBig").textContent = myPin;
  }
  if (name === "tree") enterTree();
  if (name === "pick") renderSongs();
}

async function enterTree() {
  $("codeName").value = nameOf(mySong);
  $("pinShown").textContent = "••••";
  $("pinToggle").textContent = "Show";
  try {
    const wish = await fetchWish(mySong, myPin);
    $("wishText").value = wish || "";
    hasWish = !!wish;
  } catch (e) {
    console.error(e);
  }
  updateButtons();
  drawTree();
}

function updateButtons() {
  $("saveBtn").textContent = hasWish ? "Save changes" : "Post to tree";
  $("deleteBtn").hidden = !hasWish;
}

function setStatus(text, isError) {
  $("status").textContent = text || "";
  $("status").className = "status" + (isError ? " error" : "");
}

// ----- Connect: sign in quietly, then listen for claimed songs -----
onAuthStateChanged(auth, function (user) {
  if (!user) {
    signInAnonymously(auth).catch(function (e) { console.error(e); });
    return;
  }
  myId = user.uid;
  if (listening) return;
  listening = true;

  const q = query(collection(db, "claims"), orderBy("created"));
  onSnapshot(q, function (snap) {
    claims = {};
    claimOrder = [];
    snap.docs.forEach(function (d) {
      claims[d.id] = d.data();
      claimOrder.push(d.id);
    });
    loaded = true;

    // If the organizer reset the database, send this device back to the start
    if (screen === "tree" && !snap.metadata.fromCache && mySong && !claims[mySong]) {
      store.remove("mySong");
      store.remove("myPin");
      mySong = null;
      myPin = null;
      showScreen("pick");
      return;
    }
    renderSongs();
    drawTree();
  }, function (error) {
    console.error(error);
  });
});

// ----- Screen 1: the song list -----
function renderSongs() {
  const box = $("songList");
  box.textContent = "";
  if (!loaded) {
    box.textContent = "Loading songs…";
    return;
  }
  SONGS.forEach(function (name, i) {
    const id = songId(i);
    const c = claims[id];

    const b = document.createElement("button");
    b.type = "button";
    b.className = "song";

    const num = document.createElement("span");
    num.className = "num";
    num.textContent = i + 1;

    const title = document.createElement("span");
    title.className = "title";
    title.textContent = name;

    const tag = document.createElement("span");
    tag.className = "tag";

    b.append(num, title, tag);

    if (c && c.owner !== myId) {
      b.disabled = true;
      b.classList.add("taken");
      tag.textContent = "Taken";
    } else if (c) {
      tag.textContent = "Yours, tap to continue";
      b.onclick = function () { finishClaim(id); };
    } else {
      tag.textContent = "Pick";
      b.onclick = function () { pickSong(id); };
    }
    box.appendChild(b);
  });
}

async function pickSong(id) {
  if (!myId) {
    alert("Still connecting. Please try again in a moment.");
    return;
  }
  if (!confirm("Pick “" + nameOf(id) + "” as your secret name?\nYou can’t change it later.")) return;

  try {
    // This only works if nobody else has claimed the song yet
    await setDoc(doc(db, "claims", id), { owner: myId, created: Date.now() });
  } catch (e) {
    console.error(e);
    alert("Couldn’t pick that song. It may have just been taken, so please try another.");
    return;
  }
  finishClaim(id);
}

async function finishClaim(id) {
  try {
    const pinSnap = await getDoc(doc(db, "pins", id));
    const pin = pinSnap.data().pin;

    // Create an empty wishlist so this PIN can be used to get back in later
    const wRef = doc(db, "wishlists", id + "-" + pin);
    const existing = await getDoc(wRef);
    if (!existing.exists()) {
      await setDoc(wRef, { song: nameOf(id), wish: "", updated: Date.now() });
    }

    mySong = id;
    myPin = pin;
    store.set("mySong", id);
    store.set("myPin", pin);
    showScreen("pin");
  } catch (e) {
    console.error(e);
    alert("Something went wrong while getting your PIN. Please tap your song again to retry.");
  }
}

$("pinContinue").onclick = function () { showScreen("tree"); };

// ----- Get back in (new phone, private tab, cleared browser) -----
$("recoverBtn").onclick = function () {
  const sel = $("recoverSong");
  sel.textContent = "";
  SONGS.forEach(function (name, i) {
    if (claims[songId(i)]) {
      const o = document.createElement("option");
      o.value = songId(i);
      o.textContent = name;
      sel.appendChild(o);
    }
  });
  if (!sel.options.length) {
    alert("No songs have been picked yet.");
    return;
  }
  $("recoverPin").value = "";
  $("recoverError").textContent = "";
  $("recoverDlg").showModal();
};

$("recoverCancel").onclick = function () { $("recoverDlg").close(); };

$("recoverGo").onclick = async function () {
  const id = $("recoverSong").value;
  const pin = $("recoverPin").value.trim();
  if (!/^\d{4}$/.test(pin)) {
    $("recoverError").textContent = "Enter your 4-digit PIN.";
    return;
  }
  try {
    const wish = await fetchWish(id, pin);
    if (wish === null) {
      $("recoverError").textContent = "That PIN doesn’t match this song.";
      return;
    }
    mySong = id;
    myPin = pin;
    store.set("mySong", id);
    store.set("myPin", pin);
    $("recoverDlg").close();
    showScreen("tree");
  } catch (e) {
    console.error(e);
    $("recoverError").textContent = "Couldn’t check right now. Please try again.";
  }
};

// ----- Reading a wishlist (needs the right PIN) -----
// Returns the wish text, or null if the PIN is wrong.
async function fetchWish(id, pin) {
  const snap = await getDoc(doc(db, "wishlists", id + "-" + pin));
  return snap.exists() ? (snap.data().wish || "") : null;
}

// ----- Screen 3: draw the ornaments -----
function drawTree() {
  const tree = $("tree");
  tree.innerHTML = "";

  claimOrder.forEach(function (id, i) {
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
    orn.className = "ornament" + (id === mySong ? " mine" : "");
    orn.style.left = x + "%";
    orn.style.top = y + "%";
    orn.style.background = colors[i % colors.length];
    orn.textContent = "♪";
    orn.setAttribute("aria-label", "Open " + nameOf(id));
    orn.onclick = function () { openOrnament(id); };
    tree.appendChild(orn);

    const label = document.createElement("span");
    label.className = "ornament-name";
    label.textContent = nameOf(id);
    label.style.left = x + "%";
    label.style.top = y + "%";
    tree.appendChild(label);
  });
}

async function openOrnament(id) {
  if (id === mySong) {
    try {
      const wish = await fetchWish(mySong, myPin);
      showPopup(nameOf(id), wish || "");
    } catch (e) {
      console.error(e);
      alert("Couldn’t open it right now. Please try again.");
    }
    return;
  }
  askingId = id;
  $("pinDlgSong").textContent = "🎵 " + nameOf(id);
  $("pinInput").value = "";
  $("pinError").textContent = "";
  $("pinDlg").showModal();
  $("pinInput").focus();
}

async function tryPin() {
  const pin = $("pinInput").value.trim();
  if (!/^\d{4}$/.test(pin)) {
    $("pinError").textContent = "Enter the 4-digit PIN.";
    return;
  }
  try {
    const wish = await fetchWish(askingId, pin);
    if (wish === null) {
      $("pinError").textContent = "That PIN doesn’t match. Try again.";
      return;
    }
    $("pinDlg").close();
    showPopup(nameOf(askingId), wish);
  } catch (e) {
    console.error(e);
    $("pinError").textContent = "Couldn’t check right now. Please try again.";
  }
}

$("pinOpen").onclick = tryPin;
$("pinInput").addEventListener("keydown", function (e) { if (e.key === "Enter") tryPin(); });
$("pinCancel").onclick = function () { $("pinDlg").close(); };
$("recoverPin").addEventListener("keydown", function (e) { if (e.key === "Enter") $("recoverGo").click(); });

// ----- Saving my wishlist -----
$("wishForm").addEventListener("submit", async function (event) {
  event.preventDefault();
  const wish = $("wishText").value.trim();
  setStatus("Saving…");
  try {
    await setDoc(doc(db, "wishlists", mySong + "-" + myPin), {
      song: nameOf(mySong),
      wish: wish,
      updated: Date.now()
    });
    hasWish = wish !== "";
    updateButtons();
    setStatus("Saved! Tap your ornament to preview it. ✨");
  } catch (e) {
    console.error(e);
    setStatus("Couldn’t save. Please check your internet and try again.", true);
  }
});

$("deleteBtn").addEventListener("click", async function () {
  if (!confirm("Clear your wishlist? Your ornament stays on the tree.")) return;
  try {
    await setDoc(doc(db, "wishlists", mySong + "-" + myPin), {
      song: nameOf(mySong),
      wish: "",
      updated: Date.now()
    });
    $("wishText").value = "";
    hasWish = false;
    updateButtons();
    setStatus("Cleared.");
  } catch (e) {
    console.error(e);
    setStatus("Couldn’t clear it. Please try again.", true);
  }
});

$("pinToggle").onclick = function () {
  const showing = $("pinToggle").textContent === "Hide";
  $("pinShown").textContent = showing ? "••••" : myPin;
  $("pinToggle").textContent = showing ? "Show" : "Hide";
};

// ----- Wishlist popup (links + bullets + numbers) -----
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

function showPopup(title, text) {
  $("popupName").textContent = "🎁 " + title;
  if (text.trim() === "") {
    $("popupWish").textContent = "No wishlist posted yet. Check back soon! 🎄";
  } else {
    renderWish($("popupWish"), text);
  }
  $("popup").showModal();
}

$("popupClose").onclick = function () { $("popup").close(); };

// ----- Countdown to the year-end fellowship -----
const fellowshipDate = new Date("2026-12-28T17:00:00+08:00");

function updateCountdown() {
  const diff = fellowshipDate - new Date();
  if (diff <= 0) {
    $("timer").textContent = "🎉 It's fellowship time! Praise God!";
    clearInterval(countdownTimer);
    return;
  }
  const seconds = Math.floor(diff / 1000);
  $("days").textContent = Math.floor(seconds / 86400);
  $("hours").textContent = Math.floor((seconds % 86400) / 3600);
  $("minutes").textContent = Math.floor((seconds % 3600) / 60);
  $("seconds").textContent = seconds % 60;
}

updateCountdown();
const countdownTimer = setInterval(updateCountdown, 1000);

// ----- Start -----
showScreen(screen);

// ----- Falling snow -----
(function () {
  const canvas = document.getElementById("snow");
  if (!canvas) return;

  // Skip the animation for people who prefer less motion
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const ctx = canvas.getContext("2d");
  let w = 0;
  let h = 0;
  let flakes = [];

  function makeFlake(startAnywhere) {
    return {
      x: Math.random() * w,
      y: startAnywhere ? Math.random() * h : -10,
      r: 1.5 + Math.random() * 3,         // size
      speed: 0.5 + Math.random() * 1.2,   // fall speed
      sway: Math.random() * Math.PI * 2   // sideways wobble
    };
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // fewer flakes on small screens so phones stay smooth
    const count = Math.max(35, Math.min(110, Math.round(w / 12)));
    flakes = [];
    for (let i = 0; i < count; i++) flakes.push(makeFlake(true));
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(130, 175, 215, 0.6)";   // flake color

    flakes.forEach(function (f) {
      f.y += f.speed;
      f.sway += 0.02;
      f.x += Math.sin(f.sway) * 0.4;

      if (f.y > h + 10) {            // fell off the bottom: restart at the top
        Object.assign(f, makeFlake(false));
      }

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    });

    requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize);
  resize();
  draw();
})();