const TAG = /\[[\w-]+(?:\/[\w-]+)+\]/g;

export const tagOf = (intent: string, claim: string): string => `[${intent}/${claim}]`;

export const mentionsIn = (text: string): readonly string[] => text.match(TAG) ?? [];

export const tagsIn = (title: string): readonly string[] => [...new Set(mentionsIn(title))];
