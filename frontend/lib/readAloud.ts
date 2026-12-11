// Reads text aloud with the browser's built-in voice (the "Web Speech API"),
// so there is no library to add and nothing is sent by our app to a server.
export function readAloud(text: string) {
  if (!("speechSynthesis" in window)) return; // very old browser
  window.speechSynthesis.cancel(); // stop the previous message, if any
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = "en";
  speech.rate = 0.9; // a little slower than normal, easier to follow
  window.speechSynthesis.speak(speech);
}
