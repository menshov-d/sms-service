declare module 'smpp' {
  import { EventEmitter } from 'events';

  export interface Pdu {
    command_status: number;
    message_id?: string;
    [key: string]: any;
  }

  export interface BindTransceiverParams {
    system_id: string;
    password: string;
    addr_ton?: number;
    addr_npi?: number;
    source_ton?: number;
    source_npi?: number;
  }

  export interface SubmitSmParams {
    source_addr_ton?: number;
    source_addr_npi?: number;
    dest_addr_ton?: number;
    dest_addr_npi?: number;
    registered_delivery?: number;
    source_addr?: string;
    destination_addr: string;
    short_message: string;
  }

  export class Session extends EventEmitter {
    constructor(options: { host: string; port: number });
    bind_transceiver(params: BindTransceiverParams, callback: (pdu: Pdu) => void): void;
    submit_sm(params: SubmitSmParams, callback: (pdu: Pdu) => void): void;
    enquire_link(params: Record<string, unknown>, callback: (pdu: Pdu) => void): void;
    close(): void;
  }
  export const encodings: {
    default: string;
  };
}
