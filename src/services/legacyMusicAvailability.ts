declare const __ROGUELAB_PAGES_WITHOUT_LEGACY_MUSIC__: boolean;
// The default applies to local development, unflagged builds, and isolated QA.
export const LEGACY_MUSIC_AVAILABLE = typeof __ROGUELAB_PAGES_WITHOUT_LEGACY_MUSIC__ === "undefined" ||
  !__ROGUELAB_PAGES_WITHOUT_LEGACY_MUSIC__;
