// Small fill-ins for phones with an older WebView (iOS before 15.4, old Android System
// WebView). These ran the app into "Can't find variable: structuredClone" and similar.
// Imported first in main.jsx, so they're in place before any other code runs.

// Object.hasOwn: used by lottie-react when it compares animations
if (!Object.hasOwn) {
  Object.defineProperty(Object, 'hasOwn', {
    value: (obj, key) => Object.prototype.hasOwnProperty.call(Object(obj), key),
    configurable: true, writable: true,
  })
}

// Array/String .at(): handy and easy to reach for, missing before iOS 15.4
for (const P of [Array.prototype, String.prototype]) {
  if (!P.at) {
    Object.defineProperty(P, 'at', {
      value(i) {
        i = Math.trunc(i) || 0
        if (i < 0) i += this.length
        return i < 0 || i >= this.length ? undefined : this[i]
      },
      configurable: true, writable: true,
    })
  }
}

// structuredClone: a JSON copy is enough for what the app clones (plain JSON data)
if (typeof globalThis.structuredClone !== 'function') {
  globalThis.structuredClone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
}
