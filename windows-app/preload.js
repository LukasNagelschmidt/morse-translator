const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("morseAPI", {
    getStatus: (ipAddress) =>
        ipcRenderer.invoke("wifi:getStatus", ipAddress),

    getAppInfo: () =>
        ipcRenderer.invoke("app:getInfo")
});
