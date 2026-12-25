const { contextBridge, ipcRenderer } = require("electron");
const packageInfo = require("./package.json");

contextBridge.exposeInMainWorld("morseAPI", {
    getStatus: (ipAddress) =>
        ipcRenderer.invoke("wifi:getStatus", ipAddress),

    getAppInfo: () => ({
        name: "Morse Translator",
        version: packageInfo.version
    })
});
