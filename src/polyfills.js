// Wallet adapters and spl-token expect Node's Buffer in the browser.
import { Buffer } from 'buffer';

if (!globalThis.Buffer) globalThis.Buffer = Buffer;
