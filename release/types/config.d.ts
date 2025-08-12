/**
 * The default config, merged with the object passed to the constructor of the
 * RemoteStorage object. Typed explicitly for AssemblyScript compatibility.
 */
export declare class ChangeEventsConfig {
    local: bool;
    window: bool;
    remote: bool;
    conflict: bool;
    constructor(local: bool, window: bool, remote: bool, conflict: bool);
}
export declare class Config {
    cache: bool;
    changeEvents: ChangeEventsConfig;
    cordovaRedirectUri: string;
    logging: bool;
    modules: Array<string>;
    backgroundSyncInterval: i32;
    disableFeatures: Array<string>;
    discoveryTimeout: i32;
    isBackground: bool;
    requestTimeout: i32;
    syncInterval: i32;
    constructor();
}
declare const config: Config;
export default config;
//# sourceMappingURL=config.d.ts.map