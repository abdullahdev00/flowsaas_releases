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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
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

    // Refined HSL-tailored Modern Dark Palette
    private val BrandDark = Color(0xFF09090B)       // Zinc 950
    private val BrandSurface = Color(0xFF0F0F11)    // Deep Zinc
    private val BrandCard = Color(0xFF18181B)       // Zinc 900
    private val BrandBorder = Color(0xFF27272A)     // Zinc 800
    private val AccentAmber = Color(0xFFF59E0B)     // Brand Amber/Gold
    private val AccentEmerald = Color(0xFF10B981)   // Status Green
    private val AccentCrimson = Color(0xFFEF4444)   // Alert Red
    private val TextMain = Color(0xFFFAFAFA)
    private val TextMuted = Color(0xFFA1A1AA)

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

        val actionSelectContact = intent?.getBooleanExtra("action_select_contact", false) ?: false
        if (actionSelectContact) {
            launchContactPicker()
        }

        setContent {
            var selectedTab by remember { mutableStateOf(1) } // Default to Home (Connection)
            var serverUrl by remember { mutableStateOf(sharedPreferences.getString("server_url", "http://192.168.1.100:3001") ?: "http://192.168.1.100:3001") }

            LaunchedEffect(selectedTab) {
                if (selectedTab == 0) {
                    refreshCallLogs()
                }
            }

            MaterialTheme(
                colorScheme = darkColorScheme(
                    background = BrandDark,
                    surface = BrandSurface,
                    primary = AccentAmber,
                    secondary = AccentEmerald,
                    onBackground = TextMain,
                    onSurface = TextMain
                )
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
                                onSyncLog = { entry -> syncSingleCallLog(entry, serverUrl) }
                            )
                            1 -> ConnectionTab(
                                serverUrl = serverUrl,
                                onUrlChanged = {
                                    serverUrl = it
                                    sharedPreferences.edit().putString("server_url", it).apply()
                                },
                                onScanClick = {
                                    startQrScanner { scannedUrl ->
                                        serverUrl = scannedUrl
                                        sharedPreferences.edit().putString("server_url", scannedUrl).apply()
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

                var fetchedCount = 0
                while (it.moveToNext() && fetchedCount < 50) {
                    fetchedCount++
                    val number = if (numberIdx >= 0) it.getString(numberIdx) else ""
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
                    val customerExists = resolved?.optBoolean("customerExists", false) ?: (cachedName != null)
                    val customerName = resolved?.optString("customerName", cachedName ?: "Unknown Contact") ?: (cachedName ?: "Unknown Contact")
                    val status = resolved?.optString("status", if (cachedName != null) "Registered" else "Unresolved") ?: (if (cachedName != null) "Registered" else "Unresolved")

                    list.add(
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
                
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(AccentEmerald.copy(alpha = 0.1f))
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(5.dp)
                            .clip(CircleShape)
                            .background(AccentEmerald)
                    )
                    Text(
                        text = "v$appVersionName",
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Black,
                        color = AccentEmerald
                    )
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
    fun CallsHistoryTab(logs: List<CallLogEntry>, onSyncLog: (CallLogEntry) -> Unit) {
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
                items(logs) { log ->
                    CallRow(log, onSyncLog)
                }
            }
        }
    }

    @Composable
    fun CallRow(log: CallLogEntry, onSyncLog: (CallLogEntry) -> Unit) {
        val (directionIcon, directionColor) = when (log.callType) {
            "Incoming" -> "↓" to AccentEmerald
            "Outgoing" -> "↑" to TextMuted
            "Missed" -> "×" to AccentCrimson
            else -> "↓" to AccentEmerald
        }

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
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                            .background(directionColor.copy(alpha = 0.12f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = directionIcon,
                            color = directionColor,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Black
                        )
                    }

                    Column {
                        Text(
                            text = log.phone,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Black,
                            color = TextMain
                        )
                        Text(
                            text = formatTimestamp(log.timestamp) + " · ${log.callType}",
                            fontSize = 11.sp,
                            color = TextMuted
                        )
                        Spacer(modifier = Modifier.height(6.dp))

                        val badgeColor = when (log.status) {
                            "Registered" -> AccentEmerald
                            "New" -> AccentAmber
                            "Failed" -> AccentCrimson
                            else -> TextMuted
                        }
                        val badgeText = when (log.status) {
                            "Registered" -> "✓ Registered: ${log.customerName}"
                            "New" -> "New Customer"
                            "Failed" -> "Sync Failed"
                            else -> "Sync Pending"
                        }

                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(badgeColor.copy(alpha = 0.15f))
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Text(
                                text = badgeText.uppercase(),
                                color = badgeColor,
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Black,
                                letterSpacing = 0.5.sp
                            )
                        }
                    }
                }

                IconButton(
                    onClick = { onSyncLog(log) },
                    modifier = Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(BrandBorder)
                ) {
                    Icon(
                        Icons.Default.Refresh,
                        contentDescription = "Sync Info",
                        tint = AccentAmber,
                        modifier = Modifier.size(18.dp)
                    )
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
    fun ConnectionTab(
        serverUrl: String,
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
        val isAccessibility by isAccessibilityGranted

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

            PermissionRowCard(
                title = "WhatsApp Screen Scraper (Accessibility)",
                description = "Required to overlay bubble and read numbers from WhatsApp chat screens.",
                isGranted = isAccessibility,
                onGrantClick = {
                    try {
                        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                        startActivity(intent)
                    } catch (e: Exception) {
                        Toast.makeText(this@MainActivity, "Could not open accessibility settings", Toast.LENGTH_SHORT).show()
                    }
                    refreshPermissionStates()
                }
            )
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
            val json = "{\"phone\":\"+923000000000\"}"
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

    private fun syncSingleCallLog(entry: CallLogEntry, baseUrl: String) {
        val formattedUrl = formatServerUrl(baseUrl)
        if (formattedUrl.isEmpty()) {
            Toast.makeText(this, "Configure Server Link First", Toast.LENGTH_SHORT).show()
            return
        }
        val targetUrl = if (formattedUrl.endsWith("/")) "${formattedUrl}api/incoming-call" else "$formattedUrl/api/incoming-call"

        val client = OkHttpClient()
        val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
        val json = "{\"phone\":\"${entry.phone}\"}"
        val body = json.toRequestBody(mediaType)

        val request = Request.Builder()
            .url(targetUrl)
            .post(body)
            .build()

        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Sync failed: ${e.message}", Toast.LENGTH_SHORT).show()
                    CallLogManager.saveResolvedContact(
                        context = this@MainActivity,
                        phone = entry.phone,
                        customerExists = false,
                        customerName = "Sync Failed",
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
                                Toast.makeText(this@MainActivity, "Synced Resolved Details!", Toast.LENGTH_SHORT).show()
                                refreshCallLogs()
                            }
                        }
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }
                } else {
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "Server Error: ${response.code}", Toast.LENGTH_SHORT).show()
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

        val cleanPhone = phone.replace(Regex("[\\s-+]"), "")
        Toast.makeText(this, "Sending $cleanPhone ($name) to POS...", Toast.LENGTH_SHORT).show()

        val client = OkHttpClient()
        val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
        
        val escapedName = name.replace("\"", "\\\"")
        val json = "{\"phone\":\"$cleanPhone\",\"name\":\"$escapedName\"}"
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
                        } else {
                            Toast.makeText(this@MainActivity, "Server Error: ${response.code}", Toast.LENGTH_SHORT).show()
                        }
                        finish()
                    }
                }
            }
        })
    }
}
