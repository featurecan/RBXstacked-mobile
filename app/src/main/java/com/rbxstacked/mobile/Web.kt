package com.rbxstacked.mobile

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

const val ORIGIN = "https://appassets.androidplatform.net"
const val PAGE = "$ORIGIN/assets/web/"

// Sayfanin bulundugu yer: overlay servisi pet dokunma alanlarini ve paneli yonetir
interface Host {
    fun hitRects(rects: List<IntArray>) {}
    fun closePanel() {}
}

object Web {
    private val views = mutableListOf<WebView>()
    private val main = Handler(Looper.getMainLooper())
    private val pool = Executors.newFixedThreadPool(4)

    // Bridge sadece bu sitelere istek atar; cerez gonderilmez
    private val allowed = listOf("roblox.com", "rbxcdn.com", "rolimons.com", "github.com", "er-api.com")

    @SuppressLint("SetJavaScriptEnabled")
    fun create(ctx: Context, host: Host): WebView {
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(ctx))
            .build()
        val w = WebView(ctx)
        w.setBackgroundColor(Color.TRANSPARENT)
        w.settings.javaScriptEnabled = true
        w.settings.domStorageEnabled = true
        w.settings.mediaPlaybackRequiresUserGesture = false
        w.settings.allowFileAccess = false
        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == Uri.parse(ORIGIN).host) return false
                open(ctx, request.url.toString())
                host.closePanel()
                return true
            }
        }
        w.addJavascriptInterface(Bridge(ctx, w, host), "Native")
        views.add(w)
        return w
    }

    fun destroy(w: WebView) {
        views.remove(w)
        w.destroy()
    }

    // Ayar degisince diger sayfalara haber ver (localStorage ortak)
    fun broadcast(from: WebView?) = main.post {
        for (v in views) if (v !== from) v.evaluateJavascript("dispatchEvent(new Event('rbxs-settings'))", null)
    }

    fun open(ctx: Context, url: String) {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            ctx.startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            // Roblox kurulu degilse ayni yeri web linkiyle ac
            val web = robloxToWeb(url)
            if (web != null) ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(web)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            else Toast.makeText(ctx, "Roblox not installed", Toast.LENGTH_SHORT).show()
        }
    }

    private fun robloxToWeb(url: String): String? {
        val u = Uri.parse(url)
        if (u.scheme != "roblox") return null
        val place = u.getQueryParameter("placeId") ?: return "https://www.roblox.com/"
        val job = u.getQueryParameter("gameInstanceId")
        return "https://www.roblox.com/games/start?placeId=$place" + (job?.let { "&gameInstanceId=$it" } ?: "")
    }

    private class Bridge(val ctx: Context, val web: WebView, val host: Host) {
        @JavascriptInterface
        fun http(id: String, method: String, url: String, headers: String, body: String?) {
            pool.execute {
                var status = 0
                var text: String
                val hdr = JSONObject()
                try {
                    val u = URL(url)
                    require(u.protocol == "https" && allowed.any { u.host == it || u.host.endsWith(".$it") }) { "blocked host" }
                    val c = u.openConnection() as HttpURLConnection
                    c.requestMethod = method
                    c.connectTimeout = 15000
                    c.readTimeout = 30000
                    c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) RBXstacked-mobile")
                    c.setRequestProperty("Accept", "application/json, text/plain, */*")
                    val h = JSONObject(headers)
                    for (k in h.keys()) c.setRequestProperty(k, h.getString(k))
                    if (body != null && method != "GET") {
                        c.doOutput = true
                        c.outputStream.use { it.write(body.toByteArray()) }
                    }
                    status = c.responseCode
                    for ((k, v) in c.headerFields) if (k != null && v.isNotEmpty()) hdr.put(k.lowercase(), v.joinToString(", "))
                    val stream = if (status >= 400) c.errorStream else c.inputStream
                    text = stream?.bufferedReader()?.use { it.readText() } ?: ""
                    c.disconnect()
                } catch (e: Exception) {
                    status = 0
                    text = e.message ?: "error"
                }
                val js = "__rbxHttpDone(${JSONObject.quote(id)},$status,$hdr,${JSONObject.quote(text)})"
                main.post { web.evaluateJavascript(js, null) }
            }
        }

        @JavascriptInterface
        fun openUrl(url: String) = main.post {
            open(ctx, url)
            host.closePanel()
        }

        @JavascriptInterface
        fun copy(text: String) = main.post {
            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("RBXstacked", text))
        }

        @JavascriptInterface
        fun toast(text: String) = main.post { Toast.makeText(ctx, text, Toast.LENGTH_SHORT).show() }

        @JavascriptInterface
        fun appVersion(): String = ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: ""

        @JavascriptInterface
        fun changed() = broadcast(web)

        @JavascriptInterface
        fun petRects(json: String) {
            val a = JSONArray(json)
            val list = (0 until a.length()).map { i ->
                val r = a.getJSONArray(i)
                IntArray(4) { r.getInt(it) }
            }
            main.post { host.hitRects(list) }
        }

        @JavascriptInterface
        fun closePanel() = main.post { host.closePanel() }

        @JavascriptInterface
        fun overlayAllowed(): Boolean = Settings.canDrawOverlays(ctx)

        @JavascriptInterface
        fun overlayRunning(): Boolean = OverlayService.running

        @JavascriptInterface
        fun requestOverlay() = main.post {
            val i = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${ctx.packageName}"))
            ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }

        @JavascriptInterface
        fun setOverlay(on: Boolean) = main.post {
            if (on) OverlayService.start(ctx) else OverlayService.stop(ctx)
        }

        @JavascriptInterface
        fun inOverlay(): Boolean = host is OverlayService
    }
}
