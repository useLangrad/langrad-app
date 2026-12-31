// Starts the program of the page /teach/ from here, so that the app can also
// hand it its files without internet. Everything else is the same.
self.TEACH = new URL("../teach/", self.location.href).href;
importScripts("../teach/worker.js");
