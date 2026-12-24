package org.phireox.meteon

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import java.io.File
import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.view.View
import androidx.core.view.WindowCompat
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  companion object {
    // what another app shared with meteon, kept until the page asks for it
    var shared: String? = null
    // files shared with meteon, such as a pdf, copied into its cache until the page takes them
    val sharedFiles = mutableListOf<String>()
    private const val MAX_SHARED_BYTES = 100L * 1024 * 1024
    const val PREFS_NAME = "meteon_appearance"
    const val KEY_DARK = "dark"
    const val KEY_COLOR = "color"
    const val DEFAULT_DARK_HEX = "#16121F"
    const val DEFAULT_LIGHT_HEX = "#F6F2EA"

    fun isValidHex(value: String?): Boolean =
      value != null && Regex("^#[0-9a-fA-F]{6}$").matches(value)

    fun resolveStartupTheme(
      savedDark: Boolean?,
      savedColor: String?,
      systemNight: Boolean,
    ): Pair<Boolean, Int> {
      val dark = savedDark ?: systemNight
      val hex = if (isValidHex(savedColor)) savedColor!! else if (dark) DEFAULT_DARK_HEX else DEFAULT_LIGHT_HEX
      return dark to Color.parseColor(hex)
    }
  }

  // the name the sharing app gave the file, or the end of its address
  private fun nameOf(uri: Uri): String {
    try {
      contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
        if (cursor.moveToFirst()) {
          val name = cursor.getString(0)
          if (!name.isNullOrBlank()) return name
        }
      }
    } catch (ex: Exception) {
      // some apps share files without a name
    }
    return uri.lastPathSegment?.substringAfterLast('/')?.takeIf { it.isNotBlank() } ?: "file"
  }

  // each shared file is copied into meteon's cache, the sharing app's permission to read it ends soon after
  private fun keepFile(uri: Uri) {
    var target: File? = null
    try {
      val folder = File(cacheDir, "shared").apply { mkdirs() }
      val name = nameOf(uri).replace(Regex("[\\\\/:*?\"<>|]"), "_").take(120)
      var dest = File(folder, name)
      var n = 2
      while (dest.exists()) dest = File(folder, "${n++} $name")
      target = dest
      var copied = 0L
      contentResolver.openInputStream(uri)?.use { input ->
        dest.outputStream().use { output ->
          val buffer = ByteArray(64 * 1024)
          while (true) {
            val read = input.read(buffer)
            if (read < 0) break
            copied += read
            if (copied > MAX_SHARED_BYTES) throw IllegalStateException("too large")
            output.write(buffer, 0, read)
          }
        }
      } ?: run {
        dest.delete()
        return
      }
      sharedFiles.add(dest.absolutePath)
    } catch (ex: Exception) {
      target?.delete()
      // a file that can't be read is left out, the rest still arrive
    }
  }

  @Suppress("DEPRECATION")
  private fun streams(intent: Intent): List<Uri> =
    when (intent.action) {
      Intent.ACTION_SEND ->
        listOfNotNull(
          if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
          else intent.getParcelableExtra(Intent.EXTRA_STREAM)
        )
      Intent.ACTION_SEND_MULTIPLE ->
        (if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)).orEmpty()
      else -> emptyList()
    }

  // a link shared from the browser or another app, with the title it gave it on the line above
  private fun keepShared(intent: Intent?) {
    if (intent == null) return
    val files = streams(intent)
    if (files.isNotEmpty()) {
      files.take(20).forEach(::keepFile)
      return
    }
    if (intent.action != Intent.ACTION_SEND || intent.type?.startsWith("text/") != true) return
    val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
    val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim().orEmpty()
    if (text.isEmpty() && subject.isEmpty()) return
    shared = if (subject.isNotEmpty() && !text.contains(subject)) "$subject\n$text".trim() else text
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    keepShared(intent)
  }

  private fun startupTheme(): Pair<Boolean, Int> {
    val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val savedDark = if (prefs.contains(KEY_DARK)) prefs.getBoolean(KEY_DARK, false) else null
    val savedColor = prefs.getString(KEY_COLOR, null)
    val systemNight = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    return resolveStartupTheme(savedDark, savedColor, systemNight)
  }

  private fun applyBarsAndWindow(dark: Boolean, color: Int) {
    window.setBackgroundDrawable(ColorDrawable(color))
    window.decorView.setBackgroundColor(color)
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    controller.isAppearanceLightStatusBars = !dark
    controller.isAppearanceLightNavigationBars = !dark
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    val (_, color) = startupTheme()
    webView.setBackgroundColor(color)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    val (dark, color) = startupTheme()
    setTheme(if (dark) R.style.Theme_Meteon_Dark else R.style.Theme_Meteon_Light)
    keepShared(intent)
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    applyBarsAndWindow(dark, color)
    if (Build.VERSION.SDK_INT >= 31) {
      try {
        splashScreen.setOnExitAnimationListener { view ->
          view.remove()
        }
      } catch (_: Exception) {
        // some launchers skip the platform splash animation listener
      }
    }
    // android draws the app under the status bar, the navigation bar and the keyboard. the page is kept
    // out from under all three and clear of the notch, so the top bar can be tapped and the line being
    // typed stays in view. the strips left over take the page's colour, see DevicePlugin.setTheme
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }
}
