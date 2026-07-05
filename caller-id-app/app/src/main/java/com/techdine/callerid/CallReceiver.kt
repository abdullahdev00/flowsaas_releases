package com.techdine.callerid

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.telephony.TelephonyManager
import android.util.Log

class CallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val state = intent.getStringExtra(TelephonyManager.EXTRA_STATE)
        Log.d("TechDineCallReceiver", "Phone state changed: $state")

        if (state == TelephonyManager.EXTRA_STATE_RINGING) {
            val incomingNumber = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER)
            Log.d("TechDineCallReceiver", "Incoming call ringing from: $incomingNumber")
            
            if (!incomingNumber.isNullOrEmpty()) {
                // Start the overlay service to display the UI bubble and send webhook
                val serviceIntent = Intent(context, CallOverlayService::class.java).apply {
                    putExtra("phone_number", incomingNumber)
                }
                
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                    context.startForegroundService(serviceIntent)
                } else {
                    context.startService(serviceIntent)
                }
            }
        }
    }
}
