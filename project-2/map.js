// open metero + esri + open street map //

const CHANGE_AFTER = 120;     // seconds
const ROTATE_TIME = 5;        
const DRIFT_SLOWNESS = 300;   
const MAX_DRIFT = 0.45;      
const SPIN_SPEED = 72;        
const STOP_TIME = 1.8;      


const DESIGN = {

  ellipse: { x: 194, y: 178, w: 1124, h: 613 },

  dotA:   { x: 315,   y: 295 },
  dotB:   { x: 1182,  y: 685 },
  center: { x: 755.5, y: 492.5 },


  radar:    { file: "images/radar.png",    x: 194, y: 178, w: 1124, h: 613 },  
  geometry: { file: "images/geometry-radar.png", x: 194, y: 178, w: 1124, h: 613 },   
  sweep:    { file: "images/sweep.svg" }                                   
};

const esriUrl = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer";
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const page = document.getElementById("page");
const root = document.documentElement;
const params = new URLSearchParams(window.location.search);  

let offsetA = 0;        // time zone 
let offsetB = 0;
let latestSearch = 0;   
let views = null;       


function applyDesign() {
  const E = DESIGN.ellipse;

  const percentX = function (x) { return (x - E.x) / E.w * 100; };
  const percentY = function (y) { return (y - E.y) / E.h * 100; };

  root.style.setProperty("--ratio", E.w / E.h);

  root.style.setProperty("--ax", percentX(DESIGN.dotA.x) + "%");
  root.style.setProperty("--ay", percentY(DESIGN.dotA.y) + "%");
  root.style.setProperty("--bx", percentX(DESIGN.dotB.x) + "%");
  root.style.setProperty("--by", percentY(DESIGN.dotB.y) + "%");
  root.style.setProperty("--cx", percentX(DESIGN.center.x) + "%");
  root.style.setProperty("--cy", percentY(DESIGN.center.y) + "%");

  ["radar", "geometry"].forEach(function (name) {
    const box = DESIGN[name];
    const image = document.getElementById(name);
    image.src = box.file;
    image.style.left = percentX(box.x) + "%";
    image.style.top = percentY(box.y) + "%";
    image.style.width = box.w / E.w * 100 + "%";
    image.style.height = box.h / E.h * 100 + "%";
  });

  const sweepBox = document.getElementById("sweepBox");
  const reach = E.w / 2 * 1.02;
  document.getElementById("sweep").src = DESIGN.sweep.file;
  sweepBox.style.width = reach * 2 / E.w * 100 + "%";
  sweepBox.style.left = (DESIGN.center.x - reach - E.x) / E.w * 100 + "%";
  sweepBox.style.top = (DESIGN.center.y - reach - E.y) / E.w * 100 + "cqw";   // 1cqw = 1% of the figure's width
  sweepBox.style.transform = "scaleY(" + E.h / E.w + ")";
}

applyDesign();

if (params.has("guides")) {
  page.classList.add("guides");
}

function setText(id, text) {
  const element = document.getElementById(id);

  if (element.classList.contains("scatter")) {
    setLetters(element, text);
  } else {
    element.textContent = text;
  }
}

function setLetters(element, text) {
  if (element.dataset.text === text) return;  

  // Then only swap the characters, so every letter keeps its own direction.
  const shape = Array.from(text).map(function (c) { return c === " " ? " " : "x"; }).join("");
  const letters = element.querySelectorAll(".letter");

  if (element.dataset.shape === shape && letters.length > 0) {
    const characters = Array.from(text.replace(/ /g, ""));
    letters.forEach(function (letter, index) {
      letter.textContent = characters[index];
    });
  } else {
    buildLetters(element, text);
  }

  element.dataset.text = text;
  element.dataset.shape = shape;
}

function buildLetters(element, text) {
  element.textContent = "";

  text.split(" ").forEach(function (word, index) {
    if (index > 0) element.appendChild(document.createTextNode(" "));

    const wordBox = document.createElement("span");
    wordBox.className = "word";

    for (const character of word) {
      const letter = document.createElement("span");
      letter.className = "letter";
      letter.textContent = character;

      const angle = Math.random() * Math.PI * 2;
      const distance = 0.2 + Math.random() * 0.8;
      letter.style.setProperty("--dx", Math.cos(angle) * distance);
      letter.style.setProperty("--dy", Math.sin(angle) * distance);

      wordBox.appendChild(letter);
    }
    element.appendChild(wordBox);
  });
}

function showStatus(message) {
  setText("status", message);
}

document.querySelectorAll(".scatter").forEach(function (element) {
  setLetters(element, element.textContent.trim());
});



// index.html?skip=125  

const skip = Number(params.get("skip")) || 0;
const startTime = performance.now() - skip * 1000;

function updateType() {
  const seconds = (performance.now() - startTime) / 1000;
  const since = seconds - CHANGE_AFTER;   

  if (since > 0 && !reduceMotion) {
    const t = Math.min(since / ROTATE_TIME, 1);
    root.style.setProperty("--rotation", t * t * (3 - 2 * t));

    page.classList.toggle("rotated", t >= 0.5);

    const farthest = Math.min(window.innerWidth, window.innerHeight) * MAX_DRIFT;
    const spread = 1 - Math.exp(-since / DRIFT_SLOWNESS);
    root.style.setProperty("--drift", farthest * spread + "px");
  }

  requestAnimationFrame(updateType);
}

requestAnimationFrame(updateType);


const sweep = document.getElementById("sweep");
const sweepBox = document.getElementById("sweepBox");

let sweepAngle = 0;              
let sweepSpeed = SPIN_SPEED;      
let sweepState = "scanning";    

let stopFrom = 0;       
let stopSpeed = 0;      
let stopDistance = 0;  
let stopTimer = 0;      
let lastFrame = null;


function getLockAngle() {
  const center = document.getElementById("anchorCenter").getBoundingClientRect();
  const dotB = document.getElementById("anchorB").getBoundingClientRect();
  const box = sweepBox.getBoundingClientRect();

  const squash = box.height / box.width;   
  const dx = dotB.left - center.left;
  const dy = (dotB.top - center.top) / squash; 
  return Math.atan2(dy, dx) * 180 / Math.PI;
}


function getStoppingAngle(t) {
  const blendSpeed = t * t * t - 2 * t * t + t;
  const blendDistance = -2 * t * t * t + 3 * t * t;
  return stopFrom + stopSpeed * blendSpeed + stopDistance * blendDistance;
}

function animateSweep(now) {
  const seconds = lastFrame === null ? 0 : Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;

  if (sweepState === "scanning" && !reduceMotion) {
    sweepSpeed += (SPIN_SPEED - sweepSpeed) * Math.min(1, seconds * 3);
    sweepAngle = (sweepAngle + sweepSpeed * seconds) % 360;
  }

  if (sweepState === "stopping") {
    stopTimer += seconds;
    const t = Math.min(stopTimer / STOP_TIME, 1);
    sweepAngle = getStoppingAngle(t);

    if (t >= 0.8) page.classList.add("locked");  
    if (t === 1) {
      sweepAngle = sweepAngle % 360;
      sweepState = "stopped";
    }
  }

  sweep.style.transform = "rotate(" + sweepAngle + "deg)";
  requestAnimationFrame(animateSweep);
}


function lockRadar() {
  if (sweepState !== "scanning") return;

  const target = getLockAngle();

  if (reduceMotion) {
    sweepAngle = target;
    sweepState = "stopped";
    page.classList.add("locked");
    return;
  }


  stopFrom = sweepAngle;
  stopSpeed = sweepSpeed * STOP_TIME;
  stopDistance = ((target - sweepAngle) % 360 + 360) % 360;
  while (stopDistance < 180) stopDistance += 360;
  stopTimer = 0;
  sweepState = "stopping";
}


function unlockRadar() {
  page.classList.remove("locked");
  if (sweepState !== "scanning") sweepSpeed = 0;
  sweepAngle = sweepAngle % 360;
  sweepState = "scanning";
}

requestAnimationFrame(animateSweep);



const mapOptions = {
  zoomControl: false,
  attributionControl: false,
  dragging: false,
  scrollWheelZoom: false,
  doubleClickZoom: false,
  boxZoom: false,
  keyboard: false,
  touchZoom: false
};

const mapA = L.map("mapA", mapOptions).setView([0, 0], 2);
const mapB = L.map("mapB", mapOptions).setView([0, 0], 2);

L.tileLayer(esriUrl + "/tile/{z}/{y}/{x}", { maxZoom: 20, maxNativeZoom: 19 }).addTo(mapA);
L.tileLayer(esriUrl + "/tile/{z}/{y}/{x}", { maxZoom: 20, maxNativeZoom: 19 }).addTo(mapB);


function getDotPosition(mapBoxId, anchorId) {
  const box = document.getElementById(mapBoxId).getBoundingClientRect();
  const anchor = document.getElementById(anchorId).getBoundingClientRect();
  return { x: anchor.left - box.left, y: anchor.top - box.top };
}


function showOnDot(map, mapBoxId, anchorId, lat, lon, zoom) {
  const size = map.getSize();
  const dot = getDotPosition(mapBoxId, anchorId);


  const shiftX = size.x / 2 - dot.x;
  const shiftY = size.y / 2 - dot.y;


  const point = map.project([lat, lon], zoom);
  const center = map.unproject(point.add([shiftX, shiftY]), zoom);
  map.setView(center, zoom, { animate: false });
}

function showViews() {
  if (views === null) return;

  mapA.invalidateSize();
  mapB.invalidateSize();
  showOnDot(mapA, "mapA", "anchorA", views.a.lat, views.a.lon, views.a.zoom);
  showOnDot(mapB, "mapB", "anchorB", views.b.lat, views.b.lon, views.b.zoom);
}

window.addEventListener("resize", showViews);


async function findZoom(lat, lon, startZoom) {
  for (let z = startZoom; z >= 2; z--) {

    const n = 2 ** z;
    const latRad = lat * Math.PI / 180;
    const col = Math.floor((lon + 180) / 360 * n);
    const row = Math.floor((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n);

    try {
      const response = await fetch(esriUrl + "/tilemap/" + z + "/" + row + "/" + col + "/1/1?f=json");
      const data = await response.json();
      if (!data.data || data.data[0] !== 0) return z;   // imagery exists here
    } catch (error) {
      return z;  
    }
  }
  return 2;
}


function getStartZoom(box) {
  if (box === null) return 10;  

  const bounds = L.latLngBounds([box[0], box[2]], [box[1], box[3]]);
  const mapSize = mapA.getSize();
  const figureWidth = document.getElementById("figure").clientWidth;

  const padX = Math.max(0, (mapSize.x - figureWidth * 0.38) / 2);
  const padY = Math.max(0, (mapSize.y - figureWidth * 0.38) / 2);
  const fitZoom = mapA.getBoundsZoom(bounds, true, L.point(padX, padY));

  return Math.max(3, Math.min(17, fitZoom + 2));
}

function getAntipode(lat, lon) {
  const newLat = -lat;
  const newLon = lon > 0 ? lon - 180 : lon + 180;
  return { lat: newLat, lon: newLon };
}




async function findPlaceNominatim(query) {
  const url = "https://nominatim.openstreetmap.org/search?q=" + encodeURIComponent(query) +
              "&format=jsonv2&limit=1&addressdetails=1&accept-language=en";
  const response = await fetch(url);
  if (!response.ok) throw new Error("Nominatim error " + response.status);

  const results = await response.json();
  if (results.length === 0) return null;

  const r = results[0];
  const address = r.address || {};
  const name = r.name || r.display_name.split(",")[0];
  const region = address.state || address.country;

  return {
    lat: Number(r.lat),
    lon: Number(r.lon),
    box: r.boundingbox.map(Number),   
    name: region && region !== name ? name + ", " + region : name
  };
}

// backup
async function findPlaceOpenMeteo(query) {
  const url = "https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=" +
              encodeURIComponent(query);
  const response = await fetch(url);
  if (!response.ok) throw new Error("Place search error " + response.status);

  const data = await response.json();
  if (!data.results) return null;

  const r = data.results[0];
  const region = r.admin1 || r.country;

  return {
    lat: r.latitude,
    lon: r.longitude,
    box: null,   
    name: region && region !== r.name ? r.name + ", " + region : r.name
  };
}

async function findPlace(query) {
  try {
    const place = await findPlaceNominatim(query);
    if (place !== null) return place;
  } catch (error) {
    console.warn("Nominatim failed, trying the backup:", error);
  }
  return findPlaceOpenMeteo(query);
}


function guessOcean(lat, lon) {
  if (lat < -60) return "Southern Ocean";
  if (lat > 66) return "Arctic Ocean";
  if (lon > 20 && lon < 147 && lat < 30) return "Indian Ocean";
  if (lon >= -70 && lon <= 20) return lat >= 0 ? "North Atlantic" : "South Atlantic";
  return lat >= 0 ? "North Pacific" : "South Pacific";
}

async function findNameAt(lat, lon) {
  try {
    const url = "https://nominatim.openstreetmap.org/reverse?lat=" + lat + "&lon=" + lon +
                "&format=jsonv2&zoom=8&accept-language=en";
    const response = await fetch(url);
    if (!response.ok) return guessOcean(lat, lon);

    const data = await response.json();
    if (data.error) return guessOcean(lat, lon);   

    const a = data.address || {};
    const place = a.city || a.town || a.village || a.county || a.state || a.country;
    return a.country && a.country !== place ? place + ", " + a.country : place;
  } catch (error) {
    return guessOcean(lat, lon);
  }
}


// weather
async function getWeather(lat, lon) {
  const url = "https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon +
              "&daily=temperature_2m_max,temperature_2m_min&current=weather_code" +
              "&temperature_unit=fahrenheit&timezone=auto&forecast_days=1";
  const response = await fetch(url);
  if (!response.ok) throw new Error("Weather error " + response.status);
  return response.json();
}

function pickIcon(code) {
  if (code <= 1) return "fa-sun";
  if (code === 2) return "fa-cloud-sun";
  if (code === 3) return "fa-cloud";
  if (code === 45 || code === 48) return "fa-smog";
  if (code >= 51 && code <= 67) return "fa-cloud-rain";
  if (code >= 71 && code <= 77) return "fa-snowflake";
  if (code >= 80 && code <= 82) return "fa-cloud-showers-heavy";
  if (code === 85 || code === 86) return "fa-snowflake";
  if (code >= 95) return "fa-cloud-bolt";
  return "fa-cloud";
}

function showIcon(id, iconClass) {
  document.getElementById(id).className = "weather-icon fa-solid " + iconClass;
}

function formatTemps(weather) {
  const low = Math.round(weather.daily.temperature_2m_min[0]);
  const high = Math.round(weather.daily.temperature_2m_max[0]);
  return "Low " + low + " High " + high;
}

function getTimeOffset(weather, lon) {
  if (weather.timezone === "GMT" && Math.abs(lon) > 7.5) {
    return Math.round(lon / 15) * 3600;
  }
  return weather.utc_offset_seconds;
}

async function showWeather(place, other) {
  try {
    const weatherA = await getWeather(place.lat, place.lon);
    const weatherB = await getWeather(other.lat, other.lon);

    setText("weatherA", formatTemps(weatherA));
    setText("weatherB", formatTemps(weatherB));
    showIcon("weatherIconA", pickIcon(weatherA.current.weather_code));
    showIcon("weatherIconB", pickIcon(weatherB.current.weather_code));
    document.title = Math.round(weatherA.daily.temperature_2m_max[0]) + "º · How do we get there?";

    offsetA = getTimeOffset(weatherA, place.lon);
    offsetB = getTimeOffset(weatherB, other.lon);
  } catch (error) {
    console.warn("Weather failed:", error);
    setText("weatherA", "Low -- High --");
    setText("weatherB", "Low -- High --");
    showIcon("weatherIconA", "fa-cloud");
    showIcon("weatherIconB", "fa-cloud");
    offsetA = Math.round(place.lon / 15) * 3600;
    offsetB = Math.round(other.lon / 15) * 3600;
  }
}


// clock
function drawClock(id) {
  let html = "";


  for (let i = 0; i < 12; i++) {
    html += '<line x1="0" y1="-125" x2="0" y2="-106" transform="rotate(' + (i * 30) + ')"/>';
  }

  html += '<line class="hand hour" x1="0" y1="-20" x2="0" y2="-85"/>';
  html += '<line class="hand minute" x1="0" y1="-20" x2="0" y2="-118"/>';

  document.querySelector("#" + id + " svg").innerHTML = html;
}

function updateClock(letter, offsetSeconds) {
  const clock = document.getElementById("clock" + letter);
  const time = new Date(Date.now() + offsetSeconds * 1000);
  const hours = time.getUTCHours();
  const minutes = time.getUTCMinutes();

  const hourAngle = (hours % 12) * 30 + minutes / 2;
  const minuteAngle = minutes * 6;
  clock.querySelector(".hour").setAttribute("transform", "rotate(" + hourAngle + ")");
  clock.querySelector(".minute").setAttribute("transform", "rotate(" + minuteAngle + ")");

  const hour12 = hours % 12 || 12;
  const ampm = hours < 12 ? "AM" : "PM";
  setText("time" + letter, hour12 + ":" + String(minutes).padStart(2, "0") + " " + ampm);
}

function updateClocks() {
  updateClock("A", offsetA);
  updateClock("B", offsetB);
}

drawClock("clockA");
drawClock("clockB");
updateClocks();
setInterval(updateClocks, 1000);



function formatLat(lat) {
  return "LAT " + Math.abs(lat).toFixed(6) + "° " + (lat >= 0 ? "N" : "S");
}

function formatLon(lon) {
  return "LONG " + Math.abs(lon).toFixed(6) + "° " + (lon >= 0 ? "E" : "W");
}



async function search(query) {
  const thisSearch = ++latestSearch;
  const input = document.getElementById("searchInput");

  try {
    showStatus("Searching...");
    unlockRadar();   


    const place = await findPlace(query);
    if (thisSearch !== latestSearch) return;

    if (place === null) {
      showStatus("Place not found. Try another name.");
      return;
    }


    lockRadar();
    input.value = "";                
    const other = getAntipode(place.lat, place.lon);


    setText("nameA", place.name);
    setText("nameB", guessOcean(other.lat, other.lon));
    setText("latA", formatLat(place.lat));
    setText("lonA", formatLon(place.lon));
    setText("latB", formatLat(other.lat));
    setText("lonB", formatLon(other.lon));

    const startZoom = getStartZoom(place.box);
    const zoomA = await findZoom(place.lat, place.lon, startZoom);
    const zoomB = await findZoom(other.lat, other.lon, startZoom);
    if (thisSearch !== latestSearch) return;

    views = {
      a: { lat: place.lat, lon: place.lon, zoom: zoomA },
      b: { lat: other.lat, lon: other.lon, zoom: zoomB }
    };
    showViews();
    showStatus("");

    findNameAt(other.lat, other.lon).then(function (name) {
      if (thisSearch === latestSearch) setText("nameB", name);
    });

    await showWeather(place, other);
    if (thisSearch !== latestSearch) return;
    updateClocks();

  } catch (error) {
    console.error(error);
    showStatus("Something went wrong: " + error.message);
  }
}


document.getElementById("searchForm").addEventListener("submit", function (event) {
  event.preventDefault();  

  const input = document.getElementById("searchInput");
  const query = input.value.trim();

  if (query !== "") {
    input.blur();
    search(query);
  }
});
