const $ = (id) => document.getElementById(id);

// Menü
document.querySelectorAll("nav button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("nav button, .panel").forEach((el) => el.classList.remove("active"));
    button.classList.add("active");
    $(button.dataset.panel)?.classList.add("active");
  });
});

// Harita
// Harita (başlangıç: Kocaeli)
const map = L.map("map").setView([40.77, 29.38], 15);

// Eski OpenStreetMap satırı yerine Google Haritalar katmanı:
L.tileLayer("https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
  maxZoom: 20,
  subdomains: ["mt0", "mt1", "mt2", "mt3"],
  attribution: "© Google Maps",
}).addTo(map);

let timer;
let drawing = false;
const device = () => $("deviceName").value.trim();

async function api(path, body) {
  const response = await fetch("/api" + path, {
    method: body ? "POST" : "GET",
    headers: { "X-Api-Key": $("apiKey").value, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error("İstek başarısız: " + response.status);
  return response.status === 204 ? null : response.json();
}

// Bölgeleri, son konumu ve uyarıları ekrana çiz
async function refresh() {
  const query = "?device=" + encodeURIComponent(device());
  const [zones, last, alerts] = await Promise.all([
    api("/zones" + query),
    api("/locations/last" + query),
    api("/alerts" + query),
  ]);

  layer.clearLayers();
  zones.forEach((z) => L.circle([z.lat, z.lon], { radius: z.radius, color: "#16b887" }).addTo(layer));

  if (last) {
    const color = last.outside ? "#d64545" : "#3b7ddd";
    L.circleMarker([last.lat, last.lon], { radius: 8, color, fillOpacity: 1 }).addTo(layer);
  }
  $("status").textContent = !last ? "Henüz konum alınmadı"
    : last.outside ? "⚠ Cihaz güvenli bölge DIŞINDA!" : "Cihaz güvende";

  $("alertList").replaceChildren(...alerts.map((a) => {
    const li = document.createElement("li");
    li.textContent = `${new Date(a.time + (a.time.endsWith("Z") ? "" : "Z")).toLocaleString("tr-TR")} - bölge dışına çıkıldı`;
    return li;
  }));
}

const showError = (error) => ($("status").textContent = error.message);

$("connect").addEventListener("click", async () => {
  clearInterval(timer);

  if (location.protocol === "file:") {
    alert("Sayfayı dosyadan açmışsın. Adres çubuğuna http://localhost:5000 yaz.");
    return;
  }
  if (!$("apiKey").value) {
    alert("API anahtarını yaz.");
    return;
  }

  try {
    await refresh();
    timer = setInterval(() => refresh().catch(showError), 3000);
    alert("✅ Bağlantı başarılı!");
  } catch (error) {
    let reason = error.message;
    if (error.message.includes("401")) reason = "API anahtarı yanlış.";
    else if (error instanceof TypeError) reason = "Sunucuya ulaşılamıyor veya kodda hata var: " + error.message;
    alert("❌ Bağlanamadı\n" + reason);
  }
});

$("addZone").addEventListener("click", () => {
  drawing = true;
  $("status").textContent = "Bölgenin merkezi için haritaya tıklayın";
});

map.on("click", async (e) => {
  const { lat, lng } = e.latlng;
  if (!drawing) {
    $("lat").value = lat.toFixed(6);
    $("lon").value = lng.toFixed(6);
    return;
  }
  drawing = false;
  try {
    await api("/zones", {
      device: device(),
      name: $("zoneName").value,
      lat,
      lon: lng,
      radius: Number($("radius").value),
    });
    await refresh();
  } catch (error) {
    showError(error);
  }
});

$("send").addEventListener("click", async () => {
  try {
    await api("/locations", { device: device(), lat: Number($("lat").value), lon: Number($("lon").value) });
    await refresh();
  } catch (error) {
    showError(error);
  }
});