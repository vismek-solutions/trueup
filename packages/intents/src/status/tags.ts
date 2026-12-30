const TAG = /\[[\w-]+(?:\/[\w-]+)+\]/g;

// stands in a test title where the id of a claim would, so no claim can be called this
export const TECHNICAL = "technical";

export const tagOf = (intent: string, claim: string): string => `[${intent}/${claim}]`;

export const technicalTagOf = (intent: string): string => tagOf(intent, TECHNICAL);

export const isTechnicalTag = (tag: string): boolean => tag.endsWith(`/${TECHNICAL}]`);

export const mentionsIn = (text: string): readonly string[] => text.match(TAG) ?? [];

export const tagsIn = (title: string): readonly string[] => [...new Set(mentionsIn(title))];
