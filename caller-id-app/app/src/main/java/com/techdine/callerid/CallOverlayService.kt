package com.techdine.callerid

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.net.Uri
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.LayoutInflater
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException

class CallOverlayService : Service() {

    private val CHANNEL_ID = "FlowSassCallerChannel"
    private lateinit var windowManager: WindowManager
    private var floatingView: View? = null
    private var customerText: TextView? = null

    override fun onBind(intent: Intent?): IBinder? {
        return null
    }

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        createNotificationChannel()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(1, createNotification("Service Active - Monitoring Calls"), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(1, createNotification("Service Active - Monitoring Calls"))
        }
    }

    private fun formatPhoneToLocal(phone: String): String {
        var clean = phone.trim().replace(" ", "").replace("-", "").replace("+", "")
        if (clean.startsWith("92")) {
            clean = "0" + clean.substring(2)
        } else if (clean.length == 10 && !clean.startsWith("0")) {
            clean = "0" + clean
        }
        return clean
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val rawPhoneNumber = intent?.getStringExtra("phone_number")
        val phoneNumber = if (rawPhoneNumber != null) formatPhoneToLocal(rawPhoneNumber) else null
        Log.d("FlowSassOverlay", "Service started for phone: $phoneNumber")

        if (!phoneNumber.isNullOrEmpty()) {
            val timestamp = System.currentTimeMillis()
            
            // Resolve contact name locally if available before network sync completes
            val localName = resolveContactName(this, phoneNumber)
            val initialName = localName ?: "New Customer"
            val existsLocally = localName != null

            // Add call log entry locally as Unresolved but with the resolved local name
            CallLogManager.addLog(
                context = this,
                phone = phoneNumber,
                timestamp = timestamp,
                customerExists = existsLocally,
                customerName = initialName,
                status = "Unresolved"
            )

            val sharedPreferences = getSharedPreferences("TechDineCallerIDPrefs", Context.MODE_PRIVATE)
            val serverUrl = sharedPreferences.getString("server_url", "http://192.168.1.100:3001") ?: "http://192.168.1.100:3001"
            val showOverlay = sharedPreferences.getBoolean("show_floating_overlay", true)
            val isManualSend = sharedPreferences.getBoolean("manual_confirmation_send", false)

            // Send the webhook immediately if manual send is disabled and send info is enabled
            if (!isManualSend) {
                val shouldSend = sharedPreferences.getBoolean("send_call_info", true)
                if (shouldSend) {
                    sendCallWebhook(serverUrl, phoneNumber, timestamp)
                } else {
                    Log.d("FlowSassOverlay", "Skipping call webhook - send_call_info is disabled")
                }
            }

            // Draw the floating overlay view if enabled
            if (showOverlay) {
                showFloatingOverlay(phoneNumber, serverUrl, timestamp, sharedPreferences)
            } else {
                Log.d("FlowSassOverlay", "Skipping floating overlay - show_floating_overlay is disabled")
                // Stop service after short delay to let sync requests finish
                Handler(Looper.getMainLooper()).postDelayed({
                    stopSelf()
                }, 5000)
            }
        }

        return START_NOT_STICKY
    }

    private fun formatServerUrl(baseUrl: String): String {
        var formattedUrl = baseUrl.trim()
        if (formattedUrl.isEmpty()) return ""
        
        if (!formattedUrl.startsWith("http://") && !formattedUrl.startsWith("https://")) {
            formattedUrl = "http://$formattedUrl"
        }
        
        try {
            val uri = java.net.URI(formattedUrl)
            val host = uri.host
            val port = uri.port
            
            if (host != null && port == -1) {
                if (!host.contains("tunnelmole") && !host.contains("ngrok")) {
                    val path = uri.path ?: ""
                    val query = if (uri.query != null) "?" + uri.query else ""
                    val scheme = uri.scheme ?: "http"
                    formattedUrl = "$scheme://$host:3001$path$query"
                }
            }
        } catch (e: Exception) {
            if (!formattedUrl.contains(":") && !formattedUrl.contains("tunnelmole") && !formattedUrl.contains("ngrok")) {
                formattedUrl = "$formattedUrl:3001"
            }
        }
        return formattedUrl
    }

    private fun resolveContactName(context: Context, phoneNumber: String): String? {
        if (androidx.core.content.ContextCompat.checkSelfPermission(context, android.Manifest.permission.READ_CONTACTS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            return null
        }
        var contactName: String? = null
        val uri = android.net.Uri.withAppendedPath(android.provider.ContactsContract.PhoneLookup.CONTENT_FILTER_URI, android.net.Uri.encode(phoneNumber))
        val projection = arrayOf(android.provider.ContactsContract.PhoneLookup.DISPLAY_NAME)
        try {
            context.contentResolver.query(uri, projection, null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(android.provider.ContactsContract.PhoneLookup.DISPLAY_NAME)
                    if (nameIdx >= 0) {
                        contactName = cursor.getString(nameIdx)
                    }
                }
            }
        } catch (e: Exception) {
            Log.e("FlowSassOverlay", "Error resolving name: ${e.message}")
        }
        return contactName
    }

    private fun sendCallWebhook(baseUrl: String, phoneNumber: String, timestamp: Long) {
        val formattedUrl = formatServerUrl(baseUrl)
        if (formattedUrl.isEmpty()) return
        val targetUrl = if (formattedUrl.endsWith("/")) "${formattedUrl}api/incoming-call" else "$formattedUrl/api/incoming-call"

        val localName = resolveContactName(this, phoneNumber)
        val initialName = localName ?: "New Customer"
        val existsLocally = localName != null

        try {
            val client = OkHttpClient()
            val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
            val sharedPrefs = getSharedPreferences("TechDineCallerIDPrefs", Context.MODE_PRIVATE)
            val token = sharedPrefs.getString("terminal_token", "") ?: ""
            
            val json = JSONObject().apply {
                put("phone", phoneNumber)
                put("name", localName ?: "")
                put("terminalToken", token)
            }.toString()
            val body = json.toRequestBody(mediaType)

            val request = Request.Builder()
                .url(targetUrl)
                .post(body)
                .build()

            client.newCall(request).enqueue(object : Callback {
                override fun onFailure(call: Call, e: IOException) {
                    Log.e("FlowSassOverlay", "Failed to send call event: ${e.message}")
                    CallLogManager.updateLog(
                        context = this@CallOverlayService,
                        phone = phoneNumber,
                        timestamp = timestamp,
                        customerExists = existsLocally,
                        customerName = initialName,
                        status = "Failed"
                    )
                }

                override fun onResponse(call: Call, response: Response) {
                    Log.d("FlowSassOverlay", "Server broadcast status: ${response.code}")
                    if (response.isSuccessful) {
                        try {
                            val resBody = response.body?.string()
                            if (!resBody.isNullOrEmpty()) {
                                val jsonObj = JSONObject(resBody)
                                val customerExists = jsonObj.optBoolean("customerExists", false)
                                val customerName = jsonObj.optString("customerName", "New Customer")
                                val status = if (customerExists) "Registered" else "New"

                                // Update call logs list with resolved details
                                CallLogManager.updateLog(
                                    context = this@CallOverlayService,
                                    phone = phoneNumber,
                                    timestamp = timestamp,
                                    customerExists = customerExists,
                                    customerName = customerName,
                                    status = status
                                )

                                // Update overlay text on the UI main thread
                                Handler(Looper.getMainLooper()).post {
                                    updateOverlayText(customerName, customerExists)
                                }
                            }
                        } catch (e: Exception) {
                            e.printStackTrace()
                        }
                    } else if (response.code == 403) {
                        CallLogManager.updateLog(
                            context = this@CallOverlayService,
                            phone = phoneNumber,
                            timestamp = timestamp,
                            customerExists = existsLocally,
                            customerName = initialName,
                            status = "Failed"
                        )
                        Handler(Looper.getMainLooper()).post {
                            updateOverlayText("Feature Disabled (Upgrade Plan)", false)
                        }
                    } else {
                        CallLogManager.updateLog(
                            context = this@CallOverlayService,
                            phone = phoneNumber,
                            timestamp = timestamp,
                            customerExists = existsLocally,
                            customerName = initialName,
                            status = "Failed"
                        )
                        Handler(Looper.getMainLooper()).post {
                            updateOverlayText("Sync Failed (Error: ${response.code})", false)
                        }
                    }
                }
            })
        } catch (e: Exception) {
            Log.e("FlowSassOverlay", "Invalid webhook URL format: ${e.message}")
        }
    }

    private fun showFloatingOverlay(
        phoneNumber: String,
        serverUrl: String,
        timestamp: Long,
        sharedPreferences: android.content.SharedPreferences
    ) {
        removeFloatingOverlay()

        val isDark = sharedPreferences.getBoolean("is_dark_mode", true)
        val cardBgColor = if (isDark) "#0F0F11" else "#FFFFFF"
        val cardBorderColor = if (isDark) "#27272A" else "#E2E8F0"
        val titleTextColor = if (isDark) "#A1A1AA" else "#636E72"
        val numberTextColor = if (isDark) Color.WHITE else Color.BLACK
        val customerTextColor = if (isDark) "#71717A" else "#636E72"

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val bg = android.graphics.drawable.GradientDrawable().apply {
                setColor(Color.parseColor(cardBgColor))
                cornerRadius = 64f // highly rounded corner profile
                setStroke(3, Color.parseColor(cardBorderColor))
            }
            background = bg
            setPadding(52, 48, 52, 48) // modern spacious padding
            elevation = 24f
        }

        // Title TextView
        val titleText = TextView(this).apply {
            text = "📞 INCOMING CALL DETECTED"
            setTextColor(Color.parseColor(titleTextColor))
            textSize = 10f
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            setPadding(0, 0, 0, 12)
        }
        container.addView(titleText)

        // Number TextView
        val numberText = TextView(this).apply {
            text = phoneNumber
            setTextColor(numberTextColor)
            textSize = 24f
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            setPadding(0, 0, 0, 8)
        }
        container.addView(numberText)

        // Dynamic Customer status / name
        val customerTextView = TextView(this).apply {
            text = "CHECKING LOCAL RECORDS..."
            setTextColor(Color.parseColor(customerTextColor))
            textSize = 11f
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            setPadding(0, 0, 0, 24)
        }
        customerText = customerTextView
        container.addView(customerTextView)

        // Buttons Layout
        val buttonsLayout = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
        }

        val isManualSend = sharedPreferences.getBoolean("manual_confirmation_send", false)

        if (isManualSend) {
            // Send to POS Button
            val sendButton = Button(this).apply {
                text = "Send"
                setTextColor(Color.BLACK)
                typeface = android.graphics.Typeface.DEFAULT_BOLD
                val btnBg = android.graphics.drawable.GradientDrawable().apply {
                    setColor(Color.parseColor("#F59E0B")) // Brand Gold/Amber
                    cornerRadius = 32f
                }
                background = btnBg
                setPadding(48, 16, 48, 16)
                setOnClickListener {
                    text = "Sending..."
                    isEnabled = false
                    val shouldSend = sharedPreferences.getBoolean("send_call_info", true)
                    if (shouldSend) {
                        sendCallWebhook(serverUrl, phoneNumber, timestamp)
                    }
                    Handler(Looper.getMainLooper()).postDelayed({
                        removeFloatingOverlay()
                        stopSelf()
                    }, 1000)
                }
            }
            buttonsLayout.addView(sendButton)

            // Spacer between buttons
            val spacer = View(this).apply {
                layoutParams = LinearLayout.LayoutParams(16, LinearLayout.LayoutParams.MATCH_PARENT)
            }
            buttonsLayout.addView(spacer)
        }

        // Dismiss Button
        val dismissButton = Button(this).apply {
            text = "Dismiss"
            val dismissTextColor = if (isDark) "#FAFAFA" else "#000000"
            val dismissBgColor = if (isDark) "#27272A" else "#E2E8F0"
            
            setTextColor(Color.parseColor(dismissTextColor))
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            val btnBg = android.graphics.drawable.GradientDrawable().apply {
                setColor(Color.parseColor(dismissBgColor))
                cornerRadius = 32f
            }
            background = btnBg
            setPadding(48, 16, 48, 16)
            setOnClickListener {
                removeFloatingOverlay()
                stopSelf()
            }
        }
        buttonsLayout.addView(dismissButton)

        container.addView(buttonsLayout)

        val layoutFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            layoutFlag,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            x = 0
            y = 50
            width = (resources.displayMetrics.widthPixels * 0.95).toInt()
        }

        // Add drag support
        container.setOnTouchListener(object : View.OnTouchListener {
            private var initialY = 0
            private var initialTouchY = 0f

            override fun onTouch(v: View?, event: MotionEvent?): Boolean {
                when (event?.action) {
                    MotionEvent.ACTION_DOWN -> {
                        initialY = params.y
                        initialTouchY = event.rawY
                        return true
                    }
                    MotionEvent.ACTION_MOVE -> {
                        params.y = initialY + (event.rawY - initialTouchY).toInt()
                        windowManager.updateViewLayout(container, params)
                        return true
                    }
                }
                return false
            }
        })

        floatingView = container
        windowManager.addView(container, params)
    }

    private fun updateOverlayText(name: String, exists: Boolean) {
        customerText?.apply {
            text = if (exists) "✓ REGISTERED: ${name.uppercase()}" else "NEW CUSTOMER"
            setTextColor(if (exists) Color.parseColor("#10B981") else Color.parseColor("#F59E0B"))
        }
    }

    private fun removeFloatingOverlay() {
        floatingView?.let {
            try {
                windowManager.removeView(it)
            } catch (e: Exception) {
                Log.e("FlowSassOverlay", "Error removing overlay view: ${e.message}")
            }
            floatingView = null
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val serviceChannel = NotificationChannel(
                CHANNEL_ID,
                "Flow SaaS Caller Service Channel",
                NotificationManager.IMPORTANCE_DEFAULT
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(serviceChannel)
        }
    }

    private fun createNotification(message: String): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Flow SaaS Caller")
            .setContentText(message)
            .setSmallIcon(R.mipmap.ic_launcher)
            .build()
    }

    override fun onDestroy() {
        super.onDestroy()
        removeFloatingOverlay()
    }
}
