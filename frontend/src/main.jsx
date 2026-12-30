import React from "react";
import ReactDOM from "react-dom/client";
import EvansApp from "./EvansApp.jsx";
import {ThemeProvider} from "./workspace/Theme";
import { recoverStaleAsset } from "./utils/recoverStaleAsset";
import "./index.css";
import "./styles/evans.css";
window.addEventListener("vite:preloadError", event => {
  if (recoverStaleAsset()) event.preventDefault();
});
ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><ThemeProvider><EvansApp /></ThemeProvider></React.StrictMode>);
// Retire any inherited service worker on this new origin.
if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistrations().then(registrations=>Promise.all(registrations.map(registration=>registration.unregister()))).catch(()=>{});

if (typeof caches !== 'undefined') caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('chalin03-')).map(key=>caches.delete(key)))).catch(()=>{});
