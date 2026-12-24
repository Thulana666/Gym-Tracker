package app.fitness666.sync

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import kotlin.reflect.KClass

/** One calendar day. Anything Health Connect has no record of stays null: nothing is guessed. */
data class Day(
    val date: LocalDate,
    var sleepHours: Double? = null,
    var steps: Long? = null,
    var restingHr: Long? = null,
    var hrvMs: Double? = null,
)

val READ_SLEEP = HealthPermission.getReadPermission(SleepSessionRecord::class)
val READ_STEPS = HealthPermission.getReadPermission(StepsRecord::class)
val READ_RESTING = HealthPermission.getReadPermission(RestingHeartRateRecord::class)
val READ_HRV = HealthPermission.getReadPermission(HeartRateVariabilityRmssdRecord::class)
val DATA = setOf(READ_SLEEP, READ_STEPS, READ_RESTING, READ_HRV)
const val BACKGROUND = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND

class Health(context: Context) {
    private val client = HealthConnectClient.getOrCreate(context)

    suspend fun granted(): Set<String> = client.permissionController.getGrantedPermissions()

    /** What to ask for: reading in the background only exists on newer versions of Health Connect. */
    fun wanted(): Set<String> = if (canUseBackground()) DATA + BACKGROUND else DATA

    fun canUseBackground() =
        client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE

    suspend fun days(from: LocalDate, to: LocalDate, granted: Set<String>): List<Day> {
        val days = generateSequence(from) { it.plusDays(1) }.takeWhile { it <= to }.associateWith { Day(it) }
        dailyTotals(from, to, granted, days)
        if (READ_HRV in granted) hrv(from, to, days)
        if (READ_SLEEP in granted) sleep(from, to, days)
        return days.values.filter { it.sleepHours != null || it.steps != null || it.restingHr != null || it.hrvMs != null }
    }

    /** Health Connect adds these up itself, so steps counted by both a watch and a phone are not counted twice. */
    private suspend fun dailyTotals(from: LocalDate, to: LocalDate, granted: Set<String>, days: Map<LocalDate, Day>) {
        val metrics = buildSet {
            if (READ_STEPS in granted) add(StepsRecord.COUNT_TOTAL)
            if (READ_RESTING in granted) add(RestingHeartRateRecord.BPM_AVG)
        }
        if (metrics.isEmpty()) return
        val range = TimeRangeFilter.between(from.atStartOfDay(), to.plusDays(1).atStartOfDay())
        for (row in client.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(metrics, range, Period.ofDays(1)))) {
            val day = days[row.startTime.toLocalDate()] ?: continue
            day.steps = row.result[StepsRecord.COUNT_TOTAL]
            day.restingHr = row.result[RestingHeartRateRecord.BPM_AVG]
        }
    }

    private suspend fun hrv(from: LocalDate, to: LocalDate, days: Map<LocalDate, Day>) {
        val zone = ZoneId.systemDefault()
        read(HeartRateVariabilityRmssdRecord::class, from.atStartOfDay(zone).toInstant(), to.plusDays(1).atStartOfDay(zone).toInstant())
            .groupBy { it.time.atZone(it.zoneOffset ?: zone).toLocalDate() }
            .forEach { (date, list) -> days[date]?.hrvMs = list.map { it.heartRateVariabilityMillis }.average() }
    }

    /** Sleep belongs to the day it ended on, which is how a night is written down in a check-in. */
    private suspend fun sleep(from: LocalDate, to: LocalDate, days: Map<LocalDate, Day>) {
        val zone = ZoneId.systemDefault()
        read(SleepSessionRecord::class, from.minusDays(1).atStartOfDay(zone).toInstant(), to.plusDays(1).atStartOfDay(zone).toInstant())
            .groupBy { it.endTime.atZone(it.endZoneOffset ?: zone).toLocalDate() }
            .forEach { (date, sessions) ->
                // Two apps may have recorded the same night. Use one of them: the one that knows when you were awake, then the longest.
                val best = sessions.groupBy { it.metadata.dataOrigin.packageName }.values
                    .maxWithOrNull(compareBy({ s -> s.any { it.stages.isNotEmpty() } }, { s -> asleep(s) }))
                val time = best?.let { asleep(it) } ?: Duration.ZERO
                if (time > Duration.ZERO) days[date]?.sleepHours = time.toMinutes() / 60.0
            }
    }

    /** Time asleep in one app's sessions: overlaps counted once, time awake left out. */
    private fun asleep(sessions: List<SleepSessionRecord>): Duration {
        var total = Duration.ZERO
        var end = Instant.MIN
        for (s in sessions.sortedBy { it.startTime }) {
            val start = maxOf(s.startTime, end)
            if (s.endTime <= start) continue
            total += Duration.between(start, s.endTime)
            for (stage in s.stages) if (stage.stage in AWAKE) {
                val a = maxOf(stage.startTime, start)
                val b = minOf(stage.endTime, s.endTime)
                if (b > a) total -= Duration.between(a, b)
            }
            end = s.endTime
        }
        return total
    }

    private suspend fun <T : Record> read(type: KClass<T>, from: Instant, to: Instant): List<T> {
        val out = mutableListOf<T>()
        var page: String? = null
        do {
            val res = client.readRecords(ReadRecordsRequest(type, TimeRangeFilter.between(from, to), pageToken = page))
            out += res.records
            page = res.pageToken
        } while (page != null)
        return out
    }

    private companion object {
        val AWAKE = setOf(SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED)
    }
}
