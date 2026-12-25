
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("morseAPI", {
    // WLAN
    getStatus: (ipAddress) =>
        ipcRenderer.invoke("wifi:getStatus", ipAddress),

    // App-Informationen
    getAppInfo: () =>
        ipcRenderer.invoke("app:getInfo"),

    // Updates manuell suchen
    checkForUpdates: () =>
        ipcRenderer.invoke("update:check"),

    // Update installieren
    installUpdate: () =>
        ipcRenderer.invoke("update:install"),

    // Update-Status empfangen
    onUpdateStatus: (callback) => {
        ipcRenderer.on("update:status", (event, data) => {
            callback(data);
        });
    }
});
