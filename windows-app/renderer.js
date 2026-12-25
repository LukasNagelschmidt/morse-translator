// ==========================================
// MORSE TRANSLATOR - WINDOWS RENDERER
// ==========================================

let connected = false;
let polling = false;
let pollTimer = null;

// Elemente
const ipInput = document.getElementById("ipAddress");
const wifiButton = document.getElementById("wifiButton");
const wifiMessage = document.getElementById("wifiMessage");

// Navigation
function showPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active");
    });

    document.querySelectorAll(".nav-item").forEach(button => {
        button.classList.remove("active");
    });

    document.getElementById(pageId).classList.add("active");

    const navButton = document.querySelector(
        `.nav-item[data-page="${pageId}"]`
    );

    if (navButton) {
        navButton.classList.add("active");
    }

    const titles = {
        dashboard: "Übersicht",
        connection: "Verbindung",
        history: "Verlauf",
        settings: "Einstellungen"
    };

    document.getElementById("pageTitle").textContent = titles[pageId];
    document.getElementById("breadcrumb").textContent =
        titles[pageId].toUpperCase();
}

document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.page);
    });
});

// Verbindungsstatus
function updateConnectionStatus(isConnected, message = "") {
    connected = isConnected;

    const dots = [
        document.getElementById("sidebarDot"),
        document.getElementById("topDot")
    ];

    dots.forEach(dot => {
        dot.classList.toggle("online", isConnected);
        dot.classList.toggle("offline", !isConnected);
    });

    document.getElementById("sidebarStatus").textContent =
        isConnected ? "Verbunden" : "Nicht verbunden";

    document.getElementById("topStatus").textContent =
        isConnected ? "Online" : "Offline";

    document.getElementById("connectionText").textContent =
        isConnected ? "ESP32 verbunden" : "Nicht verbunden";

    document.getElementById("connectionDescription").textContent =
        message || (
            isConnected
                ? "Die Verbindung zum ESP32 ist aktiv."
                : "Verbinde dich über die Verbindungseinstellungen."
        );

    wifiMessage.textContent = isConnected
        ? "✓ Verbindung erfolgreich"
        : (message || "Noch nicht verbunden");

    wifiMessage.style.color = isConnected
        ? "#42d69b"
        : "#8997ad";
}

// WLAN verbinden
async function connectWifi() {
    const ipAddress = ipInput.value.trim();

    if (!ipAddress) {
        updateConnectionStatus(false, "Bitte eine IP-Adresse eingeben.");
        return;
    }

    wifiButton.disabled = true;
    wifiButton.textContent = "Verbinde ...";

    try {
        const data = await window.morseAPI.getStatus(ipAddress);

        if (data.error) {
            throw new Error(data.error);
        }

        updateConnectionStatus(true);
        updateDashboard(data);

        startPolling();

    } catch (error) {
        stopPolling();

        updateConnectionStatus(
            false,
            "Verbindung fehlgeschlagen: " + error.message
        );
    } finally {
        wifiButton.disabled = false;
        wifiButton.textContent = "Mit WLAN verbinden";
    }
}

wifiButton.addEventListener("click", connectWifi);

// Live-Daten anzeigen
function updateDashboard(data) {
    document.getElementById("morse").textContent =
        data.morse || "—";

    document.getElementById("word").textContent =
        data.word || "—";

    document.getElementById("sentence").textContent =
        data.sentence || "Noch kein Satz vorhanden";

    document.getElementById("last").textContent =
        data.last || "Noch keine Übertragung";

    document.getElementById("historyList").textContent =
        data.history || "Noch keine Einträge vorhanden.";
}

// Regelmäßige Aktualisierung
function startPolling() {
    stopPolling();

    polling = true;

    async function update() {
        if (!polling) return;

        try {
            const ipAddress = ipInput.value.trim();
            const data = await window.morseAPI.getStatus(ipAddress);

            if (data.error) {
                throw new Error(data.error);
            }

            updateConnectionStatus(true);
            updateDashboard(data);

        } catch (error) {
            updateConnectionStatus(
                false,
                "Verbindung unterbrochen. Versuche erneut ..."
            );
        }

        if (polling) {
            pollTimer = setTimeout(update, 500);
        }
    }

    pollTimer = setTimeout(update, 500);
}

function stopPolling() {
    polling = false;

    if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
    }
}

// Enter-Taste im IP-Feld
ipInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        connectWifi();
    }
});

// Start
updateConnectionStatus(false);
showPage("dashboard");
