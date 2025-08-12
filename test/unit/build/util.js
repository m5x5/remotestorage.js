"use strict";
// Reusable utility functions
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.toBase64 = exports.getTextFromArrayBuffer = exports.shouldBeTreatedAsBinary = exports.getJSONFromLocalStorage = exports.localStorageAvailable = exports.pathsFromRoot = exports.deepClone = exports.equal = exports.bindAll = exports.cleanPath = exports.baseName = exports.isDocument = exports.isFolder = exports.containingFolder = exports.extend = exports.getGlobalContext = exports.globalContext = exports.logError = void 0;
exports.generateCodeVerifier = generateCodeVerifier;
exports.applyMixins = applyMixins;
/**
 * Takes an object and its copy as produced by the _deepClone function
 * below, and finds and fixes any ArrayBuffers that were cast to `{}` instead
 * of being cloned to new ArrayBuffers with the same content.
 *
 * It recurses into sub-objects, but skips arrays if they occur.
 */
function _fixArrayBuffers(srcObj, dstObj) {
    if (typeof (srcObj) !== 'object' || Array.isArray(srcObj) || srcObj === null) {
        return;
    }
    for (const field in srcObj) {
        if (typeof (srcObj[field]) === 'object' && srcObj[field] !== null) {
            if (srcObj[field].toString() === '[object ArrayBuffer]') {
                dstObj[field] = new ArrayBuffer(srcObj[field].byteLength);
                const srcArr = new Int8Array(srcObj[field]);
                const dstArr = new Int8Array(dstObj[field]);
                dstArr.set(srcArr);
            }
            else {
                _fixArrayBuffers(srcObj[field], dstObj[field]);
            }
        }
    }
}
const logError = (error) => {
    if (typeof (error) === 'string') {
        console.error(error);
    }
    else {
        console.error(error.message, error.stack);
    }
};
exports.logError = logError;
exports.globalContext = (typeof (window) !== 'undefined' ? window : (typeof self === 'object' ? self : global));
const getGlobalContext = () => {
    return (typeof (window) !== 'undefined' ? window : (typeof self === 'object' ? self : global));
};
exports.getGlobalContext = getGlobalContext;
// TODO Remove in favor of modern JS:
// `const mergedObject = { ...obj1, ..obj2 }`
const extend = (...args) => {
    const target = args[0];
    const sources = Array.prototype.slice.call(args, 1);
    sources.forEach(function (source) {
        for (const key in source) {
            target[key] = source[key];
        }
    });
    return target;
};
exports.extend = extend;
const containingFolder = (path) => {
    if (path === '') {
        return '/';
    }
    if (!path) {
        throw "Path not given!";
    }
    return path.replace(/\/+/g, '/')
        .replace(/[^\/]+\/?$/, '');
};
exports.containingFolder = containingFolder;
const isFolder = (path) => {
    return path.slice(-1) === '/';
};
exports.isFolder = isFolder;
const isDocument = (path) => {
    return !(0, exports.isFolder)(path);
};
exports.isDocument = isDocument;
const baseName = (path) => {
    const parts = path.split('/');
    if ((0, exports.isFolder)(path)) {
        return parts[parts.length - 2] + '/';
    }
    else {
        return parts[parts.length - 1];
    }
};
exports.baseName = baseName;
const cleanPath = (path) => {
    return path.replace(/\/+/g, '/')
        .split('/').map(encodeURIComponent).join('/')
        .replace(/'/g, '%27');
};
exports.cleanPath = cleanPath;
const bindAll = (object) => {
    for (const key in this) {
        if (typeof (object[key]) === 'function') {
            object[key] = object[key].bind(object);
        }
    }
};
exports.bindAll = bindAll;
const equal = (a, b, seen = []) => {
    let key;
    if (typeof (a) !== typeof (b)) {
        return false;
    }
    if (typeof (a) === 'number' || typeof (a) === 'boolean' || typeof (a) === 'string') {
        return a === b;
    }
    if (typeof (a) === 'function') {
        return a.toString() === b.toString();
    }
    if (a instanceof ArrayBuffer && b instanceof ArrayBuffer) {
        // Without the following conversion the browsers wouldn't be able to
        // tell the ArrayBuffer instances apart.
        a = new Uint8Array(a);
        b = new Uint8Array(b);
    }
    // If this point has been reached, a and b are either arrays or objects.
    if (a instanceof Array) {
        if (a.length !== b.length) {
            return false;
        }
        for (let i = 0, c = a.length; i < c; i++) {
            if (!(0, exports.equal)(a[i], b[i], seen)) {
                return false;
            }
        }
    }
    else {
        // Check that keys from a exist in b
        for (key in a) {
            if (a.hasOwnProperty(key) && !(key in b)) {
                return false;
            }
        }
        // Check that keys from b exist in a, and compare the values
        for (key in b) {
            if (!b.hasOwnProperty(key)) {
                continue;
            }
            if (!(key in a)) {
                return false;
            }
            let seenArg;
            if (typeof (b[key]) === 'object') {
                if (seen.indexOf(b[key]) >= 0) {
                    // Circular reference, don't attempt to compare this object.
                    // If nothing else returns false, the objects match.
                    continue;
                }
                seenArg = seen.slice();
                seenArg.push(b[key]);
            }
            if (!(0, exports.equal)(a[key], b[key], seenArg)) {
                return false;
            }
        }
    }
    return true;
};
exports.equal = equal;
const deepClone = (obj) => {
    if (obj === undefined) {
        return undefined;
    }
    else {
        const clone = JSON.parse(JSON.stringify(obj));
        _fixArrayBuffers(obj, clone);
        return clone;
    }
};
exports.deepClone = deepClone;
const pathsFromRoot = (path) => {
    const paths = [path];
    const parts = path.replace(/\/$/, '').split('/');
    while (parts.length > 1) {
        parts.pop();
        paths.push(parts.join('/') + '/');
    }
    return paths;
};
exports.pathsFromRoot = pathsFromRoot;
const localStorageAvailable = () => {
    const context = (0, exports.getGlobalContext)();
    if (!('localStorage' in context)) {
        return false;
    }
    try {
        context.localStorage.setItem('rs-check', '1');
        context.localStorage.removeItem('rs-check');
        return true;
    }
    catch (error) {
        return false;
    }
};
exports.localStorageAvailable = localStorageAvailable;
/**
 * Extract and parse JSON data from localStorage.
 *
 * @param {string} key - localStorage key
 *
 * @returns {object} parsed object or undefined
 */
const getJSONFromLocalStorage = (key) => {
    const context = (0, exports.getGlobalContext)();
    try {
        return JSON.parse(context.localStorage.getItem(key));
    }
    catch (e) {
        // no JSON stored
    }
};
exports.getJSONFromLocalStorage = getJSONFromLocalStorage;
/**
 * Decide if data should be treated as binary based on the content (presence of non-printable characters
 * or replacement character) and content-type.
 *
 * @param {string} content - The data
 * @param {string} mimeType - The data's content-type
 *
 * @returns {boolean}
 */
const shouldBeTreatedAsBinary = (content, mimeType) => {
    // eslint-disable-next-line no-control-regex
    return !!((mimeType && mimeType.match(/charset=binary/)) || /[\x00-\x08\x0E-\x1F\uFFFD]/.test(content));
};
exports.shouldBeTreatedAsBinary = shouldBeTreatedAsBinary;
/**
 * Read data from an ArrayBuffer and return it as a string
 * @param {ArrayBuffer} arrayBuffer
 * @param {string} encoding
 * @returns {Promise} Resolves with a string containing the data
 */
const getTextFromArrayBuffer = (arrayBuffer, encoding) => {
    return new Promise((resolve /*, reject*/) => {
        if (typeof Blob === 'undefined' || typeof FileReader === 'undefined') {
            const buffer = Buffer.from(arrayBuffer);
            resolve(buffer.toString(encoding));
        }
        else {
            let blob;
            const gc = exports.globalContext;
            // TODO fix as BlobBuilder is not available in all browsers
            // @see https://developer.mozilla.org/en-US/docs/Web/API/BlobBuilder
            gc.BlobBuilder = gc.BlobBuilder || gc.WebKitBlobBuilder;
            if (typeof gc.BlobBuilder !== 'undefined') {
                const bb = new gc.BlobBuilder();
                bb.append(arrayBuffer);
                blob = bb.getBlob();
            }
            else {
                blob = new Blob([arrayBuffer]);
            }
            const fileReader = new FileReader();
            if (typeof fileReader.addEventListener === 'function') {
                fileReader.addEventListener('loadend', function (evt) {
                    resolve(evt.target.result);
                });
            }
            else {
                fileReader.onloadend = function (evt) {
                    resolve(evt.target.result);
                };
            }
            fileReader.readAsText(blob, encoding);
        }
    });
};
exports.getTextFromArrayBuffer = getTextFromArrayBuffer;
/**
 * Encode string in base64
 * @param {String} str
 * @returns {String} base64-encoded string
 */
const toBase64 = (str) => {
    const context = (0, exports.getGlobalContext)();
    if ('btoa' in context) {
        return context['btoa'](str);
    }
    else {
        return Buffer.from(str).toString('base64');
    }
};
exports.toBase64 = toBase64;
/**
 * Generates values required for OAuth2 PKCE in a cryptographically secure manner.
 * @param {number} [numChar=128] - length of codeVerifier to generate; from 43 to 128
 *
 * @typedef {Object} PkceValues
 * @property {string} codeVerifier - 43 to 128 chars from the 66-char set
 * @property {string} codeChallenge - verifier hashed & base-64 URL encoded
 * @property {string} state - a separate random value. Should be used to check redirect_uri.
 * @returns PkceValues
 */
function generateCodeVerifier() {
    return __awaiter(this, arguments, void 0, function* (numChar = 128) {
        const randomBytes = new Uint8Array(numChar);
        crypto.getRandomValues(randomBytes);
        const charSet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
        const randomChar = Array.from(randomBytes).map(byte => charSet[byte % charSet.length]);
        const codeVerifier = randomChar.join('');
        const charsAsBytes = Uint8Array.from(randomChar.map(ch => ch.charCodeAt(0)));
        const sha256hash = yield crypto.subtle.digest('SHA-256', charsAsBytes);
        const codeChallenge = base64Urlencode(sha256hash);
        crypto.getRandomValues(randomBytes);
        const stateRandomChar = Array.from(randomBytes).map(byte => charSet[byte % charSet.length]);
        const state = stateRandomChar.join('');
        return { codeVerifier, codeChallenge, state };
    });
}
function base64Urlencode(str) {
    return btoa(String.fromCharCode.apply(null, new Uint8Array(str)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}
/*
 * Apply mixins to an object
 *
 * https://www.typescriptlang.org/docs/handbook/mixins.html
 *
 * @param derivedConstructor Parent object
 * @param constructors Mixins to apply methods from
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyMixins(derivedCtor, constructors) {
    constructors.forEach(baseCtor => {
        Object.getOwnPropertyNames(baseCtor.prototype).forEach(name => {
            Object.defineProperty(derivedCtor.prototype, name, Object.getOwnPropertyDescriptor(baseCtor.prototype, name));
        });
    });
}
//# sourceMappingURL=util.js.map