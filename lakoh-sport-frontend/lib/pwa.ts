// Skrip PWA: tangkap butang 'Install app' dan daftar service worker.
/**
 * Runs in <head>: keeps the browser's install offer ("beforeinstallprompt") if it
 * comes before React has loaded. components/pwa/pwa.tsx picks it up from there.
 */
export const INSTALL_SCRIPT =
  'window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__lakohInstall=e;});';

/**
 * Runs in <head> (production builds only): registers the service worker at once,
 * without waiting for React. On iPhone the home screen app has its own storage,
 * separate from Safari, so the sooner it starts the sooner offline pages are saved.
 */
export const SW_REGISTER_SCRIPT =
  'if("serviceWorker" in navigator){navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"}).catch(function(){});}';
