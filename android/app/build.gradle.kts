import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The build folder can live outside a synced folder: -PsyncBuildDir=C:/somewhere
providers.gradleProperty("syncBuildDir").orNull?.let { layout.buildDirectory.set(file(it)) }

// The site the app talks to. Tests point it at a local copy with -PsyncUrl=http://10.0.2.2:3055
val site = providers.gradleProperty("syncUrl").getOrElse("https://666-fitness.vercel.app")

// The signing key is private and never committed. Updates only install over a copy signed with the same key.
val signing = Properties().apply {
    val f = rootProject.file("signing/signing.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "app.fitness666.sync"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.fitness666.sync"
        minSdk = 28
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "SITE", "\"$site\"")
        manifestPlaceholders["cleartext"] = site.startsWith("http://").toString()
    }
    signingConfigs {
        if (signing.containsKey("password")) {
            create("release") {
                storeFile = rootProject.file("signing/666-sync.p12")
                storePassword = signing.getProperty("password")
                keyAlias = "666-sync"
                keyPassword = signing.getProperty("password")
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false // shrinking saves about 9 MB, but needs its own full test on a phone first
            signingConfig = signingConfigs.findByName("release")
        }
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.work:work-runtime-ktx:2.9.0")
}
