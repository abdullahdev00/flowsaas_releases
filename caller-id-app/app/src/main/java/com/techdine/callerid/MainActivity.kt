package com.techdine.callerid

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException

class MainActivity : ComponentActivity() {

    private val PERMISSION_REQUEST_CODE = 123
    private lateinit var sharedPreferences: android.content.SharedPreferences

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sharedPreferences = getSharedPreferences("TechDineCallerIDPrefs", Context.MODE_PRIVATE)

        setContent {
            var serverUrl by remember { mutableStateOf(sharedPreferences.getString("server_url", "http://192.168.1.100:3001") ?: "http://192.168.1.100:3001") }
            var isOverlayGranted by remember { mutableStateOf(checkOverlayPermission()) }
            var isPhoneStateGranted by remember { mutableStateOf(checkPhoneStatePermission()) }

            Surface(
                modifier = Modifier.fillMaxSize(),
                color = MaterialTheme.colorScheme.background
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Text(
                        text = "TechDine Caller ID Config",
                        style = MaterialTheme.typography.headlineMedium,
                        modifier = Modifier.padding(bottom = 16.dp)
                    )

                    OutlinedTextField(
                        value = serverUrl,
                        onValueChange = {
                            serverUrl = it
                            sharedPreferences.edit().putString("server_url", it).apply()
                        },
                        label = { Text("Server URL (Tunnel or Local IP)") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    Button(
                        onClick = {
                            requestPermissions()
                            isPhoneStateGranted = checkPhoneStatePermission()
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isPhoneStateGranted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error
                        )
                    ) {
                        Text(if (isPhoneStateGranted) "✓ Call Permissions Active" else "Grant Call Permissions")
                    }

                    Button(
                        onClick = {
                            requestOverlayPermission()
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isOverlayGranted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error
                        )
                    ) {
                        Text(if (isOverlayGranted) "✓ Overlay Permission Active" else "Grant Overlay Permission")
                    }

                    Spacer(modifier = Modifier.height(16.dp))

                    Button(
                        onClick = {
                            testWebhook(serverUrl)
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Test Server Connection")
                    }

                    Text(
                        text = "Make sure the server is online and reachable from this phone.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        // Refresh permissions status on resume
        setContent {
            var serverUrl by remember { mutableStateOf(sharedPreferences.getString("server_url", "http://192.168.1.100:3001") ?: "http://192.168.1.100:3001") }
            var isOverlayGranted by remember { mutableStateOf(checkOverlayPermission()) }
            var isPhoneStateGranted by remember { mutableStateOf(checkPhoneStatePermission()) }

            Surface(
                modifier = Modifier.fillMaxSize(),
                color = MaterialTheme.colorScheme.background
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Text(
                        text = "TechDine Caller ID Config",
                        style = MaterialTheme.typography.headlineMedium,
                        modifier = Modifier.padding(bottom = 16.dp)
                    )

                    OutlinedTextField(
                        value = serverUrl,
                        onValueChange = {
                            serverUrl = it
                            sharedPreferences.edit().putString("server_url", it).apply()
                        },
                        label = { Text("Server URL (Tunnel or Local IP)") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    Button(
                        onClick = {
                            requestPermissions()
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isPhoneStateGranted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error
                        )
                    ) {
                        Text(if (isPhoneStateGranted) "✓ Call Permissions Active" else "Grant Call Permissions")
                    }

                    Button(
                        onClick = {
                            requestOverlayPermission()
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isOverlayGranted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error
                        )
                    ) {
                        Text(if (isOverlayGranted) "✓ Overlay Permission Active" else "Grant Overlay Permission")
                    }

                    Spacer(modifier = Modifier.height(16.dp))

                    Button(
                        onClick = {
                            testWebhook(serverUrl)
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Test Server Connection")
                    }

                    Text(
                        text = "Make sure the server is online and reachable from this phone.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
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
        return phoneState == PackageManager.PERMISSION_GRANTED && callLog == PackageManager.PERMISSION_GRANTED
    }

    private fun requestPermissions() {
        val permissions = arrayOf(
            android.Manifest.permission.READ_PHONE_STATE,
            android.Manifest.permission.READ_CALL_LOG
        )
        ActivityCompat.requestPermissions(this, permissions, PERMISSION_REQUEST_CODE)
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

    private fun testWebhook(baseUrl: String) {
        val client = OkHttpClient()
        val mediaType = "application/json; charset=utf-8".toMediaTypeOrNull()
        val json = "{\"phone\":\"+923000000000\"}"
        val body = json.toRequestBody(mediaType)
        
        val targetUrl = if (baseUrl.endsWith("/")) "${baseUrl}api/incoming-call" else "$baseUrl/api/incoming-call"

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
                        Toast.makeText(this@MainActivity, "Success! Server Received Test Call", Toast.LENGTH_SHORT).show()
                    } else {
                        Toast.makeText(this@MainActivity, "Server Error: ${response.code}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        })
    }
}
