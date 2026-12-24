package app.fitness666.sync

import android.content.Context
import androidx.core.content.edit

/** What the app remembers: the link to the account and how the last sync went. No health data is kept. */
class Store(context: Context) {
    private val prefs = context.getSharedPreferences("sync", Context.MODE_PRIVATE)

    val token get() = prefs.getString("token", null)
    val athlete get() = prefs.getString("athlete", "").orEmpty()
    val syncedAt get() = prefs.getLong("syncedAt", 0)
    val daysSent get() = prefs.getInt("daysSent", 0)
    val problem get() = prefs.getString("problem", null)
    val askedBefore get() = prefs.getBoolean("asked", false)

    fun link(token: String, athlete: String) = prefs.edit { clear(); putString("token", token); putString("athlete", athlete) }
    fun unlink(why: String? = null) = prefs.edit { clear(); putString("problem", why) }
    fun synced(days: Int) = prefs.edit { putLong("syncedAt", System.currentTimeMillis()); putInt("daysSent", days); remove("problem") }
    fun failed(why: String) = prefs.edit { putString("problem", why) }
    fun asked() = prefs.edit { putBoolean("asked", true) }
}
