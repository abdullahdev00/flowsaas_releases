package com.techdine.callerid

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.ContactsContract
import android.text.InputType
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException

class ScreenScraperAccessibilityService : Service() {

    private lateinit var windowManager: WindowManager
    private lateinit var overlayContainer: FrameLayout
    private lateinit var bubbleView: View
    private lateinit var panelView: View
    private lateinit var layoutParams: WindowManager.LayoutParams
    
    private val mainHandler = Handler(Looper.getMainLooper())
    private var isExpanded = false

    private var isUiCreated = false

    private val CHANNEL_ID = "FlowSassBubbleChannel"

    override fun onBind(intent: Intent?): android.os.IBinder? {
        return null
    }

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        createNotificationChannel()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(2, createNotification("Floating bubble is active"), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(2, createNotification("Floating bubble is active"))
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        tryCreateOverlay()
        return START_STICKY
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val serviceChannel = NotificationChannel(
                CHANNEL_ID,
                "Flow SaaS Floating Bubble Channel",
                NotificationManager.IMPORTANCE_LOW
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(serviceChannel)
        }
    }

    private fun createNotification(message: String): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Flow SaaS Dialer")
            .setContentText(message)
            .setSmallIcon(R.mipmap.ic_launcher)
            .build()
    }

    private fun tryCreateOverlay() {
        if (isUiCreated) return
        if (android.provider.Settings.canDrawOverlays(this)) {
            mainHandler.post {
                try {
                    createOverlayUI()
                    isUiCreated = true
                } catch (e: Exception) {
                    Log.e("FlowSassScraper", "Failed to create overlay UI: ${e.message}", e)
                }
            }
        } else {
            mainHandler.post {
                Toast.makeText(this, "Please grant 'Display over other apps' permission to show the floating bubble.", Toast.LENGTH_LONG).show()
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        if (isUiCreated && ::overlayContainer.isInitialized && overlayContainer.parent != null) {
            try {
                windowManager.removeView(overlayContainer)
            } catch (e: Exception) {
                Log.e("FlowSassScraper", "Error removing overlay view: ${e.message}", e)
            }
        }
    }

    // --- UI INFLATION AND DRAGGING LOGIC ---

    private fun createOverlayUI() {
        val density = resources.displayMetrics.density

        // Create main container
        overlayContainer = FrameLayout(this)

        // Set WindowManager parameters
        layoutParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) 
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY 
            else 
                WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = (resources.displayMetrics.widthPixels - (80 * density).toInt())
            y = (resources.displayMetrics.heightPixels / 3)
        }

        // 1. Build Floating Bubble (Initial collapsed state using circular brand logo)
        val bubbleSize = (56 * density).toInt()
        val bubble = FrameLayout(this).apply {
            background = ContextCompat.getDrawable(this@ScreenScraperAccessibilityService, R.mipmap.ic_launcher_round)
            elevation = 10 * density
        }
        bubbleView = bubble

        // 2. Build Expanded Panel (Programmatic Layout for custom UI)
        val panelWidth = (240 * density).toInt()
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val bg = GradientDrawable().apply {
                setColor(Color.parseColor("#18181B")) // Zinc-900 Dark mode
                cornerRadius = 16 * density
                setStroke((2 * density).toInt(), Color.parseColor("#27272A")) // Zinc-800 border
            }
            background = bg
            setPadding((16 * density).toInt(), (14 * density).toInt(), (16 * density).toInt(), (16 * density).toInt())
            elevation = 16 * density
            visibility = View.GONE
        }

        // Header Row
        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val headerTitle = TextView(this).apply {
            text = "FLOW SAAS CALLER"
            textSize = 10f
            setTextColor(Color.parseColor("#F59E0B")) // Amber header text
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            letterSpacing = 0.15f
        }
        val closeBtn = TextView(this).apply {
            text = "✕"
            textSize = 14f
            setTextColor(Color.parseColor("#71717A")) // Grey close
            setPadding((8 * density).toInt(), (4 * density).toInt(), (8 * density).toInt(), (8 * density).toInt())
            setOnClickListener { collapseMenu() }
        }
        headerRow.addView(headerTitle, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        headerRow.addView(closeBtn)
        panel.addView(headerRow)

        // Divider
        val divider = View(this).apply {
            setBackgroundColor(Color.parseColor("#27272A"))
            val lp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (1 * density).toInt())
            lp.setMargins(0, (6 * density).toInt(), 0, (12 * density).toInt())
            layoutParams = lp
        }
        panel.addView(divider)

        // Mode 1: Select From Contacts Button
        val contactsBtn = Button(this).apply {
            text = "📋  SELECT CONTACT"
            textSize = 11f
            setTextColor(Color.BLACK)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            transformationMethod = null // Disable uppercase transformation
            val bgShape = GradientDrawable().apply {
                setColor(Color.parseColor("#10B981")) // Emerald Green
                cornerRadius = 10 * density
            }
            background = bgShape
            setOnClickListener {
                val intent = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    putExtra("action_select_contact", true)
                }
                startActivity(intent)
                collapseMenu()
            }
        }
        val contactsLp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (44 * density).toInt())
        contactsLp.setMargins(0, 0, 0, (12 * density).toInt())
        panel.addView(contactsBtn, contactsLp)

        // Mode 2: Manual Input - Name Field
        val nameField = EditText(this).apply {
            hint = "Type Name Manually..."
            setHintTextColor(Color.parseColor("#71717A"))
            setTextColor(Color.WHITE)
            textSize = 12f
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS
            setPadding((12 * density).toInt(), (10 * density).toInt(), (12 * density).toInt(), (10 * density).toInt())
            val editBg = GradientDrawable().apply {
                setColor(Color.parseColor("#09090B")) // Zinc-950 Dark input field
                cornerRadius = 8 * density
                setStroke((1 * density).toInt(), Color.parseColor("#27272A"))
            }
            background = editBg
        }
        val nameLp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        nameLp.setMargins(0, 0, 0, (8 * density).toInt())
        panel.addView(nameField, nameLp)

        // Mode 2: Manual Input - Number Field
        val inputField = EditText(this).apply {
            hint = "Type Number Manually..."
            setHintTextColor(Color.parseColor("#71717A"))
            setTextColor(Color.WHITE)
            textSize = 12f
            inputType = InputType.TYPE_CLASS_PHONE
            setPadding((12 * density).toInt(), (10 * density).toInt(), (12 * density).toInt(), (10 * density).toInt())
            val editBg = GradientDrawable().apply {
                setColor(Color.parseColor("#09090B")) // Zinc-950 Dark input field
                cornerRadius = 8 * density
                setStroke((1 * density).toInt(), Color.parseColor("#27272A"))
            }
            background = editBg
        }
        val inputLp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        inputLp.setMargins(0, 0, 0, (8 * density).toInt())
        panel.addView(inputField, inputLp)

        // Send Button
        val sendBtn = Button(this).apply {
            text = "SEND TO POS"
            textSize = 11f
            setTextColor(Color.WHITE)
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            transformationMethod = null
            val bgShape = GradientDrawable().apply {
                setColor(Color.parseColor("#D4AF37")) // Gold/Amber theme
                cornerRadius = 10 * density
            }
            background = bgShape
            setOnClickListener {
                val numVal = inputField.text.toString().trim()
                val nameVal = nameField.text.toString().trim()
                if (numVal.isNotEmpty()) {
                    sendNumberToPOS(numVal, nameVal, "Manual Dial")
                    inputField.setText("")
                    nameField.setText("")
                    collapseMenu()
                } else {
                    Toast.makeText(context, "Please enter a valid phone number", Toast.LENGTH_SHORT).show()
                }
            }
        }
        panel.addView(sendBtn, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (40 * density).toInt()))
        panelView = panel

        // Add both bubble and panel to main frame
        overlayContainer.addView(bubble, FrameLayout.LayoutParams(bubbleSize, bubbleSize))
        overlayContainer.addView(panel, FrameLayout.LayoutParams(panelWidth, FrameLayout.LayoutParams.WRAP_CONTENT))

        // Set touch/drag listener on bubble
        setupDragListener(bubble, bubbleSize)

        // Attach frame layout to WindowManager
        windowManager.addView(overlayContainer, layoutParams)
    }

    private fun setupDragListener(bubble: View, bubbleSize: Int) {
        var initialX = 0
        var initialY = 0
        var initialTouchX = 0f
        var initialTouchY = 0f
        var isDragging = false

        bubble.setOnTouchListener { _, event ->
            if (isExpanded) return@setOnTouchListener false

            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = layoutParams.x
                    initialY = layoutParams.y
                    initialTouchX = event.rawX
                    initialTouchY = event.rawY
                    isDragging = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = event.rawX - initialTouchX
                    val dy = event.rawY - initialTouchY
                    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                        isDragging = true
                    }
                    if (isDragging) {
                        layoutParams.x = (initialX + dx).toInt()
                        layoutParams.y = (initialY + dy).toInt()
                        windowManager.updateViewLayout(overlayContainer, layoutParams)
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!isDragging) {
                        // Regular single tap, expand menu
                        expandMenu()
                    }
                    true
                }
                else -> false
            }
        }
    }

    private fun expandMenu() {
        isExpanded = true
        bubbleView.visibility = View.GONE
        panelView.visibility = View.VISIBLE

        // Change layout params to allow keyboard focus
        layoutParams.flags = layoutParams.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv()
        windowManager.updateViewLayout(overlayContainer, layoutParams)
    }

    private fun collapseMenu() {
        isExpanded = false
        panelView.visibility = View.GONE
        bubbleView.visibility = View.VISIBLE

        // Restore layout params to disable focus so background apps aren't blocked
        layoutParams.flags = layoutParams.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
        windowManager.updateViewLayout(overlayContainer, layoutParams)
    }

    // --- REST CLIENT DISPATCH LOGIC ---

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

    private fun sendNumberToPOS(phone: String, name: String, method: String) {
        val sharedPrefs = getSharedPreferences("TechDineCallerIDPrefs", Context.MODE_PRIVATE)
        val savedUrl = sharedPrefs.getString("server_url", "http://192.168.1.100:3001") ?: "http://192.168.1.100:3001"
        
        val formattedUrl = formatServerUrl(savedUrl)
        if (formattedUrl.isEmpty()) {
            Toast.makeText(this, "POS Server URL is not configured", Toast.LENGTH_SHORT).show()
            return
        }
        val targetUrl = if (formattedUrl.endsWith("/")) "${formattedUrl}api/incoming-call" else "$formattedUrl/api/incoming-call"

        val cleanPhone = phone.replace(Regex("[\\s-+]"), "")

        Log.d("FlowSassScraper", "Sending POST webhook to: $targetUrl | number: $cleanPhone | name: $name")
        mainHandler.post {
            Toast.makeText(this, "[$method] Sending $cleanPhone ($name) to POS...", Toast.LENGTH_SHORT).show()
        }

        val client = OkHttpClient()
        val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
        val token = sharedPrefs.getString("terminal_token", "") ?: ""
        
        val json = JSONObject().apply {
            put("phone", cleanPhone)
            put("name", name)
            put("terminalToken", token)
        }.toString()
        val body = json.toRequestBody(mediaType)

        val request = Request.Builder()
            .url(targetUrl)
            .post(body)
            .build()

        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                Log.e("FlowSassScraper", "Webhook failure: ${e.message}")
                mainHandler.post {
                    Toast.makeText(this@ScreenScraperAccessibilityService, "POS Connection Failed", Toast.LENGTH_SHORT).show()
                }
            }

            override fun onResponse(call: Call, response: Response) {
                response.use {
                    if (it.isSuccessful) {
                        Log.d("FlowSassScraper", "Webhook success!")
                        mainHandler.post {
                            Toast.makeText(this@ScreenScraperAccessibilityService, "Successfully sent to POS", Toast.LENGTH_SHORT).show()
                        }
                    } else {
                        Log.e("FlowSassScraper", "Webhook server error: ${it.code}")
                        mainHandler.post {
                            if (it.code == 403) {
                                Toast.makeText(this@ScreenScraperAccessibilityService, "Feature Disabled: Please upgrade your plan.", Toast.LENGTH_LONG).show()
                            } else {
                                Toast.makeText(this@ScreenScraperAccessibilityService, "Server Error: ${it.code}", Toast.LENGTH_SHORT).show()
                            }
                        }
                    }
                }
            }
        })
    }
}
