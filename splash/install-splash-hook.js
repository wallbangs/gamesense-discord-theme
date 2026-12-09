// Adds (or removes) the GameSense splash hook in Discord's Vencord loader stub.
//
//   node install-splash-hook.js            add the hook
//   node install-splash-hook.js --remove   back to the plain Vencord stub
//
// Close Discord first. Run it again after a Vencord reinstall/repair or a
// Discord host update, because both rewrite the stub.
const fs = require("fs");
const path = require("path");

const remove = process.argv.includes("--remove");
const discordDir = path.join(process.env.LOCALAPPDATA, "Discord");
// --patcher <file> loads a Vencord you built yourself (needed for the
// GameSenseGroups plugin); without it the normal Vencord install is used.
const patcherArg = process.argv.indexOf("--patcher");
const patcher = patcherArg > -1 && process.argv[patcherArg + 1]
    ? path.resolve(process.argv[patcherArg + 1])
    : path.join(process.env.APPDATA, "Vencord", "dist", "patcher.js");
if (!fs.existsSync(patcher)) {
    console.error("Vencord loader not found: " + patcher);
    process.exit(1);
}
const hook = path.join(__dirname, "splash-hook.js");

const appDirs = fs
    .readdirSync(discordDir)
    .filter((name) => /^app-\d/.test(name))
    .map((name) => path.join(discordDir, name, "resources"))
    .filter((dir) => fs.existsSync(path.join(dir, "_app.asar")));

if (appDirs.length === 0) {
    console.error("No Vencord-patched Discord found (no _app.asar). Install Vencord first.");
    process.exit(1);
}

const lines = [];
if (!remove) {
    lines.push(`try { require(${JSON.stringify(hook)}); } catch (e) { console.error(e); }`);
}
lines.push(`require(${JSON.stringify(patcher)})`);

const files = {
    "index.js": Buffer.from(lines.join("\n")),
    "package.json": Buffer.from(JSON.stringify({ name: "discord", main: "index.js" }, null, 2)),
};

// Minimal asar writer: pickle header + JSON index + concatenated files.
let offset = 0;
const index = { files: {} };
for (const [name, data] of Object.entries(files)) {
    index.files[name] = { size: data.length, offset: String(offset) };
    offset += data.length;
}
const json = Buffer.from(JSON.stringify(index));
const padded = Math.ceil(json.length / 4) * 4;
const header = Buffer.alloc(16 + padded);
header.writeUInt32LE(4, 0);
header.writeUInt32LE(padded + 8, 4);
header.writeUInt32LE(padded + 4, 8);
header.writeUInt32LE(json.length, 12);
json.copy(header, 16);
const asar = Buffer.concat([header, ...Object.values(files)]);

for (const dir of appDirs) {
    fs.writeFileSync(path.join(dir, "app.asar"), asar);
    console.log(`${remove ? "Removed hook from" : "Hooked"} ${dir}`);
}
