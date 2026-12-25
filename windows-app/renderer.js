
// ==========================================
// MORSE TRANSLATOR - WINDOWS
// WLAN + BLUETOOTH + UPDATES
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

// ==========================================
// ELEMENTE
// ==========================================

const ipInput = document.getElementById("ipAddress");
const wifiButton = document.getElementById("wifiButton");
const wifiMessage = document.getElementById("wifiMessage");

const bluetoothButton = document.getElementById("bluetoothButton");
const bluetoothMessage = document.getElementById("bluetoothMessage");

// Update-Elemente
const installedVersion = document.getElementById("installedVersion");
const availableVersion = document.getElementById("availableVersion");
const updateDescription = document.getElementById("updateDescription");
const updateStatus = document.getElementById("updateStatus");
const checkUpdatesButton = document.getElementById("checkUpdatesButton");
const updateMessage = document.getElementById("updateMessage");
const updateProgressContainer = document.getElementById("updateProgressContainer");
const updateProgress = document.getElementById("updateProgress");
const updateProgressText = document.getElementById("updateProgressText");
const installUpdateButton = document.getElementById("installUpdateButton");

let currentUpdateState = "idle";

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
        updates: "Updates",
        settings: "Einstellungen"
    };

    document.getElementById("pageTitle").textContent =
        titles[pageId] || "Morse Translator";

    document.getElementById("breadcrumb").textContent =
        (titles[pageId] || "Morse Translator").toUpperCase();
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

    status.innerHTML = isConnected
        ? '<span class="status-dot online"></span> Bluetooth verbunden'
        : '<span class="status-dot offline"></span> Bluetooth nicht verbunden';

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
// APP-VERSION ANZEIGEN
// ==========================================

async function updateAppVersion() {
    try {
        const info = await window.morseAPI.getAppInfo();

        document.getElementById("sidebarVersion").textContent =
            "VERSION " + info.version;

        document.getElementById("settingsVersion").textContent =
            "Version " + info.version;

        if (installedVersion) {
            installedVersion.textContent = info.version;
        }

    } catch (error) {
        console.error("Versionsnummer konnte nicht geladen werden:", error);

        if (installedVersion) {
            installedVersion.textContent = "Nicht verfügbar";
        }
    }
}

// ==========================================
// UPDATE-STATUS ANZEIGEN
// ==========================================

function handleUpdateStatus(data) {
    if (!data || !data.status) return;

    currentUpdateState = data.status;

    if (data.version && availableVersion) {
        availableVersion.textContent = data.version;
    }

    if (updateProgressContainer) {
        updateProgressContainer.hidden = true;
    }

    if (installUpdateButton) {
        installUpdateButton.hidden = true;
    }

    if (checkUpdatesButton) {
        checkUpdatesButton.disabled = false;
        checkUpdatesButton.textContent = "Erneut nach Updates suchen";
    }

    switch (data.status) {

        case "checking":
            updateStatus.textContent = "Suche läuft";
            updateDescription.textContent =
                "Es wird nach einer neuen Version gesucht.";
            updateMessage.textContent =
                "Bitte warte einen Moment ...";

            checkUpdatesButton.disabled = true;
            checkUpdatesButton.textContent = "Suche läuft ...";
            break;

        case "available":
            updateStatus.textContent = "Update verfügbar";
            updateDescription.textContent =
                "Eine neue Version wurde gefunden und wird heruntergeladen.";
            updateMessage.textContent =
                "Neue Version " + (data.version || "") + " gefunden.";
            break;

        case "not-available":
            updateStatus.textContent = "Aktuell";
            updateDescription.textContent =
                "Du verwendest bereits die neueste Version.";
            updateMessage.textContent =
                "Es ist kein Update verfügbar.";
            break;

        case "downloading":
            updateStatus.textContent = "Download läuft";
            updateDescription.textContent =
                "Das Update wird heruntergeladen.";

            updateProgressContainer.hidden = false;

            const percent = Math.max(
                0,
                Math.min(100, Math.round(data.percent || 0))
            );

            updateProgress.value = percent;
            updateProgressText.textContent =
                percent + " % heruntergeladen";

            checkUpdatesButton.disabled = true;
            checkUpdatesButton.textContent = "Download läuft ...";
            break;

        case "downloaded":
            updateStatus.textContent = "Update bereit";
            updateDescription.textContent =
                "Das Update wurde vollständig heruntergeladen.";

            updateMessage.textContent =
                "Version " + (data.version || "") +
                " kann jetzt installiert werden.";

            updateProgressContainer.hidden = false;
            updateProgress.value = 100;
            updateProgressText.textContent =
                "Download abgeschlossen – 100 %";

            installUpdateButton.hidden = false;
            checkUpdatesButton.disabled = true;
            break;

        case "error":
            updateStatus.textContent = "Fehler";
            updateDescription.textContent =
                "Bei der Update-Suche ist ein Fehler aufgetreten.";

            updateMessage.textContent =
                data.message || "Unbekannter Update-Fehler.";

            checkUpdatesButton.disabled = false;
            break;
    }
}

// ==========================================
// UPDATE-SUCHE
// ==========================================

async function checkForUpdates() {
    if (!checkUpdatesButton) return;

    checkUpdatesButton.disabled = true;
    checkUpdatesButton.textContent = "Suche läuft ...";

    updateStatus.textContent = "Suche läuft";
    updateDescription.textContent =
        "Verbindung zum Update-Server wird hergestellt.";

    updateMessage.textContent =
        "Bitte warte einen Moment ...";

    availableVersion.textContent = "Wird geprüft ...";

    updateProgressContainer.hidden = true;
    installUpdateButton.hidden = true;

    try {
        const result = await window.morseAPI.checkForUpdates();

        if (!result.success) {
            handleUpdateStatus({
                status: "error",
                message: result.message
            });
            return;
        }

        if (result.version) {
            availableVersion.textContent = result.version;
        }

    } catch (error) {
        handleUpdateStatus({
            status: "error",
            message: error.message
        });
    }
}

// ==========================================
// UPDATE INSTALLIEREN
// ==========================================

async function installUpdate() {
    try {
        installUpdateButton.disabled = true;
        installUpdateButton.textContent = "Starte neu ...";

        const success = await window.morseAPI.installUpdate();

        if (!success) {
            throw new Error("Update kann momentan nicht installiert werden.");
        }

    } catch (error) {
        console.error("Installationsfehler:", error);

        updateMessage.textContent =
            "Installationsfehler: " + error.message;

        installUpdateButton.disabled = false;
        installUpdateButton.textContent =
            "Jetzt neu starten und aktualisieren";
    }
}

// ==========================================
// UPDATE-EVENTS EMPFANGEN
// ==========================================

if (window.morseAPI.onUpdateStatus) {
    window.morseAPI.onUpdateStatus(handleUpdateStatus);
}

if (checkUpdatesButton) {
    checkUpdatesButton.addEventListener(
        "click",
        checkForUpdates
    );
}

if (installUpdateButton) {
    installUpdateButton.addEventListener(
        "click",
        installUpdate
    );
}

// ==========================================
// START
// ==========================================

updateConnectionStatus(false);
updateBluetoothStatus(false);

updateAppVersion();

showPage("dashboard");
