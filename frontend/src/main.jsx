import React from "react";
import ReactDOM from "react-dom/client";
import EvansApp from "./EvansApp.jsx";
import "./index.css";
import "./styles/evans.css";
ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><EvansApp /></React.StrictMode>);
// Retire any inherited service worker on this new origin.
if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistrations().then(registrations=>Promise.all(registrations.map(registration=>registration.unregister()))).catch(()=>{});
