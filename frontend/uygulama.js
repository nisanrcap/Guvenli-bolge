// Menü: tıklanan bölümün panelini göster
document.querySelectorAll("nav button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("nav button, .panel").forEach((el) => el.classList.remove("active"));
    button.classList.add("active");
    document.getElementById(button.dataset.panel)?.classList.add("active");
  });
});

// Harita (başlangıç: Kocaeli)
const map = L.map("map").setView([40.77, 29.38], 15);

// Eski OpenStreetMap satırı yerine Google Haritalar katmanı:
L.tileLayer("https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
  maxZoom: 20,
  subdomains: ["mt0", "mt1", "mt2", "mt3"],
  attribution: "© Google Maps",
}).addTo(map);

// Haritaya tıklayınca koordinatı simülatör kutularına yaz
let marker;
map.on("click", (e) => {
  const { lat, lng } = e.latlng;
  if (marker) marker.setLatLng(e.latlng);
  else marker = L.circleMarker(e.latlng, { radius: 8, fillOpacity: 1 }).addTo(map);

  const latInput = document.getElementById("lat");
  const lonInput = document.getElementById("lon");
  if (latInput && lonInput) {
    latInput.value = lat.toFixed(6);
    lonInput.value = lng.toFixed(6);
  }
  document.getElementById("status").textContent =
    `Seçilen nokta: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
});