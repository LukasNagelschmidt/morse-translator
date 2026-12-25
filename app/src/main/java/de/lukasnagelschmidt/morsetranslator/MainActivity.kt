package de.lukasnagelschmidt.morsetranslator

import android.Manifest
import android.app.Activity
import android.os.Bundle
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.content.pm.PackageManager
import android.bluetooth.*
import android.bluetooth.le.*
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.*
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
    private val handler = Handler(Looper.getMainLooper())

    private val background = Color.rgb(11, 16, 28)
    private val cardColor = Color.rgb(22, 30, 47)
    private val accent = Color.rgb(65, 145, 255)
    private val white = Color.rgb(240, 244, 255)
    private val muted = Color.rgb(145, 160, 185)
    private val green = Color.rgb(55, 210, 145)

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
    private var wifiActive = false

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density).toInt()

    private fun rounded(color: Int, radius: Int = 20): GradientDrawable {
        return GradientDrawable().apply {
            setColor(color)
            cornerRadius = dp(radius).toFloat()
        }
    }

    private fun label(text: String, size: Float, color: Int = white): TextView {
        return TextView(this).apply {
            this.text = text
            textSize = size
            setTextColor(color)
            setPadding(0, dp(5), 0, dp(5))
        }
    }

    private fun card(title: String, content: TextView): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded(cardColor)
            setPadding(dp(18), dp(14), dp(18), dp(14))

            addView(label(title.uppercase(), 11f, muted))
            addView(content)

            val params = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            params.bottomMargin = dp(12)
            layoutParams = params
        }
    }

    private fun styledButton(
        text: String,
        color: Int,
        onClick: () -> Unit
    ): Button {
        return Button(this).apply {
            this.text = text
            setTextColor(Color.WHITE)
            textSize = 14f
            isAllCaps = false
            background = rounded(color, 15)
            setPadding(dp(12), dp(10), dp(12), dp(10))
            setOnClickListener { onClick() }

            val params = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(54)
            )
            params.bottomMargin = dp(10)
            layoutParams = params
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(this@MainActivity.background)
        }

        val scroll = ScrollView(this)

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(22), dp(35), dp(22), dp(30))
        }

        // HEADER

        content.addView(label("MORSE TRANSLATOR  /  2.0", 11f, accent))

        val heading = label("Dein Morse-\nÜbersetzer.", 32f, white)
        heading.setTypeface(null, Typeface.BOLD)
        content.addView(heading)

        content.addView(
            label(
                "Verbinde deinen ESP32 und beobachte deine Nachrichten live.",
                14f,
                muted
            )
        )

        val spacer = View(this)
        content.addView(spacer, LinearLayout.LayoutParams(1, dp(20)))

        // CONNECTION

        content.addView(label("VERBINDUNG", 12f, accent))

        connectionStatus = label("●  Nicht verbunden", 15f, muted)
        content.addView(card("Gerätestatus", connectionStatus))

        ipInput = EditText(this).apply {
            hint = "ESP32-IP-Adresse"
            setText("192.168.178.55")
            setTextColor(white)
            setHintTextColor(muted)
            textSize = 15f
            setSingleLine(true)
            background = rounded(cardColor)
            setPadding(dp(16), dp(14), dp(16), dp(14))
        }

        content.addView(ipInput)

        content.addView(
            styledButton("WLAN verbinden", accent) {
                startWifi()
            }
        )

        content.addView(
            styledButton("Bluetooth verbinden", Color.rgb(35, 85, 155)) {
                startBluetooth()
            }
        )

        // LIVE TRANSLATION

        content.addView(label("LIVE ÜBERSETZUNG", 12f, accent))

        morseText = label("–", 34f, accent).apply {
            gravity = Gravity.CENTER
            setTypeface(null, Typeface.BOLD)
        }
        content.addView(card("Aktuelle Morsezeichen", morseText))

        wordText = label("Warte auf Eingabe ...", 25f).apply {
            setTypeface(null, Typeface.BOLD)
        }
        content.addView(card("Aktuelles Wort", wordText))

        sentenceText = label("Noch kein Satz", 19f)
        content.addView(card("Aktueller Satz", sentenceText))

        // HISTORY

        content.addView(label("NACHRICHTEN", 12f, accent))

        lastText = label("Noch keine Nachricht", 15f)
        content.addView(card("Letzter Satz", lastText))

        historyText = label("Dein Verlauf ist noch leer.", 14f, muted)
        content.addView(card("Verlauf", historyText))

        content.addView(
            label(
                "MORSE TRANSLATOR  •  ESP32 CONNECTED EXPERIENCE",
                10f,
                muted
            ).apply {
                gravity = Gravity.CENTER
                setPadding(0, dp(20), 0, dp(10))
            }
        )

        scroll.addView(content)
        root.addView(
            scroll,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.MATCH_PARENT
            )
        )

        setContentView(root)

        requestBluetoothPermissions()
    }

    // WLAN

    private val wifiPoll = object : Runnable {
        override fun run() {
            if (!wifiActive) return

            val ip = ipInput.text.toString().trim()

            executor.execute {
                try {
                    val connection = URL("http://$ip/status")
                        .openConnection() as HttpURLConnection

                    connection.connectTimeout = 3000
                    connection.readTimeout = 3000
                    connection.setRequestProperty("Cache-Control", "no-cache")

                    val result = connection.inputStream.bufferedReader().use {
                        it.readText()
                    }

                    connection.disconnect()

                    val json = JSONObject(result)

                    runOnUiThread {
                        connectionStatus.text = "●  WLAN verbunden"
                        connectionStatus.setTextColor(green)
                        updateDisplay(json)
                    }

                } catch (e: Exception) {
                    runOnUiThread {
                        connectionStatus.text = "●  Verbindung unterbrochen"
                        connectionStatus.setTextColor(Color.RED)
                    }
                }

                handler.postDelayed(this, 500)
            }
        }
    }

    private fun startWifi() {
        val ip = ipInput.text.toString().trim()

        if (ip.isBlank()) {
            connectionStatus.text = "Bitte IP-Adresse eingeben."
            return
        }

        wifiActive = true
        handler.removeCallbacks(wifiPoll)
        connectionStatus.text = "●  Verbinde über WLAN ..."
        connectionStatus.setTextColor(accent)
        handler.post(wifiPoll)
    }

    private fun updateDisplay(json: JSONObject) {
        morseText.text = json.optString("morse", "–")
        wordText.text = json.optString("word", "–")
        sentenceText.text = json.optString("sentence", "–")
        lastText.text = json.optString("last", "–")
        historyText.text =
            json.optString("history", "Noch keine Einträge")
    }

    // BLUETOOTH

    private fun requestBluetoothPermissions() {
        if (Build.VERSION.SDK_INT >= 31) {
            val permissions = arrayOf(
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_CONNECT
            )

            requestPermissions(permissions, 100)
        } else if (Build.VERSION.SDK_INT >= 23) {
            requestPermissions(
                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION),
                100
            )
        }
    }

    private fun startBluetooth() {
        if (Build.VERSION.SDK_INT >= 31) {
            val missing = arrayOf(
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_CONNECT
            ).any {
                checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED
            }

            if (missing) {
                requestBluetoothPermissions()
                connectionStatus.text = "Bluetooth-Berechtigung benötigt."
                return
            }
        }

        val manager =
            getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager

        val adapter = manager.adapter

        if (adapter == null || !adapter.isEnabled) {
            connectionStatus.text = "Bitte Bluetooth einschalten."
            return
        }

        scanner = adapter.bluetoothLeScanner
        connectionStatus.text = "●  Suche ESP32 ..."
        connectionStatus.setTextColor(accent)

        val filter = ScanFilter.Builder()
            .setServiceUuid(android.os.ParcelUuid(serviceUUID))
            .build()

        val settings = ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
            .build()

        try {
            scanning = true
            scanner?.startScan(listOf(filter), settings, scanCallback)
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
                    connectionStatus.text = "●  Bluetooth verbunden"
                    connectionStatus.setTextColor(green)
                }
                gatt.discoverServices()

            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                runOnUiThread {
                    connectionStatus.text = "●  Bluetooth getrennt"
                    connectionStatus.setTextColor(Color.RED)
                }
            }
        }

        override fun onServicesDiscovered(
            gatt: BluetoothGatt,
            status: Int
        ) {
            val characteristic = gatt.getService(serviceUUID)
                ?.getCharacteristic(characteristicUUID) ?: return

            gatt.setCharacteristicNotification(characteristic, true)

            val descriptor = characteristic.getDescriptor(
                UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
            ) ?: return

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
                connectionStatus.text = "●  Bluetooth verbunden"
                connectionStatus.setTextColor(green)
                updateDisplay(json)
            }
        } catch (_: Exception) {
        }
    }

    override fun onDestroy() {
        super.onDestroy()

        wifiActive = false
        handler.removeCallbacks(wifiPoll)

        try {
            scanner?.stopScan(scanCallback)
            bluetoothGatt?.close()
        } catch (_: Exception) {
        }

        executor.shutdownNow()
    }
}
