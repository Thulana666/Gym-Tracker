package app.fitness666.sync

import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.format.DateUtils
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.core.view.isVisible
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.IOException

/** One screen that walks through: link the account, choose what to share, then show how the sync is going. */
class MainActivity : ComponentActivity() {
    private val store by lazy { Store(this) }
    private var busy = false
    private var granted = emptySet<String>()

    private val title by lazy { findViewById<TextView>(R.id.title) }
    private val text by lazy { findViewById<TextView>(R.id.text) }
    private val code by lazy { findViewById<EditText>(R.id.code) }
    private val problem by lazy { findViewById<TextView>(R.id.problem) }
    private val primary by lazy { findViewById<Button>(R.id.primary) }
    private val change by lazy { findViewById<Button>(R.id.change) }
    private val unlink by lazy { findViewById<Button>(R.id.unlink) }

    private val ask = registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { store.asked(Health(this).wanted()) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        showFullScreen(R.layout.main)
        findViewById<View>(R.id.privacy).setOnClickListener { startActivity(Intent(this, PrivacyActivity::class.java)) }
        unlink.setOnClickListener { confirmUnlink() }
        code.setOnEditorActionListener { _, action, _ -> (action == EditorInfo.IME_ACTION_DONE).also { if (it) link() } }
    }

    // Runs when the app opens and after every trip to a Health Connect screen, where the answer may have changed.
    override fun onResume() {
        super.onResume()
        lifecycleScope.launch { catchUp() }
    }

    /** Shows how things stand, and syncs when that is due: also right after linking, when access was allowed before. */
    private suspend fun catchUp() {
        refresh()
        val stale = System.currentTimeMillis() - store.syncedAt > 15 * DateUtils.MINUTE_IN_MILLIS
        if (store.token != null && granted.any { it in DATA } && (stale || store.daysSent == 0 || store.lookedWith != granted)) sync()
    }

    private suspend fun refresh() {
        val status = HealthConnectClient.getSdkStatus(this)
        if (status != HealthConnectClient.SDK_AVAILABLE) return showUnavailable(status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
        granted = runCatching { Health(this).granted() }.getOrDefault(emptySet())
        show()
    }

    private fun show() {
        val linked = store.token != null
        val allowed = granted.any { it in DATA }
        code.isVisible = !linked
        primary.isVisible = true
        change.isVisible = linked && allowed
        unlink.isVisible = linked
        primary.isEnabled = !busy
        change.isEnabled = !busy
        unlink.isEnabled = !busy
        warn(store.problem)
        when {
            !linked -> {
                title.setText(R.string.link_title)
                text.setText(R.string.link_steps)
                primary.setText(R.string.link_button)
                primary.setOnClickListener { link() }
            }
            !allowed -> {
                // Android stops showing its question after it was turned down, so then the way in is Health Connect itself.
                val again = store.askedBefore
                title.setText(R.string.allow_title)
                text.setText(if (again) R.string.allow_again else R.string.allow_text)
                primary.setText(if (again) R.string.open_settings else R.string.allow_button)
                primary.setOnClickListener { if (again) openHealthConnect() else ask.launch(Health(this).wanted()) }
            }
            else -> {
                title.text = if (store.athlete.isBlank()) getString(R.string.linked) else getString(R.string.linked_as, store.athlete)
                text.text = statusText()
                primary.setText(if (busy) R.string.syncing else R.string.sync_button)
                primary.setOnClickListener { lifecycleScope.launch { sync() } }
                // A new version may be able to read more. Android's question for that appears once, then Health Connect is the way in.
                val more = Health(this).wanted() - granted - store.askedFor
                change.setText(if (more.isEmpty()) R.string.change_button else R.string.more_button)
                change.setOnClickListener { if (more.isEmpty()) openHealthConnect() else ask.launch(Health(this).wanted()) }
                Sync.schedule(this)
            }
        }
    }

    private fun statusText() = buildList {
        val at = store.syncedAt
        if (at == 0L) add(getString(R.string.never_synced))
        else {
            val time = DateUtils.formatDateTime(this@MainActivity, at, DateUtils.FORMAT_SHOW_TIME or if (DateUtils.isToday(at)) 0 else DateUtils.FORMAT_SHOW_DATE)
            val sent = store.daysSent
            add(getString(R.string.last_sync, time) + ". " + if (sent > 0) resources.getQuantityString(R.plurals.days_sent, sent, sent) else getString(R.string.nothing_found))
        }
        if (at != 0L) {
            add(getString(R.string.found) + Kind.entries.joinToString("") { k ->
                val n = store.found(k)
                "\n" + getString(k.label) + ": " + when {
                    k.permission !in granted -> getString(R.string.not_allowed)
                    n == 0 -> getString(R.string.none)
                    else -> resources.getQuantityString(R.plurals.days, n, n)
                }
            })
            if (store.daysSent > 0 && Kind.entries.any { it.permission in granted && store.found(it) == 0 }) add(getString(R.string.none_help))
        }
        add(getString(if (BACKGROUND in granted) R.string.auto_on else R.string.auto_off))
    }.joinToString("\n\n")

    private fun showUnavailable(canUpdate: Boolean) {
        for (v in listOf(code, change, unlink)) v.isVisible = false
        warn(null)
        title.setText(R.string.unavailable_title)
        text.setText(if (canUpdate) R.string.update_text else R.string.unavailable_text)
        primary.isVisible = canUpdate
        primary.setText(R.string.update_button)
        primary.setOnClickListener { open(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata"))) }
    }

    private fun link() {
        val typed = code.text.toString().uppercase().filter { it.isLetterOrDigit() }
        if (typed.length != 8) return warn(getString(R.string.code_missing))
        if (busy) return
        working {
            val made = withContext(Dispatchers.IO) { Site.link(typed, "${Build.MANUFACTURER} ${Build.MODEL}".trim().replaceFirstChar { it.uppercase() }) }
            store.link(made.token, made.athlete)
            code.text.clear()
            getSystemService(android.view.inputmethod.InputMethodManager::class.java).hideSoftInputFromWindow(code.windowToken, 0)
        }
    }

    private suspend fun sync() {
        if (busy) return
        busy = true
        show()
        try {
            Sync.run(applicationContext, all = true)
        } catch (e: IOException) {
            // Sync has already noted what went wrong.
        } catch (e: Exception) {
            store.failed(getString(R.string.read_failed))
        }
        busy = false
        refresh()
    }

    private fun confirmUnlink() {
        AlertDialog.Builder(this)
            .setTitle(R.string.unlink_title)
            .setMessage(R.string.unlink_text)
            .setNegativeButton(R.string.cancel, null)
            .setPositiveButton(R.string.unlink_button) { _, _ ->
                working {
                    try {
                        store.token?.let { withContext(Dispatchers.IO) { Site.unlink(it) } }
                    } catch (e: Refused) {
                        if (e.status != 401) throw e // 401: the site had already forgotten this phone
                    }
                    Sync.stop(this@MainActivity)
                    store.unlink()
                }
            }
            .show()
    }

    /** Runs one request with the buttons off, and shows what went wrong if it fails. */
    private fun working(block: suspend () -> Unit) {
        busy = true
        show()
        lifecycleScope.launch {
            val error = try {
                block()
                null
            } catch (e: Refused) {
                e.message
            } catch (e: IOException) {
                getString(R.string.no_connection)
            }
            busy = false
            if (error == null) return@launch catchUp()
            refresh()
            warn(error)
        }
    }

    private fun warn(message: String?) {
        problem.isVisible = !message.isNullOrBlank()
        problem.text = message
    }

    /** Opens Health Connect's first page, with a hint for the rest: Android lets no app open its own switches there. */
    private fun openHealthConnect() {
        if (open(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))) Toast.makeText(this, R.string.way_in, Toast.LENGTH_LONG).show()
    }

    private fun open(intent: Intent): Boolean = try {
        startActivity(intent)
        true
    } catch (e: ActivityNotFoundException) {
        warn(getString(R.string.read_failed))
        false
    }
}
