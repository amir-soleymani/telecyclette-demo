// Where the backend lives, as seen from the browser.
//
// If NEXT_PUBLIC_API_URL is set (Docker sets it), we use it. Otherwise we take
// the address the page was opened from and swap the port to 8000. That way the
// same code works on the laptop (http://localhost:3000 -> http://localhost:8000)
// and on a phone (https://192.168.1.23:3000 -> https://192.168.1.23:8000).
//
// Only call this in the browser: `window` doesn't exist on the server.
export function apiUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  return `${window.location.protocol}//${window.location.hostname}:8000`;
}

// The same address for WebSockets: "http" becomes "ws", "https" becomes "wss".
export function websocketUrl(): string {
  return apiUrl().replace(/^http/, "ws");
}
