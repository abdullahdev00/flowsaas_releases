package com.techdine.callerid

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

data class CallLogEntry(
    val phone: String,
    val timestamp: Long,
    val customerExists: Boolean,
    val customerName: String,
    val status: String, // "Unresolved" | "Registered" | "New" | "Failed"
    val callType: String, // "Incoming" | "Outgoing" | "Missed"
    var count: Int = 1
)

object CallLogManager {
    private const val PREFS_NAME = "FlowSassResolvedCache"

    private fun getPrefs(context: Context): SharedPreferences {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    @Synchronized
    fun getResolvedContact(context: Context, phone: String): JSONObject? {
        val prefs = getPrefs(context)
        val cleanPhone = phone.replace("[^0-9+]".toRegex(), "")
        val jsonStr = prefs.getString(cleanPhone, null) ?: return null
        return try {
            JSONObject(jsonStr)
        } catch (e: Exception) {
            null
        }
    }

    @Synchronized
    fun saveResolvedContact(context: Context, phone: String, customerExists: Boolean, customerName: String, status: String) {
        val prefs = getPrefs(context)
        val cleanPhone = phone.replace("[^0-9+]".toRegex(), "")
        try {
            val obj = JSONObject().apply {
                put("customerExists", customerExists)
                put("customerName", customerName)
                put("status", status)
            }
            prefs.edit().putString(cleanPhone, obj.toString()).apply()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    // Compatibility methods for CallOverlayService
    fun addLog(context: Context, phone: String, timestamp: Long, customerExists: Boolean, customerName: String, status: String) {
        saveResolvedContact(context, phone, customerExists, customerName, status)
    }

    fun updateLog(context: Context, phone: String, timestamp: Long, customerExists: Boolean, customerName: String, status: String) {
        saveResolvedContact(context, phone, customerExists, customerName, status)
    }
}
