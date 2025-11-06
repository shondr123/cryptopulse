const apiCoins = "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd";
const apiCoinInfo = id => `https://api.coingecko.com/api/v3/coins/${id}`;
const apiReports = syms => `https://min-api.cryptocompare.com/data/pricemulti?tsyms=USD,EUR,ILS&fsyms=${syms}`;
const localSnapshotURL = "currencies.json"; 

const coinsContainer = document.getElementById("coinsContainer");
const searchInput = document.getElementById("searchInput");
const pageLoader = document.getElementById("loader");
const chartLoader = document.getElementById("chartLoader");
const chartEl = document.getElementById("reportChart");

let coins = [];
let selectedCoins = JSON.parse(localStorage.getItem("selectedCoins")) || [];
let currentCurrency = (localStorage.getItem("currency") || "USD").toUpperCase();

let SNAPSHOT = null;
async function getSnapshot() {
  if (SNAPSHOT) return SNAPSHOT;
  try {
    const res = await fetch(localSnapshotURL, { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    SNAPSHOT = await res.json();
  } catch {
    SNAPSHOT = null;
  }
  return SNAPSHOT;
}

function pick(obj, keys) {
  for (const k of keys) if (obj && obj[k] != null) return obj[k];
  return undefined;
}
function readPriceObj(s) {
  const price = pick(s, ["price", "prices", "market_data", "current_price"]) || {};
  return {
    USD: pick(price, ["USD", "usd", "current_price_usd", "value_usd"]) ?? s.USD ?? s.usd,
    EUR: pick(price, ["EUR", "eur", "current_price_eur", "value_eur"]) ?? s.EUR ?? s.eur,
    ILS: pick(price, ["ILS", "ils", "current_price_ils", "value_ils"]) ?? s.ILS ?? s.ils,
  };
}
function normalizeCoinFromSnapshot(s) {
  const prices = readPriceObj(s);
  const id = s.id || s.coin_id || s.symbol || "";
  const symbol = (s.symbol || s.ticker || id || "").toString().toUpperCase();
  return {
    id: String(id).toLowerCase(),
    symbol,
    name: s.name || symbol,
    image: s.image || s.logo || "https://via.placeholder.com/64?text=?",
    current_price: prices.USD ?? 0,
    __prices: prices,
  };
}
function findSnapshotByIdOrSymbol(idOrSym) {
  if (!SNAPSHOT) return null;
  const q = idOrSym.toString().toLowerCase();
  let row = SNAPSHOT.find(x => (x.id || "").toString().toLowerCase() === q);
  if (row) return normalizeCoinFromSnapshot(row);
  row = SNAPSHOT.find(x => (x.symbol || x.ticker || "").toString().toLowerCase() === q);
  if (row) return normalizeCoinFromSnapshot(row);
  return null;
}

if (coinsContainer) {
  if (pageLoader) pageLoader.style.display = "flex";

  fetch(apiCoins)
    .then(r => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    })
    .then(d => {
      coins = d;
      displayCoins(coins);
      if (pageLoader) pageLoader.style.display = "none";
    })
    .catch(async () => {
      const snap = await getSnapshot();
      if (snap) {
        coins = snap.map(normalizeCoinFromSnapshot);
        displayCoins(coins);
      }
      if (pageLoader) pageLoader.style.display = "none";
    });

  if (searchInput) {
    searchInput.addEventListener("input", e => {
      const v = e.target.value.toLowerCase();
      const filtered = coins.filter(
        c => c.name.toLowerCase().includes(v) || c.symbol.toLowerCase().includes(v)
      );
      displayCoins(filtered);
    });
  }
}

function displayCoins(list) {
  coinsContainer.innerHTML = "";
  list.forEach(c => {
    const checked = selectedCoins.includes(c.symbol.toUpperCase()) ? "checked" : "";
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-inner">
        <!-- FRONT -->
        <div class="card-face card-front">
          <img src="${c.image}" alt="${c.name}">
          <h3>${c.symbol.toUpperCase()}</h3>
          <p>${c.name}</p>

          <div class="card-actions">
            <button data-tooltip="Flip for details" onclick="flipCard('${c.id}', this)">More Info</button>
            <label class="switch" 
       data-tooltip="${checked ? `Remove ${c.symbol.toUpperCase()} from live report` : `Add ${c.symbol.toUpperCase()} to live report`}">
  <input aria-label="Choose ${c.symbol.toUpperCase()}" 
         type="checkbox" 
         onchange="toggleCoin('${c.symbol}', this)" ${checked}>
  <span class="slider"></span>
</label>

          </div>
        </div>

        <!-- BACK -->
        <div class="card-face card-back">
          <div class="back-content">
            <div class="row"><span>Loading…</span></div>
          </div>
          <div class="back-actions">
            <button class="btn" data-tooltip="Return to overview" onclick="flipBack(this)">Back</button>
          </div>
        </div>
      </div>
    `;
    coinsContainer.appendChild(card);
  });
}



window.flipCard = async function flipCard(id, btn) {
  const card = btn.closest(".card");
  const back = card.querySelector(".card-back .back-content");

  if (card.classList.contains("flipped")) {
    card.classList.remove("flipped");
    return;
  }

  back.innerHTML = `<div class="row"><span>Loading…</span></div>`;
  card.classList.add("flipped");

  try {
    const r = await fetch(apiCoinInfo(id));
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    const usd = data.market_data?.current_price?.usd;
    const eur = data.market_data?.current_price?.eur;
    const ils = data.market_data?.current_price?.ils;
    const change = data.market_data?.price_change_percentage_24h;

    back.innerHTML = `
      <h4>${data.name}</h4>
      <div class="row"><span>USD</span><strong>$${usd}</strong></div>
      <div class="row"><span>EUR</span><strong>€${eur}</strong></div>
      <div class="row"><span>ILS</span><strong>₪${ils}</strong></div>
      <div class="row"><span>24h</span>
        <strong style="color:${(change ?? 0) >= 0 ? '#39ff14' : '#ff5470'}">${change?.toFixed(2) ?? "n/a"}%</strong>
      </div>
      <div class="muted">Live data</div>
    `;
  } catch {
    try {
      await getSnapshot();
      const snapRow = findSnapshotByIdOrSymbol(id);
      if (snapRow) {
        const price = snapRow.price || snapRow.prices || snapRow.market_data?.current_price || snapRow.__prices || {};
        const USD = price.USD ?? price.usd ?? snapRow.USD ?? snapRow.usd;
        const EUR = price.EUR ?? price.eur ?? snapRow.EUR ?? snapRow.eur;
        const ILS = price.ILS ?? price.ils ?? snapRow.ILS ?? snapRow.ils;
        back.innerHTML = `
          <h4>${snapRow.name || (snapRow.symbol || "").toUpperCase()}</h4>
          <div class="row"><span>USD</span><strong>${USD!=null?`$${USD}`:"-"}</strong></div>
          <div class="row"><span>EUR</span><strong>${EUR!=null?`€${EUR}`:"-"}</strong></div>
          <div class="row"><span>ILS</span><strong>${ILS!=null?`₪${ILS}`:"-"}</strong></div>
          <div class="row"><span>24h</span><strong class="muted">n/a (snapshot)</strong></div>
          <div class="muted">Snapshot: currencies.json</div>
        `;
      } else {
        back.innerHTML = `<div class="row"><span>Failed to load</span></div>`;
      }
    } catch {
      back.innerHTML = `<div class="row"><span>Failed to load</span></div>`;
    }
  }
};

window.flipBack = function flipBack(el) {
  const card = el.closest(".card");
  card.classList.remove("flipped");
};

document.addEventListener("click", (e) => {
  const inside = e.target.closest(".card");
  if (!inside) document.querySelectorAll(".card.flipped").forEach(c => c.classList.remove("flipped"));
});

window.toggleCoin = function toggleCoin(symbol, checkbox) {
  symbol = symbol.toUpperCase();
  const label = checkbox.closest(".switch"); 

  if (selectedCoins.includes(symbol)) {
    selectedCoins = selectedCoins.filter(s => s !== symbol);
    if (label) label.setAttribute("data-tooltip", `Add ${symbol} to live report`);
  } else {
    if (selectedCoins.length >= 5) {
      checkbox.checked = false;
      showDialog(symbol);
      return;
    }
    selectedCoins.push(symbol);
    if (label) label.setAttribute("data-tooltip", `Remove ${symbol} from live report`);
  }

  localStorage.setItem("selectedCoins", JSON.stringify(selectedCoins));
  resetReportLoader();
  if (coins.length) displayCoins(coins);
};


function showDialog(newSymbol) {
  const overlay = document.createElement("div");
  overlay.className = "dialog-overlay";
  overlay.innerHTML = `
    <div class="dialog-box">
      <h3>You can select up to 5 coins only</h3>
      <p>Choose one to remove:</p>
      <div class="dialog-options">
        ${selectedCoins.map(sym => `<label><input type="radio" name="removeCoin" value="${sym}"> ${sym}</label>`).join("")}
      </div>
      <div class="dialog-actions">
        <button id="confirmRemove">Replace</button>
        <button id="cancelDialog">Cancel</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.getElementById("cancelDialog").onclick = () => overlay.remove();
  document.getElementById("confirmRemove").onclick = () => {
    const chosen = overlay.querySelector('input[name="removeCoin"]:checked');
    if (chosen) {
      const removeSym = chosen.value;
      selectedCoins = selectedCoins.filter(s => s !== removeSym);
      selectedCoins.push(newSymbol);
      localStorage.setItem("selectedCoins", JSON.stringify(selectedCoins));
      overlay.remove();
      if (coins.length) displayCoins(coins);
      resetReportLoader();
    }
  };
}

function formatCurrency(v, ccy) {
  if (v == null) return "";
  if (ccy === "USD") return `$${v}`;
  if (ccy === "EUR") return `€${v}`;
  if (ccy === "ILS") return `₪${v}`;
  return `${v} ${ccy}`;
}
function getRandomColor() {
  return `hsl(${Math.floor(Math.random() * 360)},70%,50%)`;
}

if (chartEl) {
  if (window.ChartDataLabels) {
    Chart.register(ChartDataLabels);
  }

  const ctx = chartEl.getContext("2d");
  const chart = new Chart(ctx, {
    type: "line",
    data: { labels: [], datasets: [] },
    options: {
      responsive: true,
      animation: false,
      interaction: { mode: "nearest", intersect: false },
      plugins: {
        legend: { labels: { color: "#fff" } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.raw, currentCurrency)}`
          }
        },
        datalabels: window.ChartDataLabels
          ? {
              formatter: (v) => formatCurrency(v, currentCurrency),
              align: "top",
              anchor: "end",
              offset: 4,
              color: "#fff",
              backgroundColor: "rgba(33,38,45,.9)",
              borderRadius: 6,
              padding: { left: 6, right: 6, top: 2, bottom: 2 },
              clip: true
            }
          : false
      },
      scales: { x: { ticks: { color: "#fff" } }, y: { ticks: { color: "#fff" } } },
      elements: { line: { tension: 0.25 }, point: { radius: 3, hoverRadius: 5 } }
    }
  });

  const ccyButtons = document.querySelectorAll("[data-ccy]");
  ccyButtons.forEach(btn => {
    if (btn.dataset.ccy.toUpperCase() === currentCurrency) btn.classList.add("active");
    btn.addEventListener("click", () => {
      ccyButtons.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentCurrency = btn.dataset.ccy.toUpperCase();
      localStorage.setItem("currency", currentCurrency);
      chart.data.labels.length = 0;
      chart.data.datasets.length = 0;
      chart.update("none");
      resetReportLoader();
      fetchAndRenderOnce();
    });
  });

  let firstLoad = true;
  let polling = null;

  async function fetchAndRenderOnce() {
    if (!selectedCoins.length) {
      if (chartLoader) chartLoader.style.display = "none";
      firstLoad = false;
      return;
    }
    if (firstLoad && chartLoader) chartLoader.style.display = "flex";

    let liveOK = true;
    let data = null;
    try {
      const res = await fetch(apiReports(selectedCoins.join(",")));
      if (!res.ok) throw new Error(res.status);
      data = await res.json();
    } catch {
      liveOK = false;
    }

    const time = new Date().toLocaleTimeString();
    chart.data.labels.push(time);
    if (chart.data.labels.length > 10) chart.data.labels.shift();

    if (liveOK && data) {
      Object.keys(data).forEach(sym => {
        let ds = chart.data.datasets.find(d => d.label === sym);
        if (!ds) {
          ds = { label: sym, data: [], borderColor: getRandomColor(), fill: false, pointRadius: 3, pointHoverRadius: 5 };
          chart.data.datasets.push(ds);
        }
        ds.data.push(data[sym][currentCurrency]);
        if (ds.data.length > 10) ds.data.shift();
      });
    } else {
      const snap = await getSnapshot();
      selectedCoins.forEach(sym => {
        const row = snap ? findSnapshotByIdOrSymbol(sym) : null;
        const prices = row?.__prices || {};
        const value = prices[currentCurrency] ?? null;
        let ds = chart.data.datasets.find(d => d.label === sym);
        if (!ds) {
          ds = { label: sym, data: [], borderColor: getRandomColor(), fill: false, pointRadius: 3, pointHoverRadius: 5 };
          chart.data.datasets.push(ds);
        }
        ds.data.push(value);
        if (ds.data.length > 10) ds.data.shift();
      });
    }

    chart.update("none");
    if (chartLoader) chartLoader.style.display = "none";
    firstLoad = false;
  }

  function startPolling() {
    if (polling) clearInterval(polling);
    polling = setInterval(() => {
      fetchAndRenderOnce();
    }, 2000);
  }

  function resetReportLoader() {
    if (selectedCoins.length > 0) {
      firstLoad = true;
      if (chartLoader) chartLoader.style.display = "flex";
    } else {
      firstLoad = false;
      if (chartLoader) chartLoader.style.display = "none";
    }
  }

  window.resetReportLoader = resetReportLoader;

  fetchAndRenderOnce().then(() => startPolling());
}

function resetReportLoader() {
  if (chartLoader) chartLoader.style.display = "flex";
}

(function () {
  const bg = document.querySelector(".parallax-bg");
  if (!bg) return;
  const onScroll = () => {
    const y = window.scrollY * 0.2;
    bg.style.transform = `translateY(${y}px)`;
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
})();
