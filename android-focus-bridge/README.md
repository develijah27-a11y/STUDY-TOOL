# SomaUG Academic — Android Focus Mode Native Bridge

Educate (SomaUG Academic) is currently a Next.js web application + PWA. Browsers and PWAs cannot control Android's Do Not Disturb (`NotificationManager`) policy directly.

To enable real system-wide notification silencing on Android:

1. **AndroidManifest.xml**:
   ```xml
   <uses-permission android:name="android.permission.ACCESS_NOTIFICATION_POLICY" />
   ```
2. **Attach `FocusModeBridge.kt` to your Android WebView**:
   ```kotlin
   webView.settings.javaScriptEnabled = true
   webView.addJavascriptInterface(FocusModeBridge(this), "SomaUGAndroidFocus")
   ```
3. **Physical Device Verification Checklist**:
   - Permission denied / revoked flow (`isNotificationPolicyAccessGranted() == false`)
   - Permission granted via `Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS`
   - Calls allowed rule (`everyone` / `contacts` / `starred` / `none`) + repeat callers + alarms preserved
   - App minimized, closed, and reopened during an active session
   - Automatic DND restoration when timer expires without overriding manual user DND changes
