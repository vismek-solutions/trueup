/** How a problem names a key, as in `zones[0].patterns`. */
export const keyIn = (at: string, key: string): string => (at === "" ? key : `${at}.${key}`);
