package app.fitness666.sync

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.IOException
import java.time.LocalDate
import java.util.concurrent.TimeUnit

object Sync {
    private const val WORK = "sync"
    private const val ALL_DAYS = 29L // Health Connect shares up to 30 days from before it was allowed
    private const val LATER_DAYS = 6L // watches can hand over a few days late
    private val one = Mutex()

    /**
     * Reads Health Connect and sends the last week, or everything it shares with [all]: more may have
     * been allowed, or another app connected, since the last time. Throws IOException when the site
     * cannot be reached, so it can be tried again.
     */
    suspend fun run(context: Context, all: Boolean = false): Unit = one.withLock {
        withContext(Dispatchers.IO) {
            val store = Store(context)
            val token = store.token ?: return@withContext
            val health = Health(context)
            val granted = health.granted()
            if (granted.none { it in DATA }) return@withContext
            val today = LocalDate.now()
            val full = all || store.daysSent == 0 || store.lookedWith != granted
            val from = today.minusDays(if (full) ALL_DAYS else LATER_DAYS)
            val days = try {
                health.days(from, today, granted)
            } catch (e: IOException) {
                throw IllegalStateException(e) // Health Connect's own trouble, not the connection to the site
            }
            try {
                store.synced(if (days.isEmpty()) 0 else Site.send(token, days))
                if (full) store.looked(days, granted)
            } catch (e: Refused) {
                if (e.status == 401) {
                    store.unlink(context.getString(R.string.link_ended))
                    stop(context)
                } else store.failed(e.message.orEmpty())
            } catch (e: IOException) {
                store.failed(context.getString(R.string.no_connection))
                throw e
            }
        }
    }

    fun schedule(context: Context) {
        val work = PeriodicWorkRequestBuilder<SyncWorker>(4, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, work)
    }

    fun stop(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(WORK)
    }
}

class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        if (HealthConnectClient.getSdkStatus(applicationContext) != HealthConnectClient.SDK_AVAILABLE) return Result.success()
        return try {
            if (BACKGROUND in Health(applicationContext).granted()) Sync.run(applicationContext)
            Result.success()
        } catch (e: IOException) {
            Result.retry()
        }
    }
}
