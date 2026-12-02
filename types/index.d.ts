import { SlashCommandBuilder } from "@discordjs/builders";
import { ChatInputCommandInteraction, PermissionResolvable } from "discord.js";
import { Pool } from "mariadb";

export interface Command {
    name: string;
    description: string;
    data: SlashCommandBuilder;
    permissions?: PermissionResolvable;
    execute: (options: CommandOptions) => Promise<unknown> | unknown;
}

export interface CommandOptions {
    pool: Pool;
    serverID: string;
    interaction: ChatInputCommandInteraction;
    invite: string;
}

export interface PlayerInfo {
    name: string;
    id: string;
}

export interface SkinInfo {
    id: string;
    name: string;
    properties: {
        name: string;
        value: string;
    }[];
}
