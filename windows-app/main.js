const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");

let mainWindow;
let bluetoothCallback = null;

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

    // Bluetooth-Geräteauswahl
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

// Bluetooth-Gerät auswählen
ipcMain.handle("bluetooth:select", (event, deviceId) => {
    if (bluetoothCallback) {
        bluetoothCallback(deviceId);
        bluetoothCallback = null;
        return true;
    }

    return false;
});

// WLAN-Verbindung
ipcMain.handle("wifi:getStatus", async (event, ipAddress) => {
    try {
        if (
            typeof ipAddress !== "string" ||
            !/^(\d{1,3}\.){3}\d{1,3}$/.test(ipAddress)
        ) {
            throw new Error("Ungültige IP-Adresse");
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);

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

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        app.quit();
    }
});
