# Vortex Studio Mobile

Unofficial, fan-made Android viewer and part editor for `.vrtx` files.
The author does not work for Vortex and did not develop Vortex.

**Credits:** Vortex and Vortex Studio: https://playvortex.io

Libraries (MIT): [three.js](https://github.com/mrdoob/three.js), [fzstd](https://github.com/101arrowz/fzstd).

## Get the APK

GitHub → Actions → latest "Build APK" run → Artifacts.

## Limits

- Every part is drawn as a box (shape type is not decoded).
- Lights, scripts and the parent/child layout are kept in the file but not shown.
- Saved copies are stored uncompressed inside the zstd frame, so they are larger.
