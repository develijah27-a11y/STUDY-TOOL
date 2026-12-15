package com.somaug.academic.focus

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.webkit.JavascriptInterface

/**
 * Native Android Notification Policy & Do Not Disturb Bridge for SomaUG Academic.
 * Attach to the app's WebView via:
 *   webView.addJavascriptInterface(FocusModeBridge(context), "SomaUGAndroidFocus")
 *
 * Requires AndroidManifest.xml permission:
 *   <uses-permission android:name="android.permission.ACCESS_NOTIFICATION_POLICY" />
 */
class FocusModeBridge(private val context: Context) {

    private val nm: NotificationManager =
        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private var previousFilter: Int? = null
    private var previousPolicy: NotificationManager.Policy? = null
    private var appliedFilter: Int? = null

    @JavascriptInterface
    fun isNotificationPolicyAccessGranted(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false
        return nm.isNotificationPolicyAccessGranted
    }

    @JavascriptInterface
    fun openNotificationPolicySettings() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    @JavascriptInterface
    fun activateFocusDnd(callRule: String, allowRepeatCallers: Boolean): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false
        if (!nm.isNotificationPolicyAccessGranted) return false

        return try {
            // Save user's prior state once per session
            if (previousFilter == null) {
                previousFilter = nm.currentInterruptionFilter
                previousPolicy = nm.notificationPolicy
            }

            var priorityCategories = NotificationManager.Policy.PRIORITY_CATEGORY_ALARMS
            var callSenders = NotificationManager.Policy.PRIORITY_SENDERS_STARRED

            when (callRule) {
                "everyone" -> {
                    priorityCategories = priorityCategories or NotificationManager.Policy.PRIORITY_CATEGORY_CALLS
                    callSenders = NotificationManager.Policy.PRIORITY_SENDERS_ANY
                }
                "contacts" -> {
                    priorityCategories = priorityCategories or NotificationManager.Policy.PRIORITY_CATEGORY_CALLS
                    callSenders = NotificationManager.Policy.PRIORITY_SENDERS_CONTACTS
                }
                "starred" -> {
                    priorityCategories = priorityCategories or NotificationManager.Policy.PRIORITY_CATEGORY_CALLS
                    callSenders = NotificationManager.Policy.PRIORITY_SENDERS_STARRED
                }
                "none" -> {
                    // Calls silenced; alarms remain enabled
                }
            }

            if (allowRepeatCallers) {
                priorityCategories =
                    priorityCategories or NotificationManager.Policy.PRIORITY_CATEGORY_REPEAT_CALLERS
            }

            val newPolicy = NotificationManager.Policy(
                priorityCategories,
                callSenders,
                NotificationManager.Policy.PRIORITY_SENDERS_STARRED
            )

            nm.notificationPolicy = newPolicy
            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
            appliedFilter = NotificationManager.INTERRUPTION_FILTER_PRIORITY
            nm.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_PRIORITY
        } catch (_: SecurityException) {
            false
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun isSystemDndActive(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false
        return nm.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL
    }

    @JavascriptInterface
    fun restorePreviousDnd(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false
        if (!nm.isNotificationPolicyAccessGranted) {
            previousFilter = null
            previousPolicy = null
            appliedFilter = null
            return false
        }

        return try {
            // Only restore if the user did not manually change DND away from our applied filter
            val current = nm.currentInterruptionFilter
            if (appliedFilter != null && current == appliedFilter) {
                previousPolicy?.let { nm.notificationPolicy = it }
                previousFilter?.let { nm.setInterruptionFilter(it) }
            }
            previousFilter = null
            previousPolicy = null
            appliedFilter = null
            true
        } catch (_: Exception) {
            false
        }
    }
}
