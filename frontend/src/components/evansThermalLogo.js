// The receipt uses the official full-colour brand in both on-screen and printed versions.
import colourLogo from "../assets/evans-working-logo.png";
export default typeof window==="undefined"?colourLogo:new URL(colourLogo, window.location.origin).href;
