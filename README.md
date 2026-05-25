# DocScannerApp

DocScannerApp is a React Native CLI document scanner for Android with camera capture, OCR, PDF generation, history, sharing, and dark mode support.

## Tech Stack

- React Native CLI
- React Navigation
- react-native-vision-camera
- react-native-fs
- react-native-file-viewer
- react-native-share
- react-native-image-crop-picker
- tesseract.js
- @react-native-ml-kit/text-recognition
- AsyncStorage

## Folder Structure

```text
src/
 ├── screens/
 ├── components/
 ├── navigation/
 ├── services/
 ├── utils/
 ├── hooks/
 ├── assets/
 └── constants/
```

## Install Packages

```bash
npm install
npm install @react-navigation/native @react-navigation/native-stack react-native-screens react-native-gesture-handler react-native-safe-area-context @react-native-async-storage/async-storage @react-native-clipboard/clipboard react-native-vision-camera react-native-fs react-native-file-viewer react-native-share react-native-image-crop-picker @react-native-ml-kit/text-recognition tesseract.js
```

If you are setting up a fresh Android build, also run the native install steps from the package docs for Vision Camera, image crop picker, share, and PDF generation.

## Android Setup

The project already includes the main Android permission entries for:

- Camera
- Media access
- Legacy storage compatibility

If you rename native resources later, keep these files in sync:

- `app.json`
- `android/app/src/main/res/values/strings.xml`

## Run the App

```bash
npm start
npm run android
```

## Feature Flow

- Splash screen with animated brand intro.
- Home screen with card-based entry points for scanning, importing, history, and settings.
- Scanner screen with capture, gallery import, crop simulation, and OCR extraction.
- OCR result screen with copy, PDF generation, and sharing actions.
- PDF preview screen with saved file info and open/share actions.
- History screen backed by AsyncStorage.
- Settings screen for local scan management and behavior toggles.

## Notes

- OCR is wrapped in `src/services/ocrService.ts`.
- PDFs are generated in `src/services/pdfService.ts` and stored locally with `react-native-fs`.
- Scan history is persisted through `AsyncStorage`.
- The app follows the system color scheme for dark mode support.

## Suggested Validation

After installing dependencies, run:

```bash
npm test
npm run android
```