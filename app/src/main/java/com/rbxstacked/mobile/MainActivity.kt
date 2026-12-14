package com.rbxstacked.mobile

import android.Manifest
import android.app.Activity
import android.os.Build
import android.os.Bundle
import android.webkit.WebView

// Uygulama ekrani: ayni panel sayfasi, overlay'i buradan acip kapatirsin
class MainActivity : Activity(), Host {
    private lateinit var web: WebView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = 0xFF191B1D.toInt()
        window.navigationBarColor = 0xFF191B1D.toInt()
        web = Web.create(this, this)
        web.setBackgroundColor(0xFF191B1D.toInt())
        setContentView(web)
        web.loadUrl(PAGE + "panel.html")
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
    }

    // izin ekranindan donunce overlay durumunu tazele
    override fun onResume() {
        super.onResume()
        web.evaluateJavascript("window.rbxResume && rbxResume()", null)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("rbxBack()") { r -> if (r == "false") moveTaskToBack(true) }
    }

    override fun onDestroy() {
        Web.destroy(web)
        super.onDestroy()
    }
}
