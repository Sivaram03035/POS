# POS Add Product (Flutter)

Companion mobile app for adding/editing products in the POS catalog from a phone. It pairs with the POS admin by scanning the QR code shown in **Admin -> Items -> Add product via Mobile**.

## How it connects

- The admin UI generates a QR whose origin is the backend API URL (`http://<LAN-IP>:8000` by default) with a mobile session key in the fragment.
- The app scans the QR and uses the QR's scheme/host/port for the backend mobile-product endpoints.
- Phone and POS server must be on the same WiFi/LAN.

## UI

The visual language mirrors the POS web app (ocean blue primary, emerald success, card-based forms).

Screens:
1. **Connect** - scan pairing QR (camera + torch/camera switch).
2. **Add product** - grouped form (details/organization/pricing/stock), category/unit dropdowns with inline add, barcode scan, live margin feedback.
3. **Products** - searchable catalog with refresh, stock/price display, tap to edit.
4. **Edit product** - same form/validation as add.

## Development

```bash
flutter pub get
flutter analyze
flutter test
flutter run
```

Build APK:
```bash
flutter build apk --release
```

Publish it for the admin QR download:
```bash
cp build/app/outputs/flutter-apk/app-release.apk ../frontend/public/downloads/pos-add-product.apk
```
The admin modal at **Items → Add product via Mobile** shows a QR for that APK URL alongside the session-pairing QR.

If the scanner shows **Camera unavailable**, check the reason shown:

- If Camera permission was denied, use **Open settings**, allow Camera under Android **Settings → Apps → POS Add Product → Permissions**, then tap **Retry**.
- If the camera is held by another app (for example a `flutter run` debug session still in the foreground), close or force-stop that app, then tap **Retry**.
- The app uses `mobile_scanner` 7.5.1, which reports CameraX initialization failures through this screen instead of crashing with a native null-pointer error.

## Backend dependency

Requires the POS API running (`services/api`, DB-backed `app.main:app`) and an active mobile-add session started from the admin web app.
