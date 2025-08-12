/**
 * The default config, merged with the object passed to the constructor of the
 * RemoteStorage object. Typed explicitly for AssemblyScript compatibility.
 */

export class ChangeEventsConfig {
  local: bool;
  window: bool;
  remote: bool;
  conflict: bool;

  constructor(local: bool, window: bool, remote: bool, conflict: bool) {
    this.local = local;
    this.window = window;
    this.remote = remote;
    this.conflict = conflict;
  }
}

export class Config {
  cache: bool;
  changeEvents: ChangeEventsConfig;
  cordovaRedirectUri: string; // empty string means unset
  logging: bool;
  modules: Array<string>;
  backgroundSyncInterval: i32;
  disableFeatures: Array<string>;
  discoveryTimeout: i32;
  isBackground: bool;
  requestTimeout: i32;
  syncInterval: i32;

  constructor() {
    this.cache = true;
    this.changeEvents = new ChangeEventsConfig(true, false, true, true);
    this.cordovaRedirectUri = "";
    this.logging = false;
    this.modules = new Array<string>();
    this.backgroundSyncInterval = 60000;
    this.disableFeatures = new Array<string>();
    this.discoveryTimeout = 5000;
    this.isBackground = false;
    this.requestTimeout = 30000;
    this.syncInterval = 10000;
  }
}

const config = new Config();

export default config;
