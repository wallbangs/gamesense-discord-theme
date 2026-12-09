# GameSense Discord Theme

I liked how the GameSense forum looks, so I brought it to Discord. Chat reads like a forum thread: a dark post per message, the author's name, group and avatar in a column on the left, lime accents, blue links and purple notifications. It is the companion to my [GameSense Steam theme](https://github.com/wallbangs/gamesense-steam-theme) and uses the same palette.

**[Download the latest release](https://github.com/wallbangs/gamesense-discord-theme/releases/latest)** · Requires [Vencord](https://vencord.dev) on Discord desktop

## Previews

![GameSense Discord Theme showcase with 13 screenshots covering server chat, calls, forum-style posts, the loading screen, friends, direct messages, profiles, settings, Shop and Quests](https://i.imgur.com/ahnbWrm.jpeg)

## What you get

| Part | What it does | Needed? |
| --- | --- | --- |
| **Theme** (`GameSense-Forum.theme.css`) | The whole look: chat, DMs, member list, profiles, settings, pickers, search, calls, Shop, Quests, Nitro | Yes |
| **Groups plugin** (`plugin/gameSenseGroups`) | Forum user groups: coloured names, a title under the name, Registered / Joined dates under the avatar, "Last edited by name (date)" | Optional |
| **Splash** (`splash/`) | Restyles the small "Connecting..." window Discord shows while starting | Optional |

## Install the theme

This is all most people need. It takes about a minute.

1. Install [Vencord](https://vencord.dev) and restart Discord.
2. Download `GameSense.Discord.Theme.zip` from the [release page](https://github.com/wallbangs/gamesense-discord-theme/releases/latest) and extract it.
3. In Discord open **Settings → Vencord → Themes** and click **Open Themes Folder**.
4. Copy `GameSense-Forum.theme.css` into that folder.
5. Back in Discord, tick **GameSense Forum** in the theme list.

The theme reloads by itself whenever the file changes, so updating is just replacing the file.

To switch back, untick the theme.

## Install the groups plugin (optional)

Without the plugin the theme still works. You only miss the group colours, titles, the Registered / Joined lines and the editor's name on edited posts.

Vencord only loads custom plugins when it is built from source, so this part needs [Git](https://git-scm.com), a current [Node.js](https://nodejs.org) LTS and [pnpm](https://pnpm.io).

1. Get the Vencord source:
   ```
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   pnpm install --frozen-lockfile
   ```
2. Copy the `gameSenseGroups` folder from this repo's `plugin` folder into `Vencord/src/userplugins/`. Create `userplugins` if it does not exist.
3. Build and install it into Discord:
   ```
   pnpm build
   pnpm inject
   ```
4. Restart Discord, open **Settings → Vencord → Plugins**, and enable **GameSenseGroups**.

After a Vencord update, run `git pull` and `pnpm build` again in the Vencord folder.

### Groups

| Group | Default colour | Who gets it automatically |
| --- | --- | --- |
| Administrator | light green | server owner, anyone with the Administrator permission |
| Moderator | yellow | anyone who can kick, ban, time out or manage messages |
| Premium | red | server boosters |
| Member | blue | everyone else, and everyone in DMs |

All of it can be changed in the plugin's settings:

- **Colours and titles** for each of the four groups.
- **Your own group** (`selfGroup`), for example `admin`.
- **Fixed groups per person**, written as `userId=group`.
- **Extra groups of your own**, written as `name=#colour=Title`.
- Switches for group titles, the Registered / Joined lines and member-list colours.

Registered is the date the Discord account was created. Joined is the date the person joined the current server, so it does not appear in DMs. The forum's "Posts" and "From" lines are left out because Discord does not provide them.

## Install the splash screen (optional)

This restyles the window Discord shows while it starts.

1. Close Discord completely (also from the system tray).
2. In the extracted folder run:
   ```
   node splash/install-splash-hook.js
   ```
   If you use a Vencord you built yourself, point it at your build:
   ```
   node splash/install-splash-hook.js --patcher C:\path\to\Vencord\dist\patcher.js
   ```
3. Start Discord.

To undo it, run the same command with `--remove`. Discord and Vencord updates reset this, so run it again afterwards.

## Change the colours

Every colour is a variable at the top of `GameSense-Forum.theme.css`. Change one and the whole theme follows.

```css
--gs-lime: #95b806;    /* buttons, accents, active items */
--gs-link: #60a0dc;    /* links and member names */
--gs-notice: #512b7d;  /* notification bars */
--gs-post: #383837;    /* post background */
```

### RGB

Every spectrum line the theme draws (the stripe across the top of the window, and the line on profile popouts, dialogs, the sign-in box, call tiles and the incoming call popup) slides through the same colours and reads the same variables:

```css
--gs-rgb-1: #1e5799;         /* first colour */
--gs-rgb-2: #f300ff;         /* middle colour */
--gs-rgb-3: #e0ff00;         /* last colour */
--gs-rgb-speed: 8s;          /* seconds per loop, lower is faster */
--gs-rgb-state: running;     /* paused = a still stripe */
--gs-rgb-direction: normal;  /* reverse = slide the other way */
--gs-rgb-size: 2px;          /* thickness; 0px hides every stripe */
```

For a gradient of your own with any number of colours, set `--gs-spectrum-loop` instead. Make its first and last colour the same so the loop has no seam:

```css
--gs-spectrum-loop: linear-gradient(90deg, red, orange, yellow, lime, cyan, blue, magenta, red);
```

## Extras

`vencord-switch.ps1` switches between stock Discord and Vencord without uninstalling anything:

```
powershell -ExecutionPolicy Bypass -File vencord-switch.ps1 off
powershell -ExecutionPolicy Bypass -File vencord-switch.ps1 on
```

## Good to know

- **Terms of Service.** Client mods such as Vencord are against Discord's Terms of Service. Use this at your own risk.
- **Not official.** This is a fan project. It is not affiliated with GameSense or Discord.
- **Performance.** The theme uses no `:has()` selectors and no blur, the RGB lines animate one thin element each, and the plugin adds each name colour or date once instead of rebuilding styles while you scroll.
- **Discord updates.** Discord renames parts of its interface from time to time, which can leave a panel unstyled until the theme is updated.
- **Less tested.** The incoming-call popup, stage channels, the soundboard and Server Discovery are styled but have seen little testing.

## Feedback

Seeing a blue panel or a layout that looks off? [Open an issue](https://github.com/wallbangs/gamesense-discord-theme/issues) and say which screen it was and how you got there. If you add a screenshot, crop out anything personal.
