package app.fitness666.sync

import android.os.Bundle
import android.view.View
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

/** Draws behind the status and navigation bars, and keeps the content clear of them and of the keyboard. */
fun ComponentActivity.showFullScreen(layout: Int) {
    enableEdgeToEdge(SystemBarStyle.dark(0), SystemBarStyle.dark(0))
    setContentView(layout)
    ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root)) { v, insets ->
        val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
        v.setPadding(i.left, i.top, i.right, i.bottom)
        insets
    }
}

/** What the data is used for. Health Connect links to this screen too. */
class PrivacyActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        showFullScreen(R.layout.privacy)
        findViewById<View>(R.id.close).setOnClickListener { finish() }
    }
}
