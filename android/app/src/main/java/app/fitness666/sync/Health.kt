package app.fitness666.sync

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.aggregate.AggregateMetric
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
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
    var hrAvg: Long? = null,
    var hrMin: Long? = null,
    var hrMax: Long? = null,
    var restingHr: Long? = null,
    var hrvMs: Double? = null,
    var totalKcal: Double? = null,
    var activeKcal: Double? = null,
)

/** What the app can read: the permission for it, its name on the screen, and whether a day has it. */
enum class Kind(record: KClass<out Record>, val label: Int, val on: (Day) -> Boolean) {
    SLEEP(SleepSessionRecord::class, R.string.sleep, { it.sleepHours != null }),
    STEPS(StepsRecord::class, R.string.steps, { it.steps != null }),
    HEART(HeartRateRecord::class, R.string.heart, { it.hrAvg != null }),
    RESTING(RestingHeartRateRecord::class, R.string.resting, { it.restingHr != null }),
    HRV(HeartRateVariabilityRmssdRecord::class, R.string.hrv, { it.hrvMs != null }),
    TOTAL(TotalCaloriesBurnedRecord::class, R.string.total_kcal, { it.totalKcal != null }),
    ACTIVE(ActiveCaloriesBurnedRecord::class, R.string.active_kcal, { it.activeKcal != null });

    val permission = HealthPermission.getReadPermission(record)
}

val DATA = Kind.entries.map { it.permission }.toSet()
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
        if (Kind.HRV.permission in granted) hrv(from, to, days)
        if (Kind.SLEEP.permission in granted) sleep(from, to, days)
        if (Kind.TOTAL.permission in granted) totalCalories(from, to, days)
        return days.values.filter { day -> Kind.entries.any { it.on(day) } }
    }

    /** Health Connect adds these up itself, so steps counted by both a watch and a phone are not counted twice. */
    private suspend fun dailyTotals(from: LocalDate, to: LocalDate, granted: Set<String>, days: Map<LocalDate, Day>) {
        val metrics = buildSet<AggregateMetric<*>> {
            if (Kind.STEPS.permission in granted) add(StepsRecord.COUNT_TOTAL)
            if (Kind.HEART.permission in granted) addAll(listOf(HeartRateRecord.BPM_AVG, HeartRateRecord.BPM_MIN, HeartRateRecord.BPM_MAX))
            if (Kind.RESTING.permission in granted) add(RestingHeartRateRecord.BPM_AVG)
            if (Kind.ACTIVE.permission in granted) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
        }
        if (metrics.isEmpty()) return
        val range = TimeRangeFilter.between(from.atStartOfDay(), to.plusDays(1).atStartOfDay())
        for (row in client.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(metrics, range, Period.ofDays(1)))) {
            val day = days[row.startTime.toLocalDate()] ?: continue
            day.steps = row.result[StepsRecord.COUNT_TOTAL]
            day.hrAvg = row.result[HeartRateRecord.BPM_AVG]
            day.hrMin = row.result[HeartRateRecord.BPM_MIN]
            day.hrMax = row.result[HeartRateRecord.BPM_MAX]
            day.restingHr = row.result[RestingHeartRateRecord.BPM_AVG]
            day.activeKcal = row.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories
        }
    }

    /**
     * Added up here, because Health Connect fills the gaps in its own total with an estimate for an average
     * person, even on days without a single record. When several apps recorded a day, the fullest one counts.
     */
    private suspend fun totalCalories(from: LocalDate, to: LocalDate, days: Map<LocalDate, Day>) {
        val zone = ZoneId.systemDefault()
        read(TotalCaloriesBurnedRecord::class, from.atStartOfDay(zone).toInstant(), to.plusDays(1).atStartOfDay(zone).toInstant())
            .groupBy { it.startTime.atZone(it.startZoneOffset ?: zone).toLocalDate() }
            .forEach { (date, all) -> days[date]?.totalKcal = all.groupBy { it.metadata.dataOrigin.packageName }.values.maxOf { burned(it) } }
    }

    /** One app's calories: where two records overlap, only the part not yet counted is added. */
    private fun burned(records: List<TotalCaloriesBurnedRecord>): Double {
        var total = 0.0
        var end = Instant.MIN
        for (r in records.sortedBy { it.startTime }) {
            val start = maxOf(r.startTime, end)
            if (r.endTime <= start) continue
            total += r.energy.inKilocalories * Duration.between(start, r.endTime).toMillis() / Duration.between(r.startTime, r.endTime).toMillis()
            end = r.endTime
        }
        return total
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
