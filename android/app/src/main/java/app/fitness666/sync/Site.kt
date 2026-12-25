package app.fitness666.sync

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.roundToInt

/** The site answered, but said no. */
class Refused(val status: Int, message: String) : Exception(message)

/** The three things the app ever says to 666 Fitness. */
object Site {
    data class Link(val token: String, val athlete: String)

    fun link(code: String, phone: String): Link {
        val res = call("POST", "/api/sync/link", null, JSONObject().put("code", code).put("name", phone))
        return Link(res.getString("token"), res.optString("athlete"))
    }

    /** Returns how many days the site saved. */
    fun send(token: String, days: List<Day>): Int {
        val list = JSONArray()
        for (d in days) {
            val o = JSONObject().put("dateKey", d.date.toString())
            d.sleepHours?.let { o.put("sleepHours", (it * 100).roundToInt() / 100.0) }
            d.steps?.let { o.put("steps", it) }
            d.hrAvg?.let { o.put("hrAvg", it) }
            d.hrMin?.let { o.put("hrMin", it) }
            d.hrMax?.let { o.put("hrMax", it) }
            d.restingHr?.let { o.put("restingHr", it) }
            d.totalKcal?.let { o.put("totalKcal", it.roundToInt()) }
            d.activeKcal?.let { o.put("activeKcal", it.roundToInt()) }
            d.hrvMs?.let { o.put("hrvMs", (it * 10).roundToInt() / 10.0) }
            list.put(o)
        }
        return call("POST", "/api/sync/days", token, JSONObject().put("days", list)).optInt("saved")
    }

    fun unlink(token: String) {
        call("DELETE", "/api/sync/link", token, null)
    }

    private fun call(method: String, path: String, token: String?, body: JSONObject?): JSONObject {
        val c = URL(BuildConfig.SITE + path).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method
            c.connectTimeout = 15_000
            c.readTimeout = 30_000
            c.setRequestProperty("Accept", "application/json")
            if (token != null) c.setRequestProperty("Authorization", "Bearer $token")
            if (body != null) {
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                c.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            val status = c.responseCode
            val text = (if (status < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = runCatching { JSONObject(text) }.getOrNull()
            if (status >= 500 || json == null) throw IOException("The site answered $status")
            if (status >= 400) throw Refused(status, json.optString("error", "666 Fitness refused this ($status)."))
            return json
        } finally {
            c.disconnect()
        }
    }
}
