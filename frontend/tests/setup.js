import { TextDecoder, TextEncoder } from 'node:util';
import { webcrypto } from 'node:crypto';
import '@testing-library/jest-dom';

globalThis.TextEncoder = TextEncoder;
globalThis.TextDecoder = TextDecoder;
Object.defineProperty(globalThis.crypto, 'subtle', { value: webcrypto.subtle });
HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
HTMLDialogElement.prototype.close ??= function () { this.open = false; };
