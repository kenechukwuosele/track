const el = (id) => document.getElementById(id),
  statusLine = el("status"),
  results = el("results"),
  selection = el("selection"),
  query = el("query");
let map, marker, here, pending;
const message = (text) => {
  statusLine.textContent = text;
};
const timeout = setTimeout(
  () =>
    message(
      "Map is taking longer than expected. Reload or try a place search.",
    ),
  16000,
);
window.gm_authFailure = () => {
  clearTimeout(timeout);
  message(
    "Google could not authorize this map. Place search is still available.",
  );
};
window.loadGoogleMaps = (url) => {
  const script = document.createElement("script");
  script.src = url;
  script.async = true;
  script.onerror = () => {
    clearTimeout(timeout);
    message("Could not load Google Maps. Check your connection.");
  };
  document.head.appendChild(script);
};
window.initMap = () => {
  clearTimeout(timeout);
  map = new google.maps.Map(el("map"), {
    center: { lat: 51.505, lng: -0.116 },
    zoom: 15,
    disableDefaultUI: true,
    gestureHandling: "greedy",
    clickableIcons: true,
    keyboardShortcuts: true,
    streetViewControl: false,
  });
  map.addListener("click", (event) => {
    if (event.placeId) return;
    reset();
    if (event.latLng)
      select({
        name: "Dropped pin",
        position: event.latLng.toJSON(),
        address: "",
        link:
          "https://www.google.com/maps/search/?api=1&query=" +
          encodeURIComponent(event.latLng.toUrlValue()),
      });
  });
  message("");
  if (pending) showMarker(pending);
};
function showMarker(p) {
  if (!p.position) return;
  if (!map) {
    pending = p;
    return;
  }
  marker?.setMap(null);
  marker = new google.maps.Marker({ map, position: p.position, title: p.name });
  map.setCenter(p.position);
  map.setZoom(17);
  if (innerHeight >= innerWidth) map.panBy(0, Math.round(innerHeight * 0.075));
}
function reset() {
  pending = null;
  marker?.setMap(null);
  marker = null;
  results.hidden = true;
  selection.hidden = true;
  message("");
  query.blur();
}
function credits(parent, place) {
  for (const item of place.credits || []) {
    const c = document.createElement(item.link ? "a" : "small");
    c.textContent = item.name;
    if (item.link) {
      c.href = item.link;
      c.rel = "noreferrer noopener";
      c.target = "_blank";
    }
    parent.append(c);
  }
}
function select(place) {
  reset();
  query.value = place.name;
  showMarker(place);
  selection.querySelector("h2").textContent = place.name;
  selection.querySelector("p").textContent = place.address;
  el("credits").replaceChildren();
  credits(el("credits"), place);
  el("open").hidden = !place.link;
  el("open").href = place.link || "#";
  selection.hidden = false;
}
el("close").onclick = () => {
  reset();
  query.value = "";
};
el("layer").onclick = () => {
  if (!map) return;
  const satellite = map.getMapTypeId() === "roadmap";
  map.setMapTypeId(satellite ? "hybrid" : "roadmap");
  el("layer").setAttribute("aria-pressed", String(satellite));
  el("layer").querySelector("span").textContent = satellite
    ? "Map"
    : "Satellite";
};
el("locate").onclick = () => {
  if (!map || !navigator.geolocation) {
    message("Location unavailable. Search by town instead.");
    return;
  }
  reset();
  message("Finding your location…");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      const position = { lat: coords.latitude, lng: coords.longitude };
      here?.setMap(null);
      here = new google.maps.Marker({
        map,
        position,
        title: "My location",
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: "#2475ed",
          fillOpacity: 1,
          strokeColor: "white",
          strokeWeight: 3,
        },
      });
      map.setCenter(position);
      map.setZoom(16);
      message("");
    },
    () =>
      message(
        "Location unavailable. Check Safari permissions or search by town.",
      ),
    { timeout: 12000, maximumAge: 30000 },
  );
};
query.addEventListener("input", () => {
  results.hidden = true;
  selection.hidden = true;
  message("");
});
el("search").onsubmit = async (event) => {
  event.preventDefault();
  const text = query.value.trim();
  if (el("submit").disabled) return;
  if (text.length < 3) {
    message("Enter at least three characters.");
    return;
  }
  reset();
  message("Searching Google Places…");
  el("submit").disabled = true;
  query.readOnly = true;
  try {
    const res = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: text }),
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      message(data.error || "Search unavailable.");
      return;
    }
    if (!data.places.length) {
      message("No matches. Try adding a town or city.");
      return;
    }
    message("");
    results.replaceChildren();
    for (const place of data.places) {
      const row = document.createElement("button");
      row.textContent = place.name;
      const address = document.createElement("small");
      address.textContent = place.address;
      row.append(address);
      row.onclick = () => select(place);
      results.append(row);
      credits(results, place);
    }
    const credit = document.createElement("small");
    credit.translate = false;
    credit.textContent = "Google Maps";
    credit.style.color = "#1f1f1f";
    results.append(credit);
    results.hidden = false;
    results.scrollTop = 0;
  } catch {
    message("Search unavailable. Reload to check your Vercel sign-in.");
  } finally {
    el("submit").disabled = false;
    query.readOnly = false;
  }
};
