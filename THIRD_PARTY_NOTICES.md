# Third-party notices

Hey contains and depends on third-party software. This notice covers the files committed to this repository; installed JavaScript dependencies may carry additional notices in their own packages.

## MediaPipe Hands

The files under `HighFive_Web/public/mediapipe/hands/` are redistributed from Google MediaPipe so webcam gesture recognition can run locally without a model CDN.

- Project: [MediaPipe](https://github.com/google-ai-edge/mediapipe)
- Copyright: Google LLC
- License: [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)
- Local package source: `@mediapipe/hands` version recorded in `HighFive_Web/package-lock.json`

MediaPipe is provided on an “AS IS” basis under the Apache License 2.0, without warranties or conditions of any kind. No changes were made to the vendored runtime filenames.

## Runtime packages

The Lens uses these Asset Library packages at runtime:

- Spectacles Interaction Kit 2.0.0
- Spectacles UIKit 2.0.0

Their package files remain in `Packages/`; development-only AI Preview Agent, LEAF, and Bitmoji packages are not part of the public release.

## Authored project content

No repository-wide license is granted for Hey’s authored source code, media, or documentation. Third-party licenses apply only to their respective components.
