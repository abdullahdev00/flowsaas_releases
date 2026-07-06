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

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val phoneNumber = intent?.getStringExtra("phone_number")
        Log.d("FlowSassOverlay", "Service started for phone: $phoneNumber")

        if (!phoneNumber.isNullOrEmpty()) {
            val timestamp = System.currentTimeMillis()
            
            // Add call log entry locally as Unresolved
            CallLogManager.addLog(
                context = this,
                phone = phoneNumber,
                timestamp = timestamp,
                customerExists = false,
                customerName = "Checking...",
                status = "Unresolved"
            )

            val sharedPreferences = getSharedPreferences("TechDineCallerIDPrefs", Context.MODE_PRIVATE)
            val serverUrl = sharedPreferences.getString("server_url", "http://192.168.1.100:3001") ?: "http://192.168.1.100:3001"
            
            // Send the webhook to the local server
            sendCallWebhook(serverUrl, phoneNumber, timestamp)

            // Draw the floating overlay view on top of other apps
            showFloatingOverlay(phoneNumber)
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

    private fun sendCallWebhook(baseUrl: String, phoneNumber: String, timestamp: Long) {
        val formattedUrl = formatServerUrl(baseUrl)
        if (formattedUrl.isEmpty()) return
        val targetUrl = if (formattedUrl.endsWith("/")) "${formattedUrl}api/incoming-call" else "$formattedUrl/api/incoming-call"

        try {
            val client = OkHttpClient()
            val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
            val json = "{\"phone\":\"$phoneNumber\"}"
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
                        customerExists = false,
                        customerName = "Sync Failed",
                        status = "Failed"
                    )
                }

                override fun onResponse(call: Call, response: Response) {
                    Log.d("FlowSassOverlay", "Server broadcast successful: ${response.code}")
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
                    }
                }
            })
        } catch (e: Exception) {
            Log.e("FlowSassOverlay", "Invalid webhook URL format: ${e.message}")
        }
    }

    private fun showFloatingOverlay(phoneNumber: String) {
        removeFloatingOverlay()

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#1C1C1E")) // Premium Dark surface
            setPadding(24, 24, 24, 24)
            elevation = 16f
        }

        // Title TextView
        val titleText = TextView(this).apply {
            text = "📞 Incoming Call Detected"
            setTextColor(Color.WHITE)
            textSize = 14f
            setPadding(0, 0, 0, 8)
        }
        container.addView(titleText)

        // Number TextView
        val numberText = TextView(this).apply {
            text = phoneNumber
            setTextColor(Color.parseColor("#D4AF37")) // Gold
            textSize = 22f
            setPadding(0, 0, 0, 4)
        }
        container.addView(numberText)

        // Dynamic Customer status / name
        val customerTextView = TextView(this).apply {
            text = "Checking local customer records..."
            setTextColor(Color.GRAY)
            textSize = 13f
            setPadding(0, 0, 0, 16)
        }
        customerText = customerTextView
        container.addView(customerTextView)

        // Buttons Layout
        val buttonsLayout = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
        }

        // WhatsApp Chat Button
        val whatsappButton = Button(this).apply {
            text = "WhatsApp"
            setBackgroundColor(Color.parseColor("#25D366")) // WhatsApp Green
            setTextColor(Color.WHITE)
            setOnClickListener {
                var cleanNumber = phoneNumber.replace("[^0-9+]".toRegex(), "")
                if (cleanNumber.startsWith("0")) {
                    cleanNumber = "+92" + cleanNumber.substring(1)
                }
                val uri = Uri.parse("https://wa.me/$cleanNumber?text=Assalam-o-Alaikum, Flow SaaS POS se order details...")
                val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                startActivity(intent)
                removeFloatingOverlay()
                stopSelf()
            }
        }
        buttonsLayout.addView(whatsappButton)

        // Spacer between buttons
        val spacer = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(16, LinearLayout.LayoutParams.MATCH_PARENT)
        }
        buttonsLayout.addView(spacer)

        // Dismiss Button
        val dismissButton = Button(this).apply {
            text = "Dismiss"
            setBackgroundColor(Color.DKGRAY)
            setTextColor(Color.WHITE)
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
            y = 100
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
            text = if (exists) "Registered Customer: $name" else "New Customer"
            setTextColor(if (exists) Color.parseColor("#4CAF50") else Color.parseColor("#FFC107"))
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
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .build()
    }

    override fun onDestroy() {
        super.onDestroy()
        removeFloatingOverlay()
    }
}
