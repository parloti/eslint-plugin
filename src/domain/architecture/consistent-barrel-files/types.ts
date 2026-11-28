/** Type definition for rule data. */
export interface BarrelFilesExportsOnlyOptions {
  /** AllowedBarrelNames helper value. */
  allowedBarrelNames?: string[];
}

/** Type definition for rule data. */
export interface ConsistentBarrelFilesOptions {
  /** AllowedNames helper value. */
  allowedNames?: string[];

  /** Enforce helper value. */
  enforce?: boolean;
}

/** Type definition for rule data. */
export interface NoReexportsOutsideBarrelsOptions {
  /** AllowedBarrelNames helper value. */
  allowedBarrelNames?: string[];
}
