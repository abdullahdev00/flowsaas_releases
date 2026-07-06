package com.techdine.callerid

import android.telecom.CallScreeningService
import android.telecom.Call
import android.content.Intent
import android.os.Build
import android.util.Log

class FlowSassCallScreeningService : CallScreeningService() {
    override fun onScreenCall(callDetails: Call.Details) {
        val handle = callDetails.handle
        if (handle != null) {
            val scheme = handle.scheme
            if (scheme == "tel") {
                val phoneNumber = handle.schemeSpecificPart
                Log.d("FlowSassScreening", "Incoming Call Screening Phone: $phoneNumber")

                if (!phoneNumber.isNullOrEmpty()) {
                    // Trigger the CallOverlayService to send the webhook and draw floating UI
                    val serviceIntent = Intent(this, CallOverlayService::class.java).apply {
                        putExtra("phone_number", phoneNumber)
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(serviceIntent)
                    } else {
                        startService(serviceIntent)
                    }
                }
            }
        }

        // Allow the call to proceed normally without blocking or rejecting
        val response = CallResponse.Builder()
            .setDisallowCall(false)
            .setRejectCall(false)
            .setSkipCallLog(false)
            .setSkipNotification(false)
            .build()
        respondToCall(callDetails, response)
    }
}
