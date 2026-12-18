// SillyTavern's /scripts/group-chats.js: only what Pocket Tavern uses (types/README.md).
export function openGroupById(groupId: string): Promise<boolean>;
export function openGroupChat(groupId: string, chatId: string): Promise<void>;
export function deleteGroupChatByName(groupId: string, chatName: string): Promise<void>;
export function renameGroupMember(oldAvatar: string, newAvatar: string, newName: string): Promise<void>;
