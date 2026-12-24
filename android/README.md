# 666 Sync

Reads sleep, steps, resting heart rate and heart rate variability from Health Connect and sends
them to 666 Fitness. How it fits together: `ARCHITECTURE.md` §9 in the folder above.

## Build

Open this folder in Android Studio, or run it from a terminal (needs Gradle 8.11, a JDK 17 or newer and the
Android SDK):

    gradle assembleRelease

The app lands in `app/build/outputs/apk/release/`. Options:

* `-PsyncUrl=http://10.0.2.2:3000` talks to a local copy of the site from the emulator.
* `-PsyncBuildDir=C:/somewhere` keeps the build output out of a synced folder such as OneDrive.

## Signing

`signing/666-sync.p12` and `signing/signing.properties` (`password=...`) are private and git-ignored.
Keep a copy: Android installs an update only over an app signed with the same key. Without them the
release build is unsigned and will not install.

For a new version, raise `versionCode` and `versionName` in `app/build.gradle.kts`.
