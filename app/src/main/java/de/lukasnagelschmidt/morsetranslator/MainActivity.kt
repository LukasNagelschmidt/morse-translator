package de.lukasnagelschmidt.morsetranslator

import android.Manifest
import android.app.Activity
import android.os.Bundle
import android.os.Build
import android.content.pm.PackageManager
import android.bluetooth.*
import android.bluetooth.le.*
import android.content.Context
import android.graphics.Typeface
import android.view.Gravity
import android.widget.*
import android.graphics.Color
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.Executors

class MainActivity : Activity() {

    private val serviceUUID =
        UUID.fromString("7c2e0001-7d7a-4b2a-9c2a-6b6f4a1a0001")

    private val characteristicUUID =
        UUID.fromString("7c2e0002-7d7a-4b2a-9c2a-6b6f4a1a0001")

    private val executor = Executors.newSingleThreadExecutor()

    private lateinit var ipInput: EditText
    private lateinit var connectionStatus: TextView
    private lateinit var morseText: TextView
    private lateinit var wordText: TextView
    private lateinit var sentenceText: TextView
    private lateinit var lastText: TextView
    private lateinit var historyText: TextView

    private var bluetoothGatt: BluetoothGatt? = null
    private var scanner: BluetoothLeScanner? = null
    private var scanning = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 32, 24, 24)
            setBackgroundColor(Color.rgb(245, 247, 250))
        }

        fun addText(text: String, size: Float, bold: Boolean = false): TextView {
            return TextView(this).apply {
                this.text = text
                textSize = size
                setTextColor(Color.rgb(30, 40, 55))
                if (bold) setTypeface(null, Typeface.BOLD)
                setPadding(0, 12, 0, 12)
                layout.addView(this)
            }
        }

        addText("Morse Translator", 28f, true)
        addText("Verbinde dein Smartphone mit deinem ESP32.", 15f)

        ipInput = EditText(this).apply {
            hint = "ESP32-IP-Adresse"
            setText("192.168.178.55")
            inputType =  android.text.InputType.TYPE_CLASS_TEXT
            layout.addView(this)
        }

        val wifiButton = Button(this).apply {
            text = "Über WLAN verbinden"
            setOnClickListener {
                startWifi()
            }
        }
        layout.addView(wifiButton)

        val bluetoothButton = Button(this).apply {
            text = "Über Bluetooth verbinden"
            setOnClickListener {
                startBluetooth()
            }
        }
        layout.addView(bluetoothButton)

        connectionStatus = addText("Nicht verbunden", 16f, true)

        addText("Morsezeichen", 18f, true)
        morseText = addText("–", 24f)

        addText("Aktuelles Wort", 18f, true)
        wordText = addText("–", 22f)

        addText("Aktueller Satz", 18f, true)
        sentenceText = addText("–", 20f)

        addText("Letzter Satz", 18f, true)
        lastText = addText("–", 16f)

        addText("Verlauf", 18f, true)
        historyText = addText("Noch keine Einträge", 14f)

        setContentView(ScrollView(this).apply {
            addView(layout)
        })

        requestBluetoothPermissions()
    }

    private fun startWifi() {
        val ip = ipInput.text.toString().trim()

        if (ip.isBlank()) {
            connectionStatus.text = "Bitte IP-Adresse eingeben."
            return
        }

        connectionStatus.text = "Verbinde über WLAN ..."

        executor.execute {
            try {
                val url = URL("http://$ip/status")
                val connection = url.openConnection() as HttpURLConnection
                connection.connectTimeout = 3000
                connection.readTimeout = 3000
                connection.setRequestProperty("Cache-Control", "no-cache")

                val result = connection.inputStream.bufferedReader().use {
                    it.readText()
                }

                connection.disconnect()

                val json = JSONObject(result)

                runOnUiThread {
                    connectionStatus.text = "WLAN verbunden: $ip"
                    updateDisplay(json)
                }

                Thread.sleep(700)
                startWifi()

            } catch (e: Exception) {
                runOnUiThread {
                    connectionStatus.text = "WLAN-Verbindung fehlgeschlagen."
                }
            }
        }
    }

    private fun updateDisplay(json: JSONObject) {
        morseText.text = json.optString("morse", "–")
        wordText.text = json.optString("word", "–")
        sentenceText.text = json.optString("sentence", "–")
        lastText.text = json.optString("last", "–")
        historyText.text = json.optString("history", "Noch keine Einträge")
    }

    private fun requestBluetoothPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val permissions = arrayOf(
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_CONNECT
            )

            requestPermissions(permissions, 100)
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            requestPermissions(
                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION),
                100
            )
        }
    }

    private fun startBluetooth() {
        val manager = getSystemService(Context.BLUETOOTH_SERVICE)
                as BluetoothManager

        val adapter = manager.adapter

        if (adapter == null || !adapter.isEnabled) {
            connectionStatus.text = "Bitte Bluetooth einschalten."
            return
        }

        if (Build.VERSION.SDK_INT >= 31 &&
            checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN)
            != PackageManager.PERMISSION_GRANTED) {
            requestBluetoothPermissions()
            return
        }

        scanner = adapter.bluetoothLeScanner
        connectionStatus.text = "Suche ESP32 ..."

        val filter = ScanFilter.Builder()
            .setServiceUuid(android.os.ParcelUuid(serviceUUID))
            .build()

        val settings = ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
            .build()

        try {
            scanner?.startScan(listOf(filter), settings, scanCallback)
            scanning = true
        } catch (e: SecurityException) {
            connectionStatus.text = "Bluetooth-Berechtigung fehlt."
        }
    }

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(
            callbackType: Int,
            result: ScanResult
        ) {
            if (!scanning) return

            scanning = false

            try {
                scanner?.stopScan(this)
                connectionStatus.text = "ESP32 gefunden. Verbinde ..."

                bluetoothGatt = result.device.connectGatt(
                    this@MainActivity,
                    false,
                    gattCallback
                )
            } catch (e: SecurityException) {
                connectionStatus.text = "Bluetooth-Berechtigung fehlt."
            }
        }

        override fun onScanFailed(errorCode: Int) {
            scanning = false
            runOnUiThread {
                connectionStatus.text =
                    "Bluetooth-Suche fehlgeschlagen: $errorCode"
            }
        }
    }

    private val gattCallback = object : BluetoothGattCallback() {

        override fun onConnectionStateChange(
            gatt: BluetoothGatt,
            status: Int,
            newState: Int
        ) {
            if (newState == BluetoothProfile.STATE_CONNECTED) {
                runOnUiThread {
                    connectionStatus.text = "Bluetooth verbunden!"
                }
                gatt.discoverServices()
            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                runOnUiThread {
                    connectionStatus.text = "Bluetooth getrennt."
                }
            }
        }

        override fun onServicesDiscovered(
            gatt: BluetoothGatt,
            status: Int
        ) {
            val service = gatt.getService(serviceUUID)
            val characteristic =
                service?.getCharacteristic(characteristicUUID)

            if (characteristic != null) {
                gatt.setCharacteristicNotification(characteristic, true)

                val descriptor = characteristic.getDescriptor(
                    UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
                )

                if (descriptor != null) {
                    if (Build.VERSION.SDK_INT >= 33) {
                        gatt.writeDescriptor(
                            descriptor,
                            BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                        )
                    } else {
                        @Suppress("DEPRECATION")
                        descriptor.value =
                            BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                        @Suppress("DEPRECATION")
                        gatt.writeDescriptor(descriptor)
                    }
                }
            }
        }

        override fun onCharacteristicChanged(
            gatt: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic
        ) {
            if (characteristic.uuid == characteristicUUID) {
                val data = characteristic.value ?: return
                displayBluetoothData(String(data, Charsets.UTF_8))
            }
        }

        override fun onCharacteristicChanged(
            gatt: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic,
            value: ByteArray
        ) {
            if (characteristic.uuid == characteristicUUID) {
                displayBluetoothData(String(value, Charsets.UTF_8))
            }
        }
    }

    private fun displayBluetoothData(data: String) {
        try {
            val json = JSONObject(data)
            runOnUiThread {
                connectionStatus.text = "Bluetooth verbunden!"
                updateDisplay(json)
            }
        } catch (_: Exception) {
        }
    }

    override fun onDestroy() {
        super.onDestroy()

        try {
            scanner?.stopScan(scanCallback)
            bluetoothGatt?.close()
        } catch (_: Exception) {
        }

        executor.shutdownNow()
    }
}
