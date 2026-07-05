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
import android.os.Build
import android.os.IBinder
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
import java.io.IOException

class CallOverlayService : Service() {

    private lateinit var windowManager: WindowManager
    private var floatingView: View? = null
    private val CHANNEL_ID = "TechDineCallerIDService"

    override fun onBind(intent: Intent?): IBinder? {
        return null
    }

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        createNotificationChannel()
        startForeground(1, createNotification("Service Active - Monitoring Calls"))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val phoneNumber = intent?.getStringExtra("phone_number")
        Log.d("TechDineOverlay", "Service started for phone: $phoneNumber")

        if (!phoneNumber.isNullOrEmpty()) {
            val sharedPreferences = getSharedPreferences("TechDineCallerIDPrefs", Context.MODE_PRIVATE)
            val serverUrl = sharedPreferences.getString("server_url", "http://192.168.1.100:3001") ?: "http://192.168.1.100:3001"
            
            // 1. Send the webhook to the local server
            sendCallWebhook(serverUrl, phoneNumber)

            // 2. Draw the floating overlay view on top of other apps
            showFloatingOverlay(phoneNumber)
        }

        return START_NOT_STICKY
    }

    private fun sendCallWebhook(baseUrl: String, phoneNumber: String) {
        val client = OkHttpClient()
        val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
        val json = "{\"phone\":\"$phoneNumber\"}"
        val body = json.toRequestBody(mediaType)
        
        val targetUrl = if (baseUrl.endsWith("/")) "${baseUrl}api/incoming-call" else "$baseUrl/api/incoming-call"

        val request = Request.Builder()
            .url(targetUrl)
            .post(body)
            .build()

        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                Log.e("TechDineOverlay", "Failed to send call event: ${e.message}")
            }

            override fun onResponse(call: Call, response: Response) {
                Log.d("TechDineOverlay", "Server broadcast successful: ${response.code}")
            }
        })
    }

    private fun showFloatingOverlay(phoneNumber: String) {
        // Remove previous overlay if it exists
        removeFloatingOverlay()

        // Create the container layout programmatically
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#1C1C1E")) // Premium Dark surface
            setPadding(16, 16, 16, 16)
            elevation = 16f
        }

        // Title TextView
        val titleText = TextView(this).apply {
            text = "📞 Incoming Call Detected"
            setTextColor(Color.WHITE)
            textSize = 16f
            setPadding(0, 0, 0, 8)
        }
        container.addView(titleText)

        // Number TextView
        val numberText = TextView(this).apply {
            text = phoneNumber
            setTextColor(Color.parseColor("#D4AF37")) // Primary Brand color (Gold)
            textSize = 20f
            setPadding(0, 0, 0, 16)
        }
        container.addView(numberText)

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
                // Normalize phone number for WhatsApp Link (remove space, dash, ensure country code)
                var cleanNumber = phoneNumber.replace("[^0-9+]".toRegex(), "")
                if (cleanNumber.startsWith("0")) {
                    cleanNumber = "+92" + cleanNumber.substring(1)
                }
                val uri = Uri.parse("https://wa.me/$cleanNumber?text=Assalam-o-Alaikum, TechDine POS se order details...")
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

        // Define layout parameters for the WindowManager overlay (Draw Over Other Apps)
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

        // Add drag & move support to the overlay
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

    private fun removeFloatingOverlay() {
        floatingView?.let {
            try {
                windowManager.removeView(it)
            } catch (e: Exception) {
                Log.e("TechDineOverlay", "Error removing overlay view: ${e.message}")
            }
            floatingView = null
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val serviceChannel = NotificationChannel(
                CHANNEL_ID,
                "TechDine Caller ID Service Channel",
                NotificationManager.IMPORTANCE_DEFAULT
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(serviceChannel)
        }
    }

    private fun createNotification(message: String): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("TechDine Caller ID")
            .setContentText(message)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .build()
    }

    override fun onDestroy() {
        super.onDestroy()
        removeFloatingOverlay()
    }
}
