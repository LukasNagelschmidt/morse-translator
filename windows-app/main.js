const {
    app,
    BrowserWindow,
    ipcMain,
    dialog
} = require("electron");

const path = require("path");
const { autoUpdater } = require("electron-updater");

let mainWindow;
let bluetoothCallback = null;

// ------------------------------------
// APP-INFORMATIONEN
// ------------------------------------

ipcMain.handle("app:getInfo", () => {
    return {
        name: "Morse Translator",
        version: app.getVersion()
    };
});

// ------------------------------------
// FENSTER ERSTELLEN
// ------------------------------------

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1000,
        minHeight: 700,
        title: "Morse Translator",
        backgroundColor: "#0b101c",
        autoHideMenuBar: true,

        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    mainWindow.loadFile("index.html");

    mainWindow.webContents.on(
        "select-bluetooth-device",
        (event, devices, callback) => {
            event.preventDefault();

            bluetoothCallback = callback;

            const device = devices.find(
                item => item.deviceName === "Morse Translator"
            );

            if (device) {
                callback(device.deviceId);
                bluetoothCallback = null;
            } else if (devices.length > 0) {
                mainWindow.webContents.send(
                    "bluetooth:devices",
                    devices.map(item => ({
                        id: item.deviceId,
                        name: item.deviceName || "Unbekanntes Gerät"
                    }))
                );
            }
        }
    );
}

// ------------------------------------
// BLUETOOTH
// ------------------------------------

ipcMain.handle("bluetooth:select", (event, deviceId) => {
    if (bluetoothCallback) {
        bluetoothCallback(deviceId);
        bluetoothCallback = null;
        return true;
    }

    return false;
});

// ------------------------------------
// WLAN
// ------------------------------------

ipcMain.handle("wifi:getStatus", async (event, ipAddress) => {
    try {
        if (
            typeof ipAddress !== "string" ||
            !/^(\d{1,3}\.){3}\d{1,3}$/.test(ipAddress)
        ) {
            throw new Error("Ungültige IP-Adresse");
        }

        const controller = new AbortController();
        const timeout = setTimeout(
            () => controller.abort(),
            3000
        );

        try {
            const response = await fetch(
                `http://${ipAddress}/status`,
                {
                    signal: controller.signal,
                    cache: "no-store"
                }
            );

            if (!response.ok) {
                throw new Error("ESP32 antwortet nicht");
            }

            return await response.json();
        } finally {
            clearTimeout(timeout);
        }
    } catch (error) {
        return {
            error: error.message || "Verbindung fehlgeschlagen"
        };
    }
});

// ------------------------------------
// AUTOMATISCHE UPDATES
// ------------------------------------

function setupAutoUpdates() {
    if (!app.isPackaged) {
        console.log("Updates werden im Entwicklungsmodus übersprungen.");
        return;
    }

    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on("checking-for-update", () => {
        console.log("Suche nach Updates...");
    });

    autoUpdater.on("update-available", () => {
        console.log("Ein neues Update wurde gefunden.");
    });

    autoUpdater.on("update-not-available", () => {
        console.log("Die App ist auf dem neuesten Stand.");
    });

    autoUpdater.on("download-progress", (progress) => {
        console.log(
            `Update-Download: ${Math.round(progress.percent)} %`
        );
    });

    autoUpdater.on("update-downloaded", async () => {
        const result = await dialog.showMessageBox(mainWindow, {
            type: "info",
            title: "Update bereit",
            message: "Ein neues Update wurde heruntergeladen.",
            detail: "Möchtest du Morse Translator jetzt neu starten und aktualisieren?",
            buttons: ["Jetzt aktualisieren", "Später"],
            defaultId: 0,
            cancelId: 1
        });

        if (result.response === 0) {
            autoUpdater.quitAndInstall();
        }
    });

    autoUpdater.on("error", (error) => {
        console.error("Update-Fehler:", error);
    });

    setTimeout(() => {
        autoUpdater.checkForUpdates().catch(error => {
            console.error("Update-Suche fehlgeschlagen:", error);
        });
    }, 5000);
}

// ------------------------------------
// APP STARTEN
// ------------------------------------

app.whenReady().then(() => {
    createWindow();
    setupAutoUpdates();
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        app.quit();
    }
});
