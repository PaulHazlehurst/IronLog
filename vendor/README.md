# Barcode reader

`zxing-reader-3.1.9.js` and `.wasm` are the reader build of
[zxing-wasm 3.1.9](https://github.com/Sec-ant/zxing-wasm), unchanged apart
from the file names. Its own code is MIT (see `zxing-wasm-LICENSE.txt`). It
contains [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp), Apache 2.0
(see `zxing-cpp-LICENSE.txt`).

The version is in the file name because the service worker keeps these files
for good. Rename them when you update, and change `js/food.js` to match.
