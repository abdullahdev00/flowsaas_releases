package com.techdine.callerid

import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.CallLog
import android.provider.ContactsContract
import android.provider.Settings
import android.util.Log
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.text.SimpleDateFormat
import java.util.*

class MainActivity : ComponentActivity() {

    private val PERMISSION_REQUEST_CODE = 123
    private val CONTACT_PICKER_REQUEST_CODE = 456
    private lateinit var sharedPreferences: android.content.SharedPreferences

    // Dynamic theme state and color properties based on index.css branding rules
    private val isDarkMode = mutableStateOf(true)

    private val BrandDark: Color get() = if (isDarkMode.value) Color(0xFF09090B) else Color(0xFFF4F6F8)
    private val BrandSurface: Color get() = if (isDarkMode.value) Color(0xFF0F0F11) else Color(0xFFFFFFFF)
    private val BrandCard: Color get() = if (isDarkMode.value) Color(0xFF18181B) else Color(0xFFF8FAFC)
    private val BrandBorder: Color get() = if (isDarkMode.value) Color(0xFF27272A) else Color(0xFFE2E8F0)
    private val AccentAmber: Color get() = if (isDarkMode.value) Color(0xFFF59E0B) else Color(0xFFD97706)
    private val AccentEmerald = Color(0xFF10B981)   // Status Green
    private val AccentCrimson = Color(0xFFEF4444)   // Alert Red
    private val TextMain: Color get() = if (isDarkMode.value) Color(0xFFFAFAFA) else Color(0xFF000000)
    private val TextMuted: Color get() = if (isDarkMode.value) Color(0xFFA1A1AA) else Color(0xFF636E72)

    // Dynamic Permission states (refreshed in onResume)
    private val isOverlayGranted = mutableStateOf(false)
    private val isPhoneStateGranted = mutableStateOf(false)
    private val isScreenerGranted = mutableStateOf(false)
    private val isBatteryExempt = mutableStateOf(false)
    private val isAccessibilityGranted = mutableStateOf(false)

    // Call history logs list state
    private val callLogsList = mutableStateListOf<CallLogEntry>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sharedPreferences = getSharedPreferences("TechDineCallerIDPrefs", Context.MODE_PRIVATE)
        isDarkMode.value = sharedPreferences.getBoolean("is_dark_mode", true)

        val actionSelectContact = intent?.getBooleanExtra("action_select_contact", false) ?: false
        if (actionSelectContact) {
            launchContactPicker()
        }

        setContent {
            val syncingNumbers = remember { mutableStateMapOf<String, Boolean>() }
            var selectedTab by remember { mutableStateOf(1) } // Default to Home (Connection)
            var serverUrl by remember { mutableStateOf(sharedPreferences.getString("server_url", "http://192.168.1.100:3001") ?: "http://192.168.1.100:3001") }
            var pairedToken by remember { mutableStateOf(sharedPreferences.getString("terminal_token", "") ?: "") }

            LaunchedEffect(selectedTab) {
                if (selectedTab == 0) {
                    refreshCallLogs()
                }
            }

            val colorScheme = if (isDarkMode.value) {
                darkColorScheme(
                    background = BrandDark,
                    surface = BrandSurface,
                    primary = AccentAmber,
                    secondary = AccentEmerald,
                    onBackground = TextMain,
                    onSurface = TextMain
                )
            } else {
                lightColorScheme(
                    background = BrandDark,
                    surface = BrandSurface,
                    primary = AccentAmber,
                    secondary = AccentEmerald,
                    onBackground = TextMain,
                    onSurface = TextMain
                )
            }

            MaterialTheme(
                colorScheme = colorScheme
            ) {
                Scaffold(
                    topBar = {
                        HeaderBar()
                    },
                    bottomBar = {
                        BottomNavBar(selectedTab) { selectedTab = it }
                    },
                    containerColor = BrandDark
                ) { paddingValues ->
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(paddingValues)
                    ) {
                        when (selectedTab) {
                            0 -> CallsHistoryTab(
                                logs = callLogsList,
                                syncingNumbers = syncingNumbers,
                                onSyncLog = { entry -> syncSingleCallLog(entry, serverUrl, syncingNumbers) }
                            )
                            1 -> ConnectionTab(
                                serverUrl = serverUrl,
                                pairedToken = pairedToken,
                                onUrlChanged = {
                                    serverUrl = it
                                    sharedPreferences.edit().putString("server_url", it).apply()
                                },
                                onScanClick = {
                                    startQrScanner { scannedUrl ->
                                        try {
                                            val uri = Uri.parse(scannedUrl)
                                            val token = uri.getQueryParameter("token")
                                            if (token != null) {
                                                val scheme = uri.scheme ?: "http"
                                                val authority = uri.authority ?: ""
                                                val cleanUrl = "$scheme://$authority"
                                                serverUrl = cleanUrl
                                                pairedToken = token
                                                sharedPreferences.edit()
                                                    .putString("server_url", cleanUrl)
                                                    .putString("terminal_token", token)
                                                    .apply()
                                                Toast.makeText(this@MainActivity, "Paired successfully with Token: $token", Toast.LENGTH_LONG).show()
                                            } else {
                                                serverUrl = scannedUrl
                                                pairedToken = ""
                                                sharedPreferences.edit()
                                                    .putString("server_url", scannedUrl)
                                                    .remove("terminal_token")
                                                    .apply()
                                                Toast.makeText(this@MainActivity, "Linked to server (No Token)", Toast.LENGTH_SHORT).show()
                                            }
                                        } catch (e: Exception) {
                                            serverUrl = scannedUrl
                                            pairedToken = ""
                                            sharedPreferences.edit()
                                                .putString("server_url", scannedUrl)
                                                .remove("terminal_token")
                                                .apply()
                                        }
                                    }
                                },
                                onTestClick = { testWebhook(serverUrl) }
                            )
                            2 -> SettingsTab()
                        }
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        refreshPermissionStates()
        refreshCallLogs()
        
        // Automatically start the persistent floating bubble if enabled and permission is granted
        val showBubble = sharedPreferences.getBoolean("show_floating_bubble", true)
        val serviceIntent = Intent(this, ScreenScraperAccessibilityService::class.java)
        if (showBubble && checkOverlayPermission()) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(serviceIntent)
                } else {
                    startService(serviceIntent)
                }
            } catch (e: Exception) {
                Log.e("MainActivity", "Failed to start ScreenScraperAccessibilityService: ${e.message}")
            }
        } else if (!showBubble) {
            try {
                stopService(serviceIntent)
            } catch (e: Exception) {
                Log.e("MainActivity", "Failed to stop ScreenScraperAccessibilityService: ${e.message}")
            }
        }
    }

    private fun refreshPermissionStates() {
        isOverlayGranted.value = checkOverlayPermission()
        isPhoneStateGranted.value = checkPhoneStatePermission()
        isScreenerGranted.value = checkCallScreeningRole()
        isBatteryExempt.value = checkBatteryOptimizationExemption()
        isAccessibilityGranted.value = isAccessibilityServiceEnabled()
    }

    private fun isAccessibilityServiceEnabled(): Boolean {
        val expectedComponentName = android.content.ComponentName(this, ScreenScraperAccessibilityService::class.java)
        val enabledServices = Settings.Secure.getString(
            contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false

        val colonSplitter = android.text.TextUtils.SimpleStringSplitter(':')
        colonSplitter.setString(enabledServices)
        while (colonSplitter.hasNext()) {
            val componentNameString = colonSplitter.next()
            val enabledService = android.content.ComponentName.unflattenFromString(componentNameString)
            if (enabledService != null && enabledService == expectedComponentName) {
                return true
            }
        }
        return false
    }

    private fun refreshCallLogs() {
        callLogsList.clear()
        callLogsList.addAll(fetchNativeCallLogs(this))
    }

    // --- NATIVE CALL LOG QUERY IMPLEMENTATION ---

    private fun formatPhoneToLocal(phone: String): String {
        var clean = phone.trim().replace(" ", "").replace("-", "").replace("+", "")
        if (clean.startsWith("92")) {
            clean = "0" + clean.substring(2)
        } else if (clean.length == 10 && !clean.startsWith("0")) {
            clean = "0" + clean
        }
        return clean
    }

    private fun resolveContactName(context: Context, phoneNumber: String): String? {
        if (ContextCompat.checkSelfPermission(context, android.Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            return null
        }
        var contactName: String? = null
        val uri = Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(phoneNumber))
        val projection = arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME)
        try {
            context.contentResolver.query(uri, projection, null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(ContactsContract.PhoneLookup.DISPLAY_NAME)
                    if (nameIdx >= 0) {
                        contactName = cursor.getString(nameIdx)
                    }
                }
            }
        } catch (e: Exception) {
            Log.e("FlowSassLog", "Error resolving contact name: ${e.message}")
        }
        return contactName
    }

    private fun fetchNativeCallLogs(context: Context): List<CallLogEntry> {
        val list = mutableListOf<CallLogEntry>()
        if (ContextCompat.checkSelfPermission(context, android.Manifest.permission.READ_CALL_LOG) != PackageManager.PERMISSION_GRANTED) {
            Log.d("FlowSassLog", "READ_CALL_LOG permission not granted!")
            return list
        }

        try {
            // Null projection to query all columns safely across different ROM implementations
            val cursor = context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                null,
                null,
                null,
                "${CallLog.Calls.DATE} DESC"
            )

            if (cursor == null) {
                Log.w("FlowSassLog", "CallLog cursor is null!")
                runOnUiThread {
                    Toast.makeText(context, "System CallLog database cursor is null!", Toast.LENGTH_SHORT).show()
                }
                return list
            }

            cursor.use {
                val numberIdx = it.getColumnIndex(CallLog.Calls.NUMBER)
                val dateIdx = it.getColumnIndex(CallLog.Calls.DATE)
                val typeIdx = it.getColumnIndex(CallLog.Calls.TYPE)
                val nameIdx = it.getColumnIndex(CallLog.Calls.CACHED_NAME)

                Log.d("FlowSassLog", "Found ${it.count} logs in system database")
                if (it.count == 0) {
                    runOnUiThread {
                        Toast.makeText(context, "Zero call logs returned from system database", Toast.LENGTH_SHORT).show()
                    }
                }

                val rawList = mutableListOf<CallLogEntry>()
                var fetchedCount = 0
                while (it.moveToNext() && fetchedCount < 150) {
                    fetchedCount++
                    val rawNum = if (numberIdx >= 0) it.getString(numberIdx) else ""
                    val number = formatPhoneToLocal(rawNum)
                    val date = if (dateIdx >= 0) it.getLong(dateIdx) else System.currentTimeMillis()
                    val type = if (typeIdx >= 0) it.getInt(typeIdx) else CallLog.Calls.INCOMING_TYPE
                    val cachedName = if (nameIdx >= 0) it.getString(nameIdx) else null

                    val direction = when (type) {
                        CallLog.Calls.INCOMING_TYPE -> "Incoming"
                        CallLog.Calls.OUTGOING_TYPE -> "Outgoing"
                        CallLog.Calls.MISSED_TYPE -> "Missed"
                        else -> "Incoming"
                    }

                    // Check if we resolved details for this phone number locally before
                    val resolved = CallLogManager.getResolvedContact(context, number)
                    var customerExists = resolved?.optBoolean("customerExists", false) ?: (cachedName != null)
                    var customerName = resolved?.optString("customerName", cachedName ?: "") ?: (cachedName ?: "")
                    var status = resolved?.optString("status", if (cachedName != null) "Registered" else "Unresolved") ?: (if (cachedName != null) "Registered" else "Unresolved")

                    if (customerName.isEmpty() || customerName == "Unknown Contact" || customerName == "New Customer" || customerName == "Checking..." || customerName == "Sync Failed") {
                        val contactsName = resolveContactName(context, number)
                        if (!contactsName.isNullOrEmpty()) {
                            customerName = contactsName
                            customerExists = true
                            status = "Registered"
                        } else {
                            customerName = "New Customer"
                        }
                    }

                    rawList.add(
                        CallLogEntry(
                            phone = number,
                            timestamp = date,
                            customerExists = customerExists,
                            customerName = customerName,
                            status = status,
                            callType = direction
                        )
                    )
                }

                // Now group consecutive call log entries from the same number
                for (entry in rawList) {
                    if (list.isEmpty()) {
                        list.add(entry)
                    } else {
                        val lastEntry = list.last()
                        if (lastEntry.phone == entry.phone && lastEntry.callType == entry.callType) {
                            // Merge consecutive call log entry
                            lastEntry.count += 1
                        } else {
                            if (list.size >= 50) break
                            list.add(entry)
                        }
                    }
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
            Log.e("FlowSassLog", "Error reading native call logs: ${e.message}", e)
            runOnUiThread {
                Toast.makeText(context, "Query Error: ${e.message}", Toast.LENGTH_LONG).show()
            }
        }
        return list
    }

    // --- COMPOSE BRANDING LAYOUTS ---

    @Composable
    fun HeaderBar() {
        val appVersionName = remember {
            try {
                packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
            } catch (e: Exception) {
                "1.0.0"
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(BrandSurface)
                .padding(horizontal = 24.dp, vertical = 20.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(
                        text = "Flow SaaS Caller",
                        fontSize = 24.sp,
                        fontWeight = FontWeight.Black,
                        color = AccentAmber,
                        letterSpacing = (-0.5).sp,
                        fontFamily = FontFamily.SansSerif
                    )
                    Text(
                        text = "Real-time POS Integration Service",
                        fontSize = 11.sp,
                        color = TextMuted,
                        fontWeight = FontWeight.Bold
                    )
                }
                IconButton(
                    onClick = {
                        val newValue = !isDarkMode.value
                        isDarkMode.value = newValue
                        sharedPreferences.edit().putBoolean("is_dark_mode", newValue).apply()
                    },
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(BrandBorder.copy(alpha = 0.2f))
                ) {
                    if (isDarkMode.value) {
                        SunIcon(tint = AccentAmber, modifier = Modifier.size(20.dp))
                    } else {
                        MoonIcon(tint = AccentAmber, modifier = Modifier.size(20.dp))
                    }
                }
            }
            Divider(
                modifier = Modifier.padding(top = 16.dp),
                color = BrandBorder,
                thickness = 1.dp
            )
        }
    }

    @Composable
    fun BottomNavBar(selectedTab: Int, onTabSelected: (Int) -> Unit) {
        NavigationBar(
            containerColor = BrandSurface,
            tonalElevation = 0.dp
        ) {
            NavigationBarItem(
                selected = selectedTab == 0,
                onClick = { onTabSelected(0) },
                icon = { Icon(Icons.Default.Phone, contentDescription = null) },
                label = { Text("Call Logs", fontWeight = FontWeight.Bold, fontSize = 10.sp) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = Color.Black,
                    selectedTextColor = AccentAmber,
                    indicatorColor = AccentAmber,
                    unselectedIconColor = TextMuted,
                    unselectedTextColor = TextMuted
                )
            )
            NavigationBarItem(
                selected = selectedTab == 1,
                onClick = { onTabSelected(1) },
                icon = { Icon(Icons.Default.Home, contentDescription = null) },
                label = { Text("Home", fontWeight = FontWeight.Bold, fontSize = 10.sp) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = Color.Black,
                    selectedTextColor = AccentAmber,
                    indicatorColor = AccentAmber,
                    unselectedIconColor = TextMuted,
                    unselectedTextColor = TextMuted
                )
            )
            NavigationBarItem(
                selected = selectedTab == 2,
                onClick = { onTabSelected(2) },
                icon = { Icon(Icons.Default.Settings, contentDescription = null) },
                label = { Text("Settings", fontWeight = FontWeight.Bold, fontSize = 10.sp) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = Color.Black,
                    selectedTextColor = AccentAmber,
                    indicatorColor = AccentAmber,
                    unselectedIconColor = TextMuted,
                    unselectedTextColor = TextMuted
                )
            )
        }
    }

    @Composable
    fun CallsHistoryTab(
        logs: List<CallLogEntry>,
        syncingNumbers: Map<String, Boolean>,
        onSyncLog: (CallLogEntry) -> Unit
    ) {
        if (logs.isEmpty()) {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(
                        Icons.Default.Phone,
                        contentDescription = null,
                        tint = BrandBorder,
                        modifier = Modifier.size(72.dp)
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                    Text(
                        text = "No Phone Calls Detected",
                        color = TextMuted,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Grant Call Log permissions under Settings",
                        color = TextMuted.copy(alpha = 0.6f),
                        fontSize = 12.sp,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 20.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                items(
                    items = logs,
                    key = { log -> log.phone + "_" + log.timestamp }
                ) { log ->
                    CallRow(log, syncingNumbers[log.phone + "_" + log.timestamp] == true, onSyncLog)
                }
            }
        }
    }

    @Composable
    fun CallRow(log: CallLogEntry, isSyncing: Boolean, onSyncLog: (CallLogEntry) -> Unit) {
        Card(
            colors = CardDefaults.cardColors(containerColor = BrandSurface),
            border = BorderStroke(1.dp, BrandBorder),
            shape = RoundedCornerShape(20.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Column {
                        val hasName = !log.customerName.isNullOrEmpty() && 
                                      log.customerName != "New Customer" && 
                                      log.customerName != "Unknown Contact" && 
                                      log.customerName != "Checking..." &&
                                      log.customerName != "Sync Failed"
                        val displayName = if (hasName) log.customerName else log.phone
                        val displayTitle = if (log.count > 1) "$displayName (${log.count})" else displayName

                        Text(
                            text = displayTitle,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Black,
                            color = TextMain
                        )
                        Text(
                            text = (if (hasName) "${log.phone} · " else "") + formatTimestamp(log.timestamp) + " · ${log.callType}",
                            fontSize = 11.sp,
                            color = TextMuted
                        )
                    }
                }

                IconButton(
                    onClick = { onSyncLog(log) },
                    enabled = !isSyncing,
                    modifier = Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(BrandBorder)
                ) {
                    if (isSyncing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            color = AccentAmber,
                            strokeWidth = 2.dp
                        )
                    } else {
                        Icon(
                            Icons.Default.Send,
                            contentDescription = "Sync Info",
                            tint = AccentAmber,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }
    }

    @Composable
    fun CameraIcon(tint: Color) {
        Canvas(modifier = Modifier.size(18.dp)) {
            val w = size.width
            val h = size.height
            
            // Camera body outline path
            val path = Path().apply {
                moveTo(0f, h * 0.25f)
                lineTo(w * 0.3f, h * 0.25f)
                lineTo(w * 0.4f, h * 0.05f)
                lineTo(w * 0.6f, h * 0.05f)
                lineTo(w * 0.7f, h * 0.25f)
                lineTo(w, h * 0.25f)
                lineTo(w, h * 0.9f)
                lineTo(0f, h * 0.9f)
                close()
            }
            drawPath(path = path, color = tint, style = Stroke(width = 3.5f))
            
            // Camera Lens circle
            drawCircle(
                color = tint,
                radius = h * 0.2f,
                center = Offset(w * 0.5f, h * 0.58f),
                style = Stroke(width = 3.5f)
            )
        }
    }

    @Composable
    fun SunIcon(tint: Color, modifier: Modifier = Modifier) {
        Canvas(modifier = modifier) {
            val center = Offset(size.width / 2f, size.height / 2f)
            val radius = size.minDimension / 4.5f
            drawCircle(color = tint, radius = radius, center = center)
            
            val rayCount = 8
            val rayLength = size.minDimension / 7f
            val strokeWidth = 3.5f
            
            for (i in 0 until rayCount) {
                val angle = i * (2 * Math.PI / rayCount)
                val startX = (center.x + radius * 1.4f * Math.cos(angle)).toFloat()
                val startY = (center.y + radius * 1.4f * Math.sin(angle)).toFloat()
                val endX = (center.x + (radius * 1.4f + rayLength) * Math.cos(angle)).toFloat()
                val endY = (center.y + (radius * 1.4f + rayLength) * Math.sin(angle)).toFloat()
                
                drawLine(
                    color = tint,
                    start = Offset(startX, startY),
                    end = Offset(endX, endY),
                    strokeWidth = strokeWidth
                )
            }
        }
    }

    @Composable
    fun MoonIcon(tint: Color, modifier: Modifier = Modifier) {
        Canvas(modifier = modifier) {
            val w = size.width
            val h = size.height
            
            val path1 = Path().apply {
                addOval(Rect(0f, 0f, w, h))
            }
            
            val path2 = Path().apply {
                addOval(Rect(w * 0.28f, -h * 0.02f, w * 1.28f, h * 0.98f))
            }
            
            val crescentPath = Path.combine(
                PathOperation.Difference,
                path1,
                path2
            )
            
            drawPath(path = crescentPath, color = tint)
        }
    }

    @Composable
    fun ConnectionTab(
        serverUrl: String,
        pairedToken: String,
        onUrlChanged: (String) -> Unit,
        onScanClick: () -> Unit,
        onTestClick: () -> Unit
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Spacer(modifier = Modifier.height(10.dp))

            Text(
                text = "POS Server Link Settings",
                fontSize = 20.sp,
                fontWeight = FontWeight.Black,
                color = TextMain
            )

            Card(
                colors = CardDefaults.cardColors(containerColor = BrandSurface),
                border = BorderStroke(1.dp, BrandBorder),
                shape = RoundedCornerShape(24.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Text(
                        text = "LINK CONFIGURATION",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Black,
                        color = TextMuted,
                        letterSpacing = 1.sp
                    )

                    // URL Input field spanning full width
                    OutlinedTextField(
                        value = serverUrl,
                        onValueChange = onUrlChanged,
                        label = { Text("Server URL / Tunnel IP") },
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = AccentAmber,
                            unfocusedBorderColor = BrandBorder,
                            cursorColor = AccentAmber
                        )
                    )

                    if (pairedToken.isNotEmpty()) {
                        Text(
                            text = "PAIRED TERMINAL TOKEN:\n$pairedToken",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = AccentEmerald,
                            modifier = Modifier.padding(top = 4.dp)
                        )
                    } else {
                        Text(
                            text = "NO PAIRING TOKEN (Broadcast Mode)",
                            fontSize = 10.sp,
                            color = TextMuted,
                            modifier = Modifier.padding(top = 4.dp)
                        )
                    }

                    Divider(color = BrandBorder, thickness = 1.dp)

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Send Call Info to Server",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = TextMain
                            )
                            Text(
                                text = "Allows broadcasting caller data to POS",
                                fontSize = 10.sp,
                                color = TextMuted
                            )
                        }
                        var sendCallInfo by remember { mutableStateOf(sharedPreferences.getBoolean("send_call_info", true)) }
                        Switch(
                            checked = sendCallInfo,
                            onCheckedChange = { checked ->
                                sendCallInfo = checked
                                sharedPreferences.edit().putBoolean("send_call_info", checked).apply()
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.Black,
                                checkedTrackColor = AccentAmber,
                                uncheckedThumbColor = TextMuted,
                                uncheckedTrackColor = BrandBorder
                            )
                        )
                    }

                    Divider(color = BrandBorder, thickness = 1.dp)

                    // Scan QR Code button spanning full width with Camera Icon
                    Button(
                        onClick = onScanClick,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentAmber)
                    ) {
                        CameraIcon(tint = Color.Black)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Scan QR Code", color = Color.Black, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }

                    // Test Connection button spanning full width
                    Button(
                        onClick = onTestClick,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = BrandBorder)
                    ) {
                        Text("Test Connection Protocol", color = TextMain, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }
            }

            Text(
                text = "Ensure that your mobile device and the local server are connected to the same Wi-Fi environment, or set up a tunnel link for remote operations.",
                fontSize = 11.sp,
                color = TextMuted,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(horizontal = 12.dp)
            )
        }
    }

    @Composable
    fun SettingsTab() {
        val isOverlay by isOverlayGranted
        val isPhoneState by isPhoneStateGranted
        val isScreener by isScreenerGranted
        val isBattery by isBatteryExempt

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = "DEVICE PERMISSIONS CONTROL",
                fontSize = 10.sp,
                fontWeight = FontWeight.Black,
                color = TextMuted,
                letterSpacing = 1.sp,
                modifier = Modifier.padding(bottom = 4.dp)
            )

            PermissionRowCard(
                title = "Access Phone State & Call Logs",
                description = "Required to read caller numbers on call alerts.",
                isGranted = isPhoneState,
                onGrantClick = {
                    requestCallPermissions()
                    refreshPermissionStates()
                }
            )

            PermissionRowCard(
                title = "Display Over Other Apps",
                description = "Required to overlay popups on order taker screen.",
                isGranted = isOverlay,
                onGrantClick = {
                    requestOverlayPermission()
                    refreshPermissionStates()
                }
            )

            PermissionRowCard(
                title = "Default Call Screening App",
                description = "System role needed to capture numbers on Android 10+.",
                isGranted = isScreener,
                onGrantClick = {
                    requestCallScreeningRole()
                    refreshPermissionStates()
                }
            )

            PermissionRowCard(
                title = "Battery Optimization Bypass",
                description = "Prevents Android OS from killing background listener.",
                isGranted = isBattery,
                onGrantClick = {
                    requestBatteryOptimizationExemption()
                    refreshPermissionStates()
                }
            )

            Divider(color = BrandBorder, modifier = Modifier.padding(vertical = 8.dp))

            Text(
                text = "APP PREFERENCES & CONTROLS",
                fontSize = 10.sp,
                fontWeight = FontWeight.Black,
                color = TextMuted,
                letterSpacing = 1.sp,
                modifier = Modifier.padding(bottom = 4.dp)
            )

            Card(
                colors = CardDefaults.cardColors(containerColor = BrandSurface),
                border = BorderStroke(1.dp, BrandBorder),
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // Show Overlay Toggle Row
                    var showOverlayToggle by remember { mutableStateOf(sharedPreferences.getBoolean("show_floating_overlay", true)) }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Show Floating Overlay",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = TextMain
                            )
                            Text(
                                text = "Show incoming call notification overlay on screen",
                                fontSize = 10.sp,
                                color = TextMuted
                            )
                        }
                        Switch(
                            checked = showOverlayToggle,
                            onCheckedChange = { checked ->
                                showOverlayToggle = checked
                                sharedPreferences.edit().putBoolean("show_floating_overlay", checked).apply()
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.Black,
                                checkedTrackColor = AccentAmber,
                                uncheckedThumbColor = TextMuted,
                                uncheckedTrackColor = BrandBorder
                            )
                        )
                    }

                    Divider(color = BrandBorder, thickness = 1.dp)

                    // Manual Confirmation Send Toggle Row
                    var manualSendToggle by remember { mutableStateOf(sharedPreferences.getBoolean("manual_confirmation_send", false)) }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Manual Send Confirmation",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = TextMain
                            )
                            Text(
                                text = "Require clicking 'Send' inside the overlay before sending info to POS",
                                fontSize = 10.sp,
                                color = TextMuted
                            )
                        }
                        Switch(
                            checked = manualSendToggle,
                            onCheckedChange = { checked ->
                                manualSendToggle = checked
                                sharedPreferences.edit().putBoolean("manual_confirmation_send", checked).apply()
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.Black,
                                checkedTrackColor = AccentAmber,
                                uncheckedThumbColor = TextMuted,
                                uncheckedTrackColor = BrandBorder
                            )
                        )
                    }

                    Divider(color = BrandBorder, thickness = 1.dp)

                    // Show Floating Bubble Toggle Row
                    var showBubbleToggle by remember { mutableStateOf(sharedPreferences.getBoolean("show_floating_bubble", true)) }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Show Floating Bubble Dialer",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = TextMain
                            )
                            Text(
                                text = "Persistent floating shortcut to manually dial or select contacts",
                                fontSize = 10.sp,
                                color = TextMuted
                            )
                        }
                        Switch(
                            checked = showBubbleToggle,
                            onCheckedChange = { checked ->
                                showBubbleToggle = checked
                                sharedPreferences.edit().putBoolean("show_floating_bubble", checked).apply()
                                val serviceIntent = Intent(this@MainActivity, ScreenScraperAccessibilityService::class.java)
                                if (checked) {
                                    if (checkOverlayPermission()) {
                                        try {
                                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                                startForegroundService(serviceIntent)
                                            } else {
                                                startService(serviceIntent)
                                            }
                                        } catch (e: Exception) {
                                            Log.e("MainActivity", "Failed to start service: ${e.message}")
                                        }
                                    }
                                } else {
                                    try {
                                        stopService(serviceIntent)
                                    } catch (e: Exception) {
                                        Log.e("MainActivity", "Failed to stop service: ${e.message}")
                                    }
                                }
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.Black,
                                checkedTrackColor = AccentAmber,
                                uncheckedThumbColor = TextMuted,
                                uncheckedTrackColor = BrandBorder
                            )
                        )
                    }
                }
            }
        }
    }

    @Composable
    fun PermissionRowCard(
        title: String,
        description: String,
        isGranted: Boolean,
        onGrantClick: () -> Unit
    ) {
        Card(
            colors = CardDefaults.cardColors(containerColor = BrandSurface),
            border = BorderStroke(1.dp, BrandBorder),
            shape = RoundedCornerShape(20.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(CircleShape)
                            .background(
                                if (isGranted) AccentEmerald.copy(alpha = 0.12f)
                                else AccentCrimson.copy(alpha = 0.12f)
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = if (isGranted) Icons.Default.Check else Icons.Default.Warning,
                            contentDescription = null,
                            tint = if (isGranted) AccentEmerald else AccentCrimson,
                            modifier = Modifier.size(18.dp)
                        )
                    }

                    Column {
                        Text(
                            text = title,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Black,
                            color = TextMain
                        )
                        Text(
                            text = description,
                            fontSize = 11.sp,
                            color = TextMuted
                        )
                    }
                }

                Button(
                    onClick = onGrantClick,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isGranted) AccentEmerald.copy(alpha = 0.15f) else AccentCrimson.copy(alpha = 0.15f)
                    ),
                    border = BorderStroke(
                        width = 1.dp,
                        color = if (isGranted) AccentEmerald.copy(alpha = 0.4f) else AccentCrimson.copy(alpha = 0.4f)
                    ),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.padding(start = 12.dp)
                ) {
                    Text(
                        text = if (isGranted) "Active" else "Grant",
                        fontWeight = FontWeight.Bold,
                        fontSize = 11.sp,
                        color = if (isGranted) AccentEmerald else AccentCrimson
                    )
                }
            }
        }
    }

    // --- ACTION INTEGRATION HELPERS ---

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

    private fun testWebhook(baseUrl: String) {
        val formattedUrl = formatServerUrl(baseUrl)
        if (formattedUrl.isEmpty()) {
            Toast.makeText(this, "URL cannot be empty", Toast.LENGTH_SHORT).show()
            return
        }
        val targetUrl = if (formattedUrl.endsWith("/")) "${formattedUrl}api/incoming-call" else "$formattedUrl/api/incoming-call"

        try {
            val client = OkHttpClient()
            val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
            val token = sharedPreferences.getString("terminal_token", "") ?: ""
            val json = "{\"phone\":\"+923000000000\",\"terminalToken\":\"$token\"}"
            val body = json.toRequestBody(mediaType)

            val request = Request.Builder()
                .url(targetUrl)
                .post(body)
                .build()

            client.newCall(request).enqueue(object : Callback {
                override fun onFailure(call: Call, e: IOException) {
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "Connection Failed: ${e.message}", Toast.LENGTH_LONG).show()
                    }
                }

                override fun onResponse(call: Call, response: Response) {
                    runOnUiThread {
                        if (response.isSuccessful) {
                            Toast.makeText(this@MainActivity, "Success! Server Link Established", Toast.LENGTH_SHORT).show()
                        } else if (response.code == 403) {
                            Toast.makeText(this@MainActivity, "Feature Disabled: Please upgrade your plan.", Toast.LENGTH_LONG).show()
                        } else {
                            Toast.makeText(this@MainActivity, "Server Error: ${response.code}", Toast.LENGTH_LONG).show()
                        }
                    }
                }
            })
        } catch (e: Exception) {
            Toast.makeText(this, "Invalid URL format: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun syncSingleCallLog(
        entry: CallLogEntry, 
        baseUrl: String, 
        syncingNumbers: MutableMap<String, Boolean>
    ) {
        val formattedUrl = formatServerUrl(baseUrl)
        if (formattedUrl.isEmpty()) {
            Toast.makeText(this, "Configure Server Link First", Toast.LENGTH_SHORT).show()
            return
        }
        val targetUrl = if (formattedUrl.endsWith("/")) "${formattedUrl}api/incoming-call" else "$formattedUrl/api/incoming-call"

        val syncKey = entry.phone + "_" + entry.timestamp
        syncingNumbers[syncKey] = true

        val client = OkHttpClient()
        val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
        val token = sharedPreferences.getString("terminal_token", "") ?: ""
        val json = JSONObject().apply {
            put("phone", entry.phone)
            put("name", entry.customerName)
            put("terminalToken", token)
        }.toString()
        val body = json.toRequestBody(mediaType)

        val request = Request.Builder()
            .url(targetUrl)
            .post(body)
            .build()

        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                runOnUiThread {
                    syncingNumbers[syncKey] = false
                    Toast.makeText(this@MainActivity, "Sync failed: ${e.message}", Toast.LENGTH_SHORT).show()
                    CallLogManager.saveResolvedContact(
                        context = this@MainActivity,
                        phone = entry.phone,
                        customerExists = entry.customerExists,
                        customerName = entry.customerName,
                        status = "Failed"
                    )
                    refreshCallLogs()
                }
            }

            override fun onResponse(call: Call, response: Response) {
                if (response.isSuccessful) {
                    try {
                        val resBody = response.body?.string()
                        if (!resBody.isNullOrEmpty()) {
                            val jsonObj = JSONObject(resBody)
                            val customerExists = jsonObj.optBoolean("customerExists", false)
                            val customerName = jsonObj.optString("customerName", "New Customer")
                            val status = if (customerExists) "Registered" else "New"

                            CallLogManager.saveResolvedContact(
                                context = this@MainActivity,
                                phone = entry.phone,
                                customerExists = customerExists,
                                customerName = customerName,
                                status = status
                            )
                            runOnUiThread {
                                syncingNumbers[syncKey] = false
                                Toast.makeText(this@MainActivity, "Synced Resolved Details!", Toast.LENGTH_SHORT).show()
                                refreshCallLogs()
                            }
                        }
                    } catch (e: Exception) {
                        runOnUiThread {
                            syncingNumbers[syncKey] = false
                        }
                        e.printStackTrace()
                    }
                } else {
                    runOnUiThread {
                        syncingNumbers[syncKey] = false
                        CallLogManager.saveResolvedContact(
                            context = this@MainActivity,
                            phone = entry.phone,
                            customerExists = entry.customerExists,
                            customerName = entry.customerName,
                            status = "Failed"
                        )
                        refreshCallLogs()
                        if (response.code == 403) {
                            Toast.makeText(this@MainActivity, "Feature Disabled: Please upgrade your plan.", Toast.LENGTH_LONG).show()
                        } else {
                            Toast.makeText(this@MainActivity, "Server Error: ${response.code}", Toast.LENGTH_SHORT).show()
                        }
                    }
                }
            }
        })
    }

    private fun formatTimestamp(timestamp: Long): String {
        val diff = System.currentTimeMillis() - timestamp
        return when {
            diff < 60000 -> "Just now"
            diff < 3600000 -> "${diff / 60000}m ago"
            else -> {
                val sdf = SimpleDateFormat("dd MMM, hh:mm a", Locale.getDefault())
                sdf.format(Date(timestamp))
            }
        }
    }

    private fun checkOverlayPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Settings.canDrawOverlays(this)
        } else {
            true
        }
    }

    private fun checkPhoneStatePermission(): Boolean {
        val phoneState = ContextCompat.checkSelfPermission(this, android.Manifest.permission.READ_PHONE_STATE)
        val callLog = ContextCompat.checkSelfPermission(this, android.Manifest.permission.READ_CALL_LOG)
        val contacts = ContextCompat.checkSelfPermission(this, android.Manifest.permission.READ_CONTACTS)
        val notifications = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(this, android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        return phoneState == PackageManager.PERMISSION_GRANTED && 
               callLog == PackageManager.PERMISSION_GRANTED && 
               contacts == PackageManager.PERMISSION_GRANTED &&
               notifications
    }

    private fun requestCallPermissions() {
        val permsList = mutableListOf(
            android.Manifest.permission.READ_PHONE_STATE,
            android.Manifest.permission.READ_CALL_LOG,
            android.Manifest.permission.READ_CONTACTS
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permsList.add(android.Manifest.permission.POST_NOTIFICATIONS)
        }
        ActivityCompat.requestPermissions(this, permsList.toTypedArray(), PERMISSION_REQUEST_CODE)
    }

    private fun requestOverlayPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (!Settings.canDrawOverlays(this)) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:$packageName")
                )
                startActivity(intent)
            } else {
                Toast.makeText(this, "Overlay permission already granted", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun checkCallScreeningRole(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = getSystemService(Context.ROLE_SERVICE) as RoleManager
            roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)
        } else {
            true
        }
    }

    private fun requestCallScreeningRole() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = getSystemService(Context.ROLE_SERVICE) as RoleManager
            if (!roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) {
                val intent = roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING)
                startActivityForResult(intent, 456)
            } else {
                Toast.makeText(this, "Call Screening role already granted", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun checkBatteryOptimizationExemption(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
            return powerManager.isIgnoringBatteryOptimizations(packageName)
        }
        return true
    }

    private fun requestBatteryOptimizationExemption() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:$packageName")
                }
                startActivity(intent)
            } catch (e: Exception) {
                val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                startActivity(intent)
            }
        }
    }

    private fun startQrScanner(onUrlScanned: (String) -> Unit) {
        val scanner = GmsBarcodeScanning.getClient(this)
        scanner.startScan()
            .addOnSuccessListener { barcode: Barcode ->
                val rawValue = barcode.rawValue
                if (!rawValue.isNullOrEmpty()) {
                    runOnUiThread {
                        onUrlScanned(rawValue)
                        Toast.makeText(this, "QR Code Scanned: $rawValue", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            .addOnFailureListener { e: Exception ->
                runOnUiThread {
                    Toast.makeText(this, "Scanner failed: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val actionSelectContact = intent.getBooleanExtra("action_select_contact", false)
        if (actionSelectContact) {
            launchContactPicker()
        }
    }

    private fun launchContactPicker() {
        val intent = Intent(Intent.ACTION_PICK, android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
        startActivityForResult(intent, CONTACT_PICKER_REQUEST_CODE)
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == CONTACT_PICKER_REQUEST_CODE && resultCode == RESULT_OK) {
            val contactUri = data?.data ?: return
            val projection = arrayOf(
                android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER,
                android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME
            )
            contentResolver.query(contactUri, projection, null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val numberIdx = cursor.getColumnIndex(android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER)
                    val nameIdx = cursor.getColumnIndex(android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
                    if (numberIdx >= 0) {
                        val number = cursor.getString(numberIdx)
                        val name = if (nameIdx >= 0) cursor.getString(nameIdx) else ""
                        val serverUrl = sharedPreferences.getString("server_url", "http://192.168.1.100:3001") ?: "http://192.168.1.100:3001"
                        sendSelectedContactToPOS(serverUrl, number, name)
                    }
                }
            }
        }
    }

    private fun sendSelectedContactToPOS(baseUrl: String, phone: String, name: String) {
        val formattedUrl = formatServerUrl(baseUrl)
        if (formattedUrl.isEmpty()) {
            Toast.makeText(this, "POS Server URL is not configured", Toast.LENGTH_SHORT).show()
            finish()
            return
        }
        val targetUrl = if (formattedUrl.endsWith("/")) "${formattedUrl}api/incoming-call" else "$formattedUrl/api/incoming-call"

        val cleanPhone = formatPhoneToLocal(phone)
        Toast.makeText(this, "Sending $cleanPhone ($name) to POS...", Toast.LENGTH_SHORT).show()

        val client = OkHttpClient()
        val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
        
        val token = sharedPreferences.getString("terminal_token", "") ?: ""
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
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "POS Connection Failed", Toast.LENGTH_SHORT).show()
                    finish()
                }
            }

            override fun onResponse(call: Call, response: Response) {
                response.use {
                    runOnUiThread {
                        if (it.isSuccessful) {
                            Toast.makeText(this@MainActivity, "Successfully sent to POS", Toast.LENGTH_SHORT).show()
                        } else if (it.code == 403) {
                            Toast.makeText(this@MainActivity, "Feature Disabled: Please upgrade your plan.", Toast.LENGTH_LONG).show()
                        } else {
                            Toast.makeText(this@MainActivity, "Server Error: ${it.code}", Toast.LENGTH_SHORT).show()
                        }
                        finish()
                    }
                }
            }
        })
    }
}
