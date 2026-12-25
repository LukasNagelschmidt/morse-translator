const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");

let mainWindow;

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
}

app.whenReady().then(() => {
    createWindow();

    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        app.quit();
    }
});

// WLAN-Verbindung zum ESP32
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
