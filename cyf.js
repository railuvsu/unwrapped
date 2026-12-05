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
  "Hosanna",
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

// ----- Admin Mode (visit yoursite.com/?admin=christmas2026) -----
const ADMIN_PASS = "christmas2026"; // Change this to your own secret password
const isAdmin = new URLSearchParams(window.location.search).get("admin") === ADMIN_PASS;
if (isAdmin) screen = "tree";

const colors = ["#c62f3b", "#e8b230", "#2d6fd1", "#8a3fc2", "#e8742a"];

function showScreen(name) {
  screen = name;
  $("pickScreen").hidden = name !== "pick";
  $("pinScreen").hidden = name !== "pin";
  $("treeScreen").hidden = name !== "tree";
  if (name === "pin") {
    $("pinSong").textContent = "🎵 " + nameOf(mySong);
    $("pinBig").textContent = myPin;
  }
  $("nowPlaying").hidden = name !== "tree" || isAdmin;
  if (name === "tree") {
    if (!isAdmin) {
      $("npSong").textContent = nameOf(mySong);
      const npArt = document.querySelector("#nowPlaying .npart");
      npArt.textContent = "♪";
      addCover(npArt, mySong);
    }
    enterTree();
  }
  if (name === "pick") renderSongs();
}

async function enterTree() {
  if (isAdmin) {
    $("wishForm").hidden = true;
    document.querySelector(".steps").innerHTML =
      "<li>👀 <strong>Organizer View:</strong> You are viewing the live tree anonymously without claiming a song.</li>" +
      "<li>Tap any ornament and enter its PIN (or your admin password) to inspect a wishlist.</li>";
    drawTree();
    return;
  }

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
    if (screen === "tree" && !isAdmin && !snap.metadata.fromCache && mySong && !claims[mySong]) {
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
// Shuffle the order ONCE per visit. Each song keeps its own id and PIN;
// only the order it appears in on the screen changes.
const displayOrder = SONGS.map(function (_, i) { return i; });
for (let k = displayOrder.length - 1; k > 0; k--) {
  const j = Math.floor(Math.random() * (k + 1));
  const tmp = displayOrder[k];
  displayOrder[k] = displayOrder[j];
  displayOrder[j] = tmp;
}

// Shows covers/s01.jpg, covers/s02.jpg ... if the file exists.
// If a song has no image, the colored ♪ tile stays.
const coverOk = {};   // remembers which covers loaded, so the list doesn't flicker

function addCover(art, id) {
  const img = new Image();
  img.alt = "";
  img.onload = function () {
    coverOk[id] = true;
    art.textContent = "";
    art.appendChild(img);
  };
  img.src = id + ".jpg";
  if (coverOk[id]) {              // already loaded before: show it right away
    art.textContent = "";
    art.appendChild(img);
  }
}

function renderSongs() {
  const box = $("songList");
  box.textContent = "";
  if (!loaded) {
    box.textContent = "Loading songs…";
    return;
  }

  let taken = 0;
  displayOrder.forEach(function (songIndex, position) {
    const id = songId(songIndex);      // the song's real id (and PIN) never changes
    const c = claims[id];
    if (c) taken++;

    const b = document.createElement("button");
    b.type = "button";
    b.className = "song";

    const num = document.createElement("span");
    num.className = "num";
    num.textContent = position + 1;

    const play = document.createElement("span");
    play.className = "play";
    play.textContent = "▶";

    const art = document.createElement("span");
    art.className = "art";
    art.style.background = colors[songIndex % colors.length];
    art.textContent = "♪";           // shown when there is no cover image
    addCover(art, id);

    const info = document.createElement("span");
    info.className = "info";
    const title = document.createElement("span");
    title.className = "title";
    title.textContent = SONGS[songIndex];
    const meta = document.createElement("span");
    meta.className = "meta";
    info.append(title, meta);

    const tag = document.createElement("span");
    tag.className = "tag";

    b.append(num, play, art, info, tag);

    if (c && c.owner !== myId) {
      b.disabled = true;
      b.classList.add("taken");
      meta.textContent = "Already picked";
      tag.textContent = "Taken";
    } else if (c) {
      b.classList.add("yours");
      meta.textContent = "Your pick";
      tag.textContent = "Continue";
      b.onclick = function () { finishClaim(id); };
    } else {
      meta.textContent = "Available";
      tag.textContent = "Pick";
      b.onclick = function () { pickSong(id); };
    }
    box.appendChild(b);
  });

  $("plMeta").textContent = SONGS.length + " songs · " + taken + " picked";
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
    addCover(orn, id);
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

// ----- Falling snow & snowflakes -----
(function () {
  const canvas = $("snow");
  if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");

  let w, h, flakes = [];
  const symbols = ["❄", "❅", "❆"];

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resize);
  resize();

  const count = Math.min(85, Math.floor(w / 14));
  for (let i = 0; i < count; i++) {
    const isShape = i % 4 === 0; // 1 in 4 is a detailed snowflake, the rest are soft white snow dots
    flakes.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: isShape ? 8 + Math.random() * 7 : 1.5 + Math.random() * 2.5,
      speed: 0.4 + Math.random() * 1.1,
      drift: (Math.random() - 0.5) * 0.5,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.02,
      opacity: 0.35 + Math.random() * 0.55,
      symbol: isShape ? symbols[i % symbols.length] : null
    });
  }

  function animate() {
    ctx.clearRect(0, 0, w, h);
    flakes.forEach(function (f) {
      f.y += f.speed;
      f.x += f.drift + Math.sin(f.y * 0.012) * 0.35;
      f.angle += f.spin;

      if (f.y > h + 15) { f.y = -15; f.x = Math.random() * w; }
      if (f.x > w + 15) f.x = -15;
      if (f.x < -15) f.x = w + 15;

      ctx.save();
      ctx.globalAlpha = f.opacity;
      ctx.fillStyle = "#ffffff";

      if (f.symbol) {
        ctx.translate(f.x, f.y);
        ctx.rotate(f.angle);
        ctx.font = f.r + "px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(f.symbol, 0, 0);
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
    requestAnimationFrame(animate);
  }
  animate();
})();

// ----- Background audio (auto-starts on first tap, with mute toggle) -----
(function () {
  const audio = $("bgMusic");
  const btn = $("musicBtn");
  if (!audio || !btn) return;

  audio.volume = 0.35; // gentle background volume (0.0 to 1.0)
  let userMuted = false;

  function updateIcon() {
    const isPlaying = !audio.paused && !audio.muted;
    btn.textContent = isPlaying ? "🔊" : "🔇";
    btn.classList.toggle("playing", isPlaying);
  }

  function tryPlay() {
    if (userMuted || !audio.paused) return;
    audio.play().then(updateIcon).catch(function () {
      // Browser blocked autoplay until user interacts
    });
  }

  // Try immediately, and also start on the user's first click/tap anywhere
  tryPlay();
  document.addEventListener("pointerdown", tryPlay, { once: true });

  btn.onclick = function () {
    if (audio.paused) {
      userMuted = false;
      audio.play().then(updateIcon);
    } else {
      userMuted = true;
      audio.pause();
      updateIcon();
    }
  };
})();
// ----- Start -----
showScreen(screen);
