const language = document.cookie.match(/(?:^|; )sterililog-language=(en|ru|he)(?:;|$)/)?.[1] ?? "he";
const words = {
  he: ["ללא חיבור", "חזרו להתחבר כדי לסנכרן שינויים.", "מחזור", "ממתין לסנכרון במכשיר זה", "טעינה מחדש"],
  en: ["Offline", "Reconnect to sync changes.", "Cycle", "Pending sync on this device", "Reload"],
  ru: ["Нет сети", "Подключитесь, чтобы синхронизировать изменения.", "Цикл", "Ожидает синхронизации на этом устройстве", "Перезагрузить"],
}[language];
document.documentElement.lang = language;
document.documentElement.dir = language === "he" ? "rtl" : "ltr";
document.querySelector("#title").textContent = words[0];
document.querySelector("#notice").textContent = words[1];
document.querySelector("#retry").textContent = words[4];
try {
  const actor = JSON.parse(localStorage.getItem("sterililog:actor"));
  const clock = JSON.parse(localStorage.getItem("sterililog:clock:" + actor));
  const queue = JSON.parse(localStorage.getItem("sterililog:queue:" + actor) ?? "[]");
  if (queue.length) {
    const message = document.querySelector("#queued");
    message.hidden = false;
    message.textContent = words[3];
  }
  if (clock && Number.isFinite(Date.parse(clock.started))) {
    document.querySelector("#running").hidden = false;
    document.querySelector("#cycle").textContent = words[2] + " #" + clock.number;
    const tick = () => {
      const seconds = Math.max(0, Math.floor(((clock.stopped ? Date.parse(clock.stopped) : Date.now()) - Date.parse(clock.started)) / 1000));
      document.querySelector("#timer").textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map(value => String(value).padStart(2, "0")).join(":");
    };
    tick();
    if (!clock.stopped) window.setInterval(tick, 250);
    document.querySelector("#retry").href = "/cycles/" + clock.id + "/active";
  }
} catch { /* The device may have storage disabled. */ }
