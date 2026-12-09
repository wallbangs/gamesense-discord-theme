/*
 * GameSenseGroups - forum-style user groups for Discord names.
 * Companion plugin for the GameSense Forum theme (works without it too).
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addMemberListDecorator, removeMemberListDecorator } from "@api/MemberListDecorators";
import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelStore, GuildMemberStore, GuildRoleStore, GuildStore, PermissionsBits, SelectedGuildStore, UserStore } from "@webpack/common";

const logger = new Logger("GameSenseGroups");
const STYLE_ID = "gamesense-groups-style";
const VARS_STYLE_ID = "gamesense-groups-vars-style";
const MAX_VAR_RULES = 3000;
const GROUP_CACHE_MS = 60_000;

// Per-message and per-user texts reach the theme as CSS variables. Each one is
// added once with insertRule, so nothing is re-parsed while chat scrolls.
const knownVars = new Map<string, string>();
const detectCache = new Map<string, { group: string; at: number; }>();

function varSheet() {
    let style = document.getElementById(VARS_STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
        style = document.createElement("style");
        style.id = VARS_STYLE_ID;
        document.head.appendChild(style);
    }
    return style.sheet;
}

function setVar(attr: string, key: string, name: string, value: string) {
    const id = attr + key;
    if (knownVars.get(id) === value) return;
    const sheet = varSheet();
    if (!sheet) return;
    if (knownVars.size >= MAX_VAR_RULES) {
        while (sheet.cssRules.length) sheet.deleteRule(0);
        knownVars.clear();
    }
    knownVars.set(id, value);
    try {
        sheet.insertRule(`[${attr}="${key}"]{${name}:${value}}`, sheet.cssRules.length);
    } catch (e) {
        logger.error("Could not add rule", e);
    }
}

function dateOnly(value: any) {
    const date = value instanceof Date ? value : new Date(value?.valueOf?.() ?? value);
    if (isNaN(date.getTime())) return null;
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function rememberInfo(userId: string, channelId?: string): string | null {
    if (!/^\d{15,22}$/.test(userId)) return null;
    const guildId = (channelId ? ChannelStore.getChannel(channelId)?.guild_id : null) ?? "0";
    const key = `${userId}-${guildId}`;
    const joinedAt = guildId !== "0" ? GuildMemberStore.getMember(guildId, userId)?.joinedAt : null;
    const stamp = key + (joinedAt ? "j" : "");
    if (knownVars.has("data-gs-info" + key) && knownVars.get("stamp" + key) === stamp) return key;

    const lines: string[] = [];
    const registered = dateOnly(Number((BigInt(userId) >> 22n) + 1420070400000n));
    if (registered) lines.push(`Registered: ${registered}`);
    const joined = joinedAt ? dateOnly(joinedAt) : null;
    if (joined) lines.push(`Joined: ${joined}`);
    setVar("data-gs-info", key, "--gs-info", `"${lines.join("\\A ")}"`);
    knownVars.set("stamp" + key, stamp);
    return key;
}

function rememberEdited(id: string, text: string) {
    setVar("data-gs-edited", id, "--gs-edited-text", text);
}

interface GroupDef {
    color: string;
    title: string;
}

const BUILT_IN = ["admin", "moderator", "premium", "member"] as const;

const settings = definePluginSettings({
    autoDetect: {
        type: OptionType.BOOLEAN,
        description: "Work out groups from the server: owner/Administrator = admin, kick/ban/manage messages/timeout = moderator, booster = premium, everyone else = member",
        default: true,
        onChange: refresh
    },
    selfGroup: {
        type: OptionType.STRING,
        description: "Your own group everywhere. Leave empty for automatic. Use admin, moderator, premium, member or a custom group name",
        default: "",
        onChange: refresh
    },
    overrides: {
        type: OptionType.STRING,
        description: "Fixed groups for specific people, as userId=group separated by commas or new lines. Example: 123456789012345678=admin, 234567890123456789=premium",
        default: "",
        multiline: true,
        onChange: refresh
    },
    adminColor: { type: OptionType.STRING, description: "Admin name colour", default: "#a0e860", onChange: refresh },
    moderatorColor: { type: OptionType.STRING, description: "Moderator name colour", default: "#ffcc00", onChange: refresh },
    premiumColor: { type: OptionType.STRING, description: "Premium name colour", default: "#ff4040", onChange: refresh },
    memberColor: { type: OptionType.STRING, description: "Member (no sub) name colour", default: "#60a0dc", onChange: refresh },
    adminTitle: { type: OptionType.STRING, description: "Admin title", default: "Administrator", onChange: refresh },
    moderatorTitle: { type: OptionType.STRING, description: "Moderator title", default: "Moderator", onChange: refresh },
    premiumTitle: { type: OptionType.STRING, description: "Premium title", default: "Premium", onChange: refresh },
    memberTitle: { type: OptionType.STRING, description: "Member title", default: "Member", onChange: refresh },
    customGroups: {
        type: OptionType.STRING,
        description: "Extra groups of your own, as name=#colour=Title separated by commas or new lines. Example: legend=#c77dff=Legend. Give them to people in the list above",
        default: "",
        multiline: true,
        onChange: refresh
    },
    showTitles: {
        type: OptionType.BOOLEAN,
        description: "Show the group title after the name in chat",
        default: false,
        onChange: refresh
    },
    postInfo: {
        type: OptionType.BOOLEAN,
        description: "Forum post info beside each post: group title under the name, Registered and Joined dates under the avatar (needs the GameSense Forum theme)",
        default: true,
        onChange: refresh
    },
    colorMemberList: {
        type: OptionType.BOOLEAN,
        description: "Colour names in the member list and DM list by group too",
        default: true,
        onChange: refresh
    },
    colorNames: {
        type: OptionType.BOOLEAN,
        description: "Colour names in chat by group (turn off to only expose the attributes to themes)",
        default: true,
        onChange: refresh
    }
});

let groupCache: Record<string, GroupDef> | null = null;
let overrideCache: Record<string, string> | null = null;

function splitList(text: string) {
    return (text ?? "").split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
}

function cleanName(name: string) {
    return name.toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

function cleanColor(color: string, fallback: string) {
    const value = (color ?? "").trim();
    return /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|hsl)a?\([0-9.,%\s/]+\))$/i.test(value) ? value : fallback;
}

function getGroups(): Record<string, GroupDef> {
    if (groupCache) return groupCache;
    const s = settings.store;
    const groups: Record<string, GroupDef> = {
        admin: { color: cleanColor(s.adminColor, "#a0e860"), title: s.adminTitle },
        moderator: { color: cleanColor(s.moderatorColor, "#ffcc00"), title: s.moderatorTitle },
        premium: { color: cleanColor(s.premiumColor, "#ff4040"), title: s.premiumTitle },
        member: { color: cleanColor(s.memberColor, "#60a0dc"), title: s.memberTitle }
    };
    for (const entry of splitList(s.customGroups)) {
        const [rawName, color, ...title] = entry.split("=");
        const name = cleanName(rawName ?? "");
        if (!name) continue;
        groups[name] = { color: cleanColor(color, "#60a0dc"), title: title.join("=").trim() || rawName.trim() };
    }
    return groupCache = groups;
}

function getOverrides(): Record<string, string> {
    if (overrideCache) return overrideCache;
    const map: Record<string, string> = {};
    for (const entry of splitList(settings.store.overrides)) {
        const [id, group] = entry.split("=").map(p => p.trim());
        if (/^\d{15,22}$/.test(id ?? "") && group) map[id] = normalise(group);
    }
    return overrideCache = map;
}

function normalise(group: string) {
    const name = cleanName(group);
    if (name === "mod") return "moderator";
    if (name === "none" || name === "nosub" || name === "user") return "member";
    return name;
}

function detect(userId: string, channelId?: string, knownGuildId?: string | null): string {
    const guildId = knownGuildId ?? (channelId ? ChannelStore.getChannel(channelId)?.guild_id : null);
    if (!guildId) return "member";

    const guild = GuildStore.getGuild(guildId);
    if (guild?.ownerId === userId) return "admin";

    const member = GuildMemberStore.getMember(guildId, userId);
    if (!member) return "member";

    let perms = 0n;
    try {
        const everyone = GuildRoleStore.getRole(guildId, guildId);
        if (everyone?.permissions != null) perms |= BigInt(everyone.permissions);
        for (const roleId of member.roles ?? []) {
            const role = GuildRoleStore.getRole(guildId, roleId);
            if (role?.permissions != null) perms |= BigInt(role.permissions);
        }
    } catch (e) {
        logger.error("Could not read role permissions", e);
    }

    const has = (bit: bigint) => bit != null && (perms & bit) === bit;
    if (has(PermissionsBits.ADMINISTRATOR)) return "admin";
    if (has(PermissionsBits.KICK_MEMBERS) || has(PermissionsBits.BAN_MEMBERS)
        || has(PermissionsBits.MANAGE_MESSAGES) || has(PermissionsBits.MODERATE_MEMBERS)) return "moderator";
    if (member.premiumSince) return "premium";
    return "member";
}

function getGroup(userId: string, channelId?: string, guildId?: string | null): string {
    const groups = getGroups();
    const override = getOverrides()[userId];
    if (override && groups[override]) return override;

    if (userId === UserStore.getCurrentUser()?.id) {
        const self = normalise(settings.store.selfGroup ?? "");
        if (self && groups[self]) return self;
    }

    if (!settings.store.autoDetect) return "member";

    const key = `${userId}-${guildId ?? channelId ?? ""}`;
    const now = Date.now();
    const hit = detectCache.get(key);
    if (hit && now - hit.at < GROUP_CACHE_MS) return hit.group;
    const group = detect(userId, channelId, guildId);
    if (detectCache.size > 2000) detectCache.clear();
    detectCache.set(key, { group, at: now });
    return group;
}

function pad(n: number) {
    return String(n).padStart(2, "0");
}

function formatDate(value: any) {
    const date = value instanceof Date ? value : new Date(value?.valueOf?.() ?? value);
    if (isNaN(date.getTime())) return null;
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function cssString(text: string) {
    return `"${String(text).replace(/[\\"\n\r]/g, " ")}"`;
}

function buildCss() {
    const groups = getGroups();
    const s = settings.store;
    let css = ":root{";
    for (const [name, def] of Object.entries(groups)) css += `--gs-group-${name}:${def.color};`;
    css += "}";

    for (const name of Object.keys(groups)) {
        css += `[data-gs-group="${name}"]{--gs-title:${cssString(groups[name].title)}}`;
        if (s.colorMemberList) {
            css += `[data-gs-list-group="${name}"] :is([class*="username_"],[class*="name_"]),`
                + `[data-gs-list-group="${name}"] :is([class*="username_"],[class*="name_"]) *`
                + `{color:var(--gs-group-${name})!important;-webkit-text-fill-color:var(--gs-group-${name})!important}`;
        }
        if (s.colorNames) {
            css += `[data-gs-group="${name}"] h3 [class*="username_"],`
                + `[data-gs-group="${name}"] > [class*="contents_"] > [class*="header_"] [class*="username_"]`
                + `{color:var(--gs-group-${name})!important;-webkit-text-fill-color:var(--gs-group-${name})!important;background:none!important}`;
        }
        if (s.showTitles) {
            css += `[data-gs-group="${name}"] h3 [class*="username_"]::after`
                + `{content:" - " ${cssString(groups[name].title)};font-weight:400;opacity:.75}`;
        }
    }
    return css;
}

function refresh() {
    groupCache = null;
    overrideCache = null;
    detectCache.clear();
    let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
        style = document.createElement("style");
        style.id = STYLE_ID;
        document.head.appendChild(style);
    }
    style.textContent = buildCss();
}

export default definePlugin({
    name: "GameSenseGroups",
    dependencies: ["MemberListDecoratorsAPI"],
    description: "Forum-style user groups: colours names in chat as Admin, Moderator, Premium or Member (or your own groups), with per-user overrides. Adds data-gs-group for themes",
    tags: ["Appearance", "Customisation"],
    authors: [{ name: "GameSense Forum theme contributors", id: 0n }],
    settings,

    patches: [
        {
            find: "Message must not be a thread starter message",
            replacement: {
                match: /"aria-setsize":-1,(?=.{0,150}?#{intl::MESSAGE_A11Y_ROLE_DESCRIPTION})/,
                replace: "...$self.getMessageProps(arguments[0]),$&"
            }
        }
    ],

    start() {
        addMemberListDecorator("GameSenseGroups", props => {
            const id = props?.user?.id;
            if (!id) return null;
            const group = getGroup(id, undefined, props.type === "guild" ? SelectedGuildStore.getGuildId() : null);
            return (
                <span
                    style={{ display: "none" }}
                    ref={el => {
                        const row = el?.closest("[class*='member_'],[class*='channel_'],[role='listitem']");
                        if (row && row.getAttribute("data-gs-list-group") !== group) row.setAttribute("data-gs-list-group", group);
                    }}
                />
            );
        });
        refresh();
    },

    stop() {
        removeMemberListDecorator("GameSenseGroups");
        document.querySelectorAll("[data-gs-list-group]").forEach(el => el.removeAttribute("data-gs-list-group"));
        document.getElementById(STYLE_ID)?.remove();
        document.getElementById(VARS_STYLE_ID)?.remove();
        knownVars.clear();
        detectCache.clear();
    },

    getGroup,

    getMessageProps(props: { message: any; }) {
        try {
            const message = props?.message;
            const author = message?.author;
            if (!author?.id) return {};

            const group = getGroup(author.id, message.channel_id);
            const def = getGroups()[group];
            const out: Record<string, any> = {
                "data-gs-group": group,
                "data-gs-title": def?.title
            };

            if (settings.store.postInfo) {
                const key = rememberInfo(String(author.id), message.channel_id);
                if (key) out["data-gs-info"] = key;
            }

            const edited = message.editedTimestamp ? formatDate(message.editedTimestamp) : null;
            if (edited && /^\d+$/.test(String(message.id))) {
                const name = author.globalName || author.username;
                out["data-gs-edited"] = String(message.id);
                rememberEdited(String(message.id), cssString(`Last edited by ${name} (${edited})`));
            }
            return out;
        } catch (e) {
            logger.error("Error in getMessageProps", e);
            return {};
        }
    }
});
