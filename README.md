# WebQA Android

Local-first Android WebView QA starter based on the attached rebuild plan. This is a new project, not recovered original source. It currently loads a user-supplied URL, inspects a visible button/link by exact label, blocks common sensitive-form targets, and requires explicit confirmation before one interaction attempt.

## Build

Open this directory in Android Studio (AGP 8.7.3, JDK 17, Android SDK 35), let Gradle sync, then run the `app` configuration on an emulator or device. No proxy provider or backend is included.

## Scope and safety

Use only on websites you are authorized to test. The starter does not submit forms intentionally, automate purchases, bypass access controls, or include quotas, activation, or payment gates. Proxy support, richer QA checks, pause/stop orchestration, and regional profiles remain future work.

## License

Apache-2.0. See [LICENSE](LICENSE).
