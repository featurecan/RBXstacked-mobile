package com.rbxstacked.mobile

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.webkit.WebView
import android.widget.ImageView
import kotlin.math.abs

// Roblox'un (ve diger uygulamalarin) ustunde: yuruyen pet, yuzen RBX butonu ve panel
class OverlayService : Service(), Host {
    companion object {
        @Volatile
        var running = false
        private const val CHANNEL = "overlay"
        private const val STOP = "stop"

        fun start(ctx: Context) {
            if (!Settings.canDrawOverlays(ctx)) return
            val i = Intent(ctx, OverlayService::class.java)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
        }

        fun stop(ctx: Context) {
            ctx.stopService(Intent(ctx, OverlayService::class.java))
        }
    }

    private lateinit var wm: WindowManager
    private var pet: WebView? = null
    private var panel: WebView? = null
    private var panelShown = false
    private var bubble: ImageView? = null
    private val hits = mutableListOf<View>()
    private var touching = false
    private val density get() = resources.displayMetrics.density

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        running = true
        wm = getSystemService(WINDOW_SERVICE) as WindowManager
        foreground()
        addPet()
        addBubble()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        for (v in hits) remove(v)
        hits.clear()
        bubble?.let { remove(it) }
        panel?.let { if (panelShown) remove(it); Web.destroy(it) }
        pet?.let { remove(it); Web.destroy(it) }
        Web.broadcast(null)
        super.onDestroy()
    }

    private fun remove(v: View) = try {
        wm.removeView(v)
    } catch (_: Exception) {
    }

    private fun foreground() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Overlay", NotificationManager.IMPORTANCE_MIN))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 1, Intent(this, OverlayService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle("RBXstacked")
            .setContentText(if (tr()) "Roblox'un üstünde çalışıyor" else "Running over Roblox")
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(null, if (tr()) "Kapat" else "Stop", stop).build())
            .setOngoing(true)
            .build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(1, n)
    }

    private fun tr() = resources.configuration.locales[0].language == "tr"

    private fun params(w: Int, h: Int, flags: Int) = WindowManager.LayoutParams(
        w, h, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, flags, PixelFormat.TRANSLUCENT
    ).apply { gravity = Gravity.TOP or Gravity.START }

    // Tam ekran, dokunulmaz pet katmani. Android 12+ altindaki uygulamaya dokunma gecsin diye opaklik en fazla 0.8.
    private fun addPet() {
        val w = Web.create(this, this)
        val p = params(
            WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
        )
        p.alpha = 0.8f
        wm.addView(w, p)
        w.loadUrl(PAGE + "pet.html")
        pet = w
    }

    // Pet'in kapladigi yerlerde kucuk dokunma pencereleri: dokunuslari pet sayfasina iletir, gerisi Roblox'a gider
    override fun hitRects(rects: List<IntArray>) {
        if (touching || pet == null) return
        val loc = IntArray(2)
        pet!!.getLocationOnScreen(loc)
        while (hits.size > rects.size) remove(hits.removeAt(hits.size - 1))
        while (hits.size < rects.size) {
            val v = View(this)
            v.setOnTouchListener { _, e -> forward(e) }
            wm.addView(v, params(1, 1, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN))
            hits.add(v)
        }
        rects.forEachIndexed { i, r ->
            val lp = hits[i].layoutParams as WindowManager.LayoutParams
            lp.x = loc[0] + (r[0] * density).toInt()
            lp.y = loc[1] + (r[1] * density).toInt()
            lp.width = maxOf(1, (r[2] * density).toInt())
            lp.height = maxOf(1, (r[3] * density).toInt())
            wm.updateViewLayout(hits[i], lp)
        }
    }

    private fun forward(e: MotionEvent): Boolean {
        val w = pet ?: return false
        val loc = IntArray(2)
        w.getLocationOnScreen(loc)
        val ev = MotionEvent.obtain(e)
        ev.setLocation(e.rawX - loc[0], e.rawY - loc[1])
        w.dispatchTouchEvent(ev)
        ev.recycle()
        touching = e.actionMasked != MotionEvent.ACTION_UP && e.actionMasked != MotionEvent.ACTION_CANCEL
        return true
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun addBubble() {
        val size = (52 * density).toInt()
        val prefs = getSharedPreferences("overlay", MODE_PRIVATE)
        val v = ImageView(this)
        v.setImageResource(R.mipmap.ic_launcher)
        v.scaleType = ImageView.ScaleType.CENTER_INSIDE
        val pad = (8 * density).toInt()
        v.setPadding(pad, pad, pad, pad)
        v.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(0xEE232527.toInt())
            setStroke((2 * density).toInt(), 0xFF335FFF.toInt())
        }
        v.elevation = 6 * density
        val p = params(size, size, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN)
        p.x = prefs.getInt("x", 0)
        p.y = prefs.getInt("y", (resources.displayMetrics.heightPixels * 0.3).toInt())
        var sx = 0f
        var sy = 0f
        var px = 0
        var py = 0
        var moved = false
        v.setOnTouchListener { _, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    sx = e.rawX; sy = e.rawY; px = p.x; py = p.y; moved = false
                }
                MotionEvent.ACTION_MOVE -> {
                    if (abs(e.rawX - sx) > 10 * density || abs(e.rawY - sy) > 10 * density) moved = true
                    if (moved) {
                        p.x = px + (e.rawX - sx).toInt()
                        p.y = py + (e.rawY - sy).toInt()
                        wm.updateViewLayout(v, p)
                    }
                }
                MotionEvent.ACTION_UP -> {
                    if (moved) prefs.edit().putInt("x", p.x).putInt("y", p.y).apply()
                    else togglePanel()
                }
            }
            true
        }
        wm.addView(v, p)
        bubble = v
    }

    private fun togglePanel() = if (panelShown) closePanel() else openPanel()

    private fun openPanel() {
        val w = panel ?: Web.create(this, this).also {
            it.loadUrl(PAGE + "panel.html?overlay=1")
            it.setOnKeyListener { _, code, e ->
                if (code == KeyEvent.KEYCODE_BACK && e.action == KeyEvent.ACTION_UP) {
                    it.evaluateJavascript("rbxBack()", null)
                    true
                } else code == KeyEvent.KEYCODE_BACK
            }
            panel = it
        }
        val p = params(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, 0)
        p.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        wm.addView(w, p)
        w.requestFocus()
        panelShown = true
        // buton panelin ustunde kalsin
        bubble?.let {
            val lp = it.layoutParams
            remove(it)
            wm.addView(it, lp)
        }
    }

    override fun closePanel() {
        val w = panel ?: return
        if (!panelShown) return
        remove(w)
        panelShown = false
    }
}
