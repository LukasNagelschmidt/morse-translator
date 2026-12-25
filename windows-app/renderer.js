// ==========================================
// MORSE TRANSLATOR - WINDOWS
// WLAN + BLUETOOTH
// ==========================================

const SERVICE_UUID =
    "7c2e0001-7d7a-4b2a-9c2a-6b6f4a1a0001";

const CHARACTERISTIC_UUID =
    "7c2e0002-7d7a-4b2a-9c2a-6b6f4a1a0001";

let connected = false;
let polling = false;
let pollTimer = null;

let bluetoothDevice = null;
let bluetoothCharacteristic = null;

// Elemente
const ipInput = document.getElementById("ipAddress");
const wifiButton = document.getElementById("wifiButton");
const wifiMessage = document.getElementById("wifiMessage");

const bluetoothButton = document.getElementById("bluetoothButton");
const bluetoothMessage = document.getElementById("bluetoothMessage");

// ==========================================
// NAVIGATION
// ==========================================

function showPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active");
    });

    document.querySelectorAll(".nav-item").forEach(button => {
        button.classList.remove("active");
    });

    const page = document.getElementById(pageId);
    if (!page) return;

    page.classList.add("active");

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

// ==========================================
// VERBINDUNGSSTATUS
// ==========================================

function updateConnectionStatus(isConnected, message = "") {
    connected = isConnected;

    const dots = [
        document.getElementById("sidebarDot"),
        document.getElementById("topDot")
    ];

    dots.forEach(dot => {
        if (!dot) return;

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

// ==========================================
// DASHBOARD
// ==========================================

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

// ==========================================
// WLAN
// ==========================================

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

ipInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        connectWifi();
    }
});

function startPolling() {
    stopPolling();
    polling = true;

    async function update() {
        if (!polling) return;

        try {
            const data = await window.morseAPI.getStatus(
                ipInput.value.trim()
            );

            if (data.error) {
                throw new Error(data.error);
            }

            updateConnectionStatus(true);
            updateDashboard(data);

        } catch (error) {
            updateConnectionStatus(
                false,
                "WLAN-Verbindung unterbrochen."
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

// ==========================================
// BLUETOOTH VERBINDEN
// ==========================================

async function connectBluetooth() {

    if (!navigator.bluetooth) {
        bluetoothMessage.textContent =
            "Bluetooth wird von dieser Electron-Version nicht unterstützt.";
        return;
    }

    bluetoothButton.disabled = true;
    bluetoothButton.textContent = "Suche ESP32 ...";

    bluetoothMessage.textContent =
        "Suche nach Morse Translator ...";

    try {
        bluetoothDevice = await navigator.bluetooth.requestDevice({
            filters: [
                {
                    services: [SERVICE_UUID]
                }
            ]
        });

        bluetoothMessage.textContent =
            "Verbinde mit " + bluetoothDevice.name + " ...";

        bluetoothDevice.removeEventListener(
            "gattserverdisconnected",
            onBluetoothDisconnected
        );

        bluetoothDevice.addEventListener(
            "gattserverdisconnected",
            onBluetoothDisconnected
        );

        const server = await bluetoothDevice.gatt.connect();

        const service = await server.getPrimaryService(
            SERVICE_UUID
        );

        bluetoothCharacteristic =
            await service.getCharacteristic(
                CHARACTERISTIC_UUID
            );

        await bluetoothCharacteristic.startNotifications();

        bluetoothCharacteristic.addEventListener(
            "characteristicvaluechanged",
            onBluetoothData
        );

        updateBluetoothStatus(true);

        bluetoothMessage.textContent =
            "✓ Bluetooth erfolgreich verbunden";

        bluetoothButton.textContent = "Verbunden";
        bluetoothButton.disabled = false;

    } catch (error) {
        console.error("Bluetooth-Fehler:", error);

        bluetoothMessage.textContent =
            "Fehler: " + error.message;

        updateBluetoothStatus(false);

        bluetoothButton.textContent = "Erneut verbinden";
        bluetoothButton.disabled = false;
    }
}

// ==========================================
// BLUETOOTH DATEN EMPFANGEN
// ==========================================

function onBluetoothData(event) {
    try {
        const value = event.target.value;
        const decoder = new TextDecoder("utf-8");
        const jsonText = decoder.decode(value);
        const data = JSON.parse(jsonText);

        updateDashboard(data);

    } catch (error) {
        console.error(
            "Fehler beim Lesen der Bluetooth-Daten:",
            error
        );
    }
}

// ==========================================
// BLUETOOTH STATUS
// ==========================================

function updateBluetoothStatus(isConnected) {

    const status = document.getElementById("bluetoothStatus");

    if (!status) return;

    // Statusanzeige neu aufbauen
    status.innerHTML = isConnected
        ? '<span class="status-dot online"></span> Bluetooth verbunden'
        : '<span class="status-dot offline"></span> Bluetooth nicht verbunden';

    // Wichtig: Punkt ERST NACH innerHTML neu suchen!
    const dot = status.querySelector(".status-dot");

    if (dot) {
        dot.classList.toggle("online", isConnected);
        dot.classList.toggle("offline", !isConnected);
    }

    if (isConnected) {
        document.getElementById("topStatus").textContent = "Bluetooth";
        document.getElementById("sidebarStatus").textContent = "Verbunden";
    } else if (!connected) {
        document.getElementById("topStatus").textContent = "Offline";
        document.getElementById("sidebarStatus").textContent = "Nicht verbunden";
    }
}

// ==========================================
// BLUETOOTH GETRENNT
// ==========================================

function onBluetoothDisconnected() {
    updateBluetoothStatus(false);

    bluetoothMessage.textContent =
        "Bluetooth-Verbindung getrennt.";

    bluetoothButton.textContent =
        "Erneut verbinden";
}

// ==========================================
// BLUETOOTH BUTTON
// ==========================================

bluetoothButton.addEventListener(
    "click",
    connectBluetooth
);

// ==========================================
// START
// ==========================================

updateConnectionStatus(false);
updateBluetoothStatus(false);

// ==========================================
// APP-VERSION ANZEIGEN
// ==========================================

async function updateAppVersion() {
    try {
        const info = await window.morseAPI.getAppInfo();

        document.getElementById("sidebarVersion").textContent =
            "VERSION " + info.version;

        document.getElementById("settingsVersion").textContent =
            "Version " + info.version;

    } catch (error) {
        console.error("Versionsnummer konnte nicht geladen werden:", error);
    }
}

updateAppVersion();

showPage("dashboard");
