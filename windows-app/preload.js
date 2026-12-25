const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("morseAPI", {
    getStatus: (ipAddress) =>
        ipcRenderer.invoke("wifi:getStatus", ipAddress),

    getAppInfo: () => ({
        name: "Morse Translator",
        version: "1.0.0"
    })
});
