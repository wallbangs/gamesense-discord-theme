// Runs in Discord's main process before Vencord (see install-splash-hook.js).
// It restyles the start-up splash window with splash.css and marks which
// status texts should read "Connecting...". It touches no other window.
const { app } = require("electron");
const fs = require("fs");
const path = require("path");

const PAGE_SCRIPT = `(() => {
    const update = () => {
        const el = document.querySelector(".splash-status");
        const text = el ? el.textContent : "";
        const generic = !text || /^(Starting|Checking for updates)/.test(text);
        document.documentElement.dataset.gs = generic ? "connecting" : "other";
    };
    new MutationObserver(update).observe(document.documentElement, {
        subtree: true,
        childList: true,
        characterData: true,
    });
    update();
})();`;

app.on("browser-window-created", (_event, win) => {
    const contents = win.webContents;
    contents.on("dom-ready", () => {
        try {
            if (!/splash[\\/]index\.html/i.test(contents.getURL())) return;
            const css = fs.readFileSync(path.join(__dirname, "splash.css"), "utf8");
            contents.insertCSS(css);
            contents.executeJavaScript(PAGE_SCRIPT).catch(() => {});
            // Debug aid: create an empty file named capture.flag next to this script
            // to save a picture of the splash as splash-preview.png on next start.
            if (fs.existsSync(path.join(__dirname, "capture.flag"))) {
                setTimeout(() => {
                    contents
                        .capturePage()
                        .then((image) => fs.writeFileSync(path.join(__dirname, "splash-preview.png"), image.toPNG()))
                        .catch(() => {});
                }, 1200);
            }
        } catch (error) {
            console.error("[GameSense splash]", error);
        }
    });
});
