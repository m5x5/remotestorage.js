export interface HttpRequestOptions {
    method: 'GET' | 'PUT' | 'DELETE';
    url: string;
    headers?: HeadersInit;
    body?: ArrayBuffer | Uint8Array | string | undefined | Blob | XMLHttpRequestBodyInit;
    expectBinary?: boolean;
}
export interface HttpResponse {
    statusCode: number;
    body?: ArrayBuffer | string;
    contentType?: string;
    revision?: string;
}
export interface EnvAdapter {
    request(opts: HttpRequestOptions): Promise<HttpResponse>;
    getLocalStorage?(key: string): string | null | undefined;
    setLocalStorage?(key: string, value: string | null): void;
}
export default EnvAdapter;
//# sourceMappingURL=env_adapter.d.ts.map