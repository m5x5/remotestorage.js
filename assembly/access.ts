export type AccessMode = string; // 'r' or 'rw'
export type AccessScope = string;

class ScopeEntry {
  name: string;
  mode: AccessMode;

  constructor(name: string, mode: AccessMode) {
    this.name = name;
    this.mode = mode;
  }
}

// Map-based storage for AS compatibility

/**
 * @class
 *
 * This class is for requesting and managing access to modules/folders on the
 * remote. It gets initialized as `remoteStorage.access`.
 */
export class Access {
  scopeModeMap: Map<string, AccessMode>;
  rootPaths: Array<string>;
  storageType: string;

  constructor() {
    this.scopeModeMap = new Map<string, AccessMode>();
    this.rootPaths = new Array<string>();
    this.storageType = "";
  }

  /**
   * Holds an array of claimed scopes:
   *
   * ```javascript
   * [{ name: "<scope-name>", mode: "<mode>" }]
   * ```
   *
   * @ignore
   */
  get scopes(): ScopeEntry[] {
    const list = new Array<ScopeEntry>();
    const keys = this.scopeModeMap.keys();
    for (let i = 0, l = keys.length; i < l; i++) {
      const key = keys[i];
      if (!this.scopeModeMap.has(key)) continue;
      const mode = this.scopeModeMap.get(key) as AccessMode;
      list.push(new ScopeEntry(key, mode));
    }
    return list;
  }

  get scopeParameter(): string {
    const scopes = this.scopes;
    let parts = new Array<string>();
    for (let i = 0, l = scopes.length; i < l; i++) {
      const scope = scopes[i];
      parts.push(this._scopeNameForParameter(scope) + ':' + scope.mode);
    }
    return parts.join(' ');
  }

  /**
   * Claim access on a given scope with given mode.
   *
   * @param scope - An access scope, such as `contacts` or `calendar`
   * @param mode - Access mode. Either `r` for read-only or `rw` for read/write
   *
   * @example
   * ```javascript
   * remoteStorage.access.claim('contacts', 'r');
   * remoteStorage.access.claim('pictures', 'rw');
   * ```
   *
   * Claiming root access, meaning complete access to all files and folders of a storage, can be done using an asterisk for the scope:
   *
   * ```javascript
   * remoteStorage.access.claim('*', 'rw');
   * ```
   */
  claim (scope: AccessScope, mode: AccessMode): void {
    if (scope.length === 0 || scope.indexOf('/') !== -1) {
      throw new Error('Scope should be a non-empty string without forward slashes');
    }
    if (!(mode === 'r' || mode === 'rw')) {
      throw new Error('Mode should be either \'r\' or \'rw\'');
    }
    this._adjustRootPaths(scope);
    this.scopeModeMap.set(scope, mode);
  }

  /**
   * Get the access mode for a given scope.
   *
   * @param scope - Access scope
   * @returns Access mode
   * @ignore
   */
  get (scope: AccessScope): AccessMode {
    const mode = this.scopeModeMap.get(scope);
    return mode != null ? (mode as AccessMode) : '';
  }


  /**
   * Remove access for the given scope.
   *
   * @param scope - Access scope
   * @ignore
   */
  remove (scope: AccessScope): void {
    const entries = new Array<ScopeEntry>();
    const keys = this.scopeModeMap.keys();
    for (let i = 0, l = keys.length; i < l; i++) {
      const name = keys[i];
      if (!this.scopeModeMap.has(name)) continue;
      const mode = this.scopeModeMap.get(name) as AccessMode;
      if (name !== scope) {
        entries.push(new ScopeEntry(name, mode));
      }
    }
    this.reset();
    for (let i = 0, l = entries.length; i < l; i++) {
      const e = entries[i];
      this.claim(e.name as AccessScope, e.mode);
    }
  }

  /**
   * Verify permission for a given scope.
   *
   * @param scope - Access scope
   * @param mode - Access mode
   * @returns `true` if the requested access mode is active, `false` otherwise
   * @ignore
   */
  checkPermission (scope: AccessScope, mode: AccessMode): boolean {
    const actualMode = this.get(scope);
    if (actualMode === '') return false;
    return mode === 'r' || actualMode === 'rw';
  }

  /**
   * Verify permission for a given path.
   *
   * @param path - Path
   * @param mode - Access mode
   * @returns true if the requested access mode is active, false otherwise
   * @ignore
   */
  checkPathPermission (path: string, mode: AccessMode): boolean {
    if (this.checkPermission('*', mode)) {
      return true;
    }
    const scope = this._getModuleName(path) as AccessScope;
    return this.checkPermission(scope, mode);
  }

  /**
   * Reset all access permissions.
   *
   * @ignore
   */
  reset(): void {
    this.rootPaths = new Array<string>();
    this.scopeModeMap = new Map<string, AccessMode>();
  }

  /**
   * Return the module name for a given path.
   */
  private _getModuleName (path: string): string {
    if (path.length === 0 || path.charAt(0) !== '/') {
      throw new Error('Path should start with a slash');
    }
    // Strip leading /public if present
    if (path.indexOf('/public/') === 0) {
      path = path.substr(7); // length of '/public'
    }
    // Extract first segment after '/'
    let start = 1; // skip leading '/'
    let nextSlash = path.indexOf('/', start);
    if (nextSlash === -1) {
      return '*';
    }
    const name = path.substring(start, nextSlash);
    return name.length > 0 ? name : '*';
  }

  /**
   * TODO: document
   */
  private _adjustRootPaths (newScope: AccessScope): void {
    if (this.scopeModeMap.has('*') || newScope === '*') {
      this.rootPaths = ['/'];
      return;
    }
    if (!this.scopeModeMap.has(newScope)) {
      this.rootPaths.push('/' + newScope + '/');
      this.rootPaths.push('/public/' + newScope + '/');
    }
  }

  /**
   * TODO: document
   */
  private _scopeNameForParameter (scope: ScopeEntry): string {
    if (scope.name === '*' && this.storageType.length > 0) {
      if (this.storageType === '2012.04') {
        return '';
      }
      // Match remotestorage-00 or remotestorage-01 without RegExp
      if (this.storageType.indexOf('remotestorage-0') === 0) {
        const ch = this.storageType.length > 16 ? this.storageType.substr(16, 1) : '';
        if (ch === '0' || ch === '1') {
          return 'root';
        }
      }
    }
    return scope.name;
  }

  /**
   * Set the storage type of the remote.
   *
   * @param type - Storage type
   * @internal
   */
  setStorageType (type: string): void {
    this.storageType = type;
  }

  static _rs_init(): void {
    return;
  }
}

export default Access;
