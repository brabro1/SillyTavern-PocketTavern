// What Pocket Tavern uses from SillyTavern, written by us from SillyTavern's public behaviour.
// SillyTavern itself is AGPL, so nothing here is copied from its source. Only the members Pocket Tavern
// reads or calls are listed; add one here when code starts to use it.
//
// Shapes SillyTavern does not promise to keep (a character's extra fields, a message's `extra`) stay open
// with an index signature of `unknown`, so code has to check before it relies on them.

/** One message in a chat (SillyTavern's `chat` array). */
interface StMessage {
    name: string;
    is_user: boolean;
    is_system: boolean;
    mes: string;
    send_date?: string | number;
    force_avatar?: string;
    original_avatar?: string;
    swipe_id?: number;
    swipes?: string[];
    swipe_info?: Record<string, unknown>[];
    extra?: Record<string, unknown> & {
        reasoning?: string;
        display_text?: string;
        model?: string;
        api?: string;
        token_count?: number;
        isSmallSys?: boolean;
        type?: string;
        [key: string]: unknown;
    };
    gen_started?: string | number;
    gen_finished?: string | number;
    [key: string]: unknown;
}

/** A character card as SillyTavern keeps it in `characters`. */
interface StCharacter {
    name: string;
    avatar: string;
    description?: string;
    personality?: string;
    scenario?: string;
    first_mes?: string;
    mes_example?: string;
    creatorcomment?: string;
    tags?: string[];
    chat?: string;
    date_added?: number;
    date_last_chat?: number;
    create_date?: string;
    chat_size?: number;
    data_size?: number;
    fav?: boolean | string;
    shallow?: boolean;
    data?: {
        name?: string;
        description?: string;
        personality?: string;
        scenario?: string;
        first_mes?: string;
        mes_example?: string;
        creator_notes?: string;
        system_prompt?: string;
        post_history_instructions?: string;
        alternate_greetings?: string[];
        tags?: string[];
        creator?: string;
        character_version?: string;
        character_book?: { name?: string; [key: string]: unknown };
        extensions?: Record<string, unknown> & { world?: string; fav?: boolean; talkativeness?: string | number; depth_prompt?: { prompt?: string; depth?: number; role?: string } };
        [key: string]: unknown;
    };
    [key: string]: unknown;
}

/** A group chat's group (`groups`). */
interface StGroup {
    id: string;
    name: string;
    members: string[];
    disabled_members?: string[];
    chat_id?: string;
    chats?: string[];
    avatar_url?: string;
    fav?: boolean;
    date_last_chat?: number;
    [key: string]: unknown;
}

interface StTag {
    id: string;
    name: string;
    color?: string;
    color2?: string;
    folder_type?: string;
    [key: string]: unknown;
}

/** SillyTavern's event bus. Listeners may be async; emit waits for them. */
interface StEventSource {
    on(event: string, listener: (...args: any[]) => unknown): void; // reason: each event passes different arguments
    once(event: string, listener: (...args: any[]) => unknown): void; // reason: as above
    makeFirst?(event: string, listener: (...args: any[]) => unknown): void; // reason: as above
    makeLast?(event: string, listener: (...args: any[]) => unknown): void; // reason: as above
    removeListener(event: string, listener: (...args: any[]) => unknown): void; // reason: as above
    emit(event: string, ...args: unknown[]): Promise<void>;
}

/** SillyTavern's Popup class, as Pocket Tavern uses it. */
interface StPopupClass {
    new (content: string | HTMLElement | JQuery, type: number, inputValue?: string, options?: Record<string, unknown>): StPopup;
    show: {
        confirm(header: string | null, text?: string | null, options?: Record<string, unknown>): Promise<number | null>;
        input(header: string | null, text?: string | null, defaultValue?: string, options?: Record<string, unknown>): Promise<string | null>;
        text(header: string | null, text?: string | null, options?: Record<string, unknown>): Promise<number | null>;
    };
}
interface StPopup {
    dlg: HTMLDialogElement;
    show(): Promise<unknown>;
    complete(result: unknown): Promise<void>;
    [key: string]: unknown;
}

interface StSlashCommandParser {
    commands: Record<string, { name?: string; [key: string]: unknown }>;
    addCommandObject?(command: unknown): void;
    [key: string]: unknown;
}

/** SillyTavern's slash command classes: each builds one from a plain object of properties. */
interface StSlashCommandFactory {
    fromProps(props: Record<string, unknown>): unknown;
}

/** A persona's own settings in power_user.persona_descriptions. */
interface StPersonaDescription {
    description?: string;
    title?: string;
    position?: number;
    depth?: number;
    role?: number;
    lorebook?: string;
    /** The characters and chats it is chosen for. */
    connections?: { type: string; id: string }[];
    [key: string]: unknown;
}

/** SillyTavern's power_user settings: the members Pocket Tavern reads by name are typed. */
interface StPowerUserSettings {
    personas: Record<string, string>;
    persona_descriptions: Record<string, StPersonaDescription>;
    persona_description?: string;
    persona_description_lorebook?: string;
    hotswap_enabled?: boolean;
    auto_scroll_chat_to_bottom?: boolean;
    forbid_external_media?: boolean;
    external_media_allowed_overrides?: string[];
    external_media_forbidden_overrides?: string[];
    [key: string]: any; // reason: SillyTavern's own settings object, hundreds of keys
}

/** What `SillyTavern.getContext()` returns, as far as Pocket Tavern uses it. */
interface SillyTavernContext {
    chat: StMessage[];
    characters: StCharacter[];
    groups: StGroup[];
    /** The open character's index in `characters`, as a string or number; undefined when none is open. */
    characterId: string | number | undefined;
    groupId: string | null;
    chatId: string | undefined;
    name1: string;
    name2: string;
    onlineStatus: string;
    mainApi: string;
    maxContext: number;
    chatMetadata: Record<string, unknown>;
    extensionSettings: Record<string, any> & { // reason: every extension keeps its own settings shape here
        disabledExtensions?: string[];
        mobileUI?: Record<string, unknown>;
        /** The Author's Note extension's per-character notes. */
        note?: { chara?: { name: string; prompt?: string; [key: string]: unknown }[]; [key: string]: unknown };
    };
    extensionPrompts: Record<string, { value?: string; position?: number; depth?: number; role?: number; [key: string]: unknown }>;
    chatCompletionSettings: Record<string, any>; // reason: SillyTavern's own settings object, hundreds of keys
    textCompletionSettings: Record<string, any>; // reason: as above
    powerUserSettings: StPowerUserSettings;
    tags: StTag[];
    tagMap: Record<string, string[]>;
    eventSource: StEventSource;
    eventTypes: Record<string, string>;
    event_types: Record<string, string>;
    Popup: StPopupClass;
    POPUP_TYPE: Record<string, number>;
    POPUP_RESULT: Record<string, number>;
    SlashCommandParser: StSlashCommandParser;
    SlashCommand: StSlashCommandFactory;
    SlashCommandArgument: StSlashCommandFactory;
    SlashCommandNamedArgument: StSlashCommandFactory;
    ARGUMENT_TYPE: Record<string, string>;

    /** The Connection Manager's own way to ask a saved connection without switching to it; missing in older versions. */
    ConnectionManagerRequestService?: {
        getSupportedProfiles(): { id: string; name: string }[];
        sendRequest(profileId: string, messages: { role: string; content: string }[], maxTokens: number, custom?: { includePreset?: boolean; signal?: AbortSignal }): Promise<{ content: string }>;
    };

    getCurrentChatId(): string | undefined;
    getRequestHeaders(options?: { omitContentType?: boolean }): Record<string, string>;
    getCurrentLocale?(): string;
    getThumbnailUrl(type: string, file: string): string;
    getCharacters(): Promise<void>;
    getTokenCountAsync(text: string, padding?: number): Promise<number>;
    getChatCompletionModel?(source?: string): string;
    getPresetManager?(apiId?: string): { updateList?(name: string, preset: unknown): void; [key: string]: unknown } | undefined;
    getWorldInfoPrompt?(chat: string[], maxContext: number, isDryRun: boolean): Promise<{ worldInfoString?: string; [key: string]: unknown }>;
    loadWorldInfo(name: string): Promise<{ entries: Record<string, Record<string, any>>; [key: string]: unknown } | null>; // reason: lorebook entries carry many SillyTavern fields
    saveSettingsDebounced(): void;
    saveMetadata(): Promise<void>;
    saveChat(): Promise<void>;
    renameChat?(oldName: string, newName: string): Promise<void>;
    openCharacterChat(fileName: string): Promise<void>;
    selectCharacterById(id: number | string, options?: Record<string, unknown>): Promise<void>;
    /** Fills in {{macros}}. The options object is the current form; SillyTavern still reads the old positional form when the second argument is a string. */
    substituteParams(text: string, options?: { name1Override?: string; name2Override?: string; original?: string; groupOverride?: string; replaceCharacterCard?: boolean }): string;
    stopGeneration(): boolean;
    generate(type: string, options?: Record<string, unknown>, dryRun?: boolean): Promise<unknown>;
    generateRaw(options: Record<string, unknown>): Promise<string>;
    setExtensionPrompt(key: string, value: string, position: number, depth: number, scan?: boolean, role?: number): void;
    updateMessageBlock(id: number, message: StMessage, options?: Record<string, unknown>): void;
    writeExtensionField(characterId: number | string, key: string, value: unknown): Promise<void>;
    executeSlashCommandsWithOptions(text: string, options?: Record<string, unknown>): Promise<{ pipe?: string; isError?: boolean; [key: string]: unknown }>;
    callGenericPopup(content: string | HTMLElement | JQuery, type: number, inputValue?: string, options?: Record<string, unknown>): Promise<unknown>;
    t?(strings: TemplateStringsArray | string, ...values: unknown[]): string;
    [key: string]: unknown;
}

declare var SillyTavern: { getContext(): SillyTavernContext; [key: string]: unknown };
declare var user_avatar: string | undefined;
