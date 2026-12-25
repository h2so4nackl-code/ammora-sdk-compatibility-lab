/** Defense in depth for the trusted fixtures. Not an OS sandbox for hostile code. */
import net from "node:net";
import tls from "node:tls";
import http from "node:http";
import https from "node:https";
import http2 from "node:http2";
import dgram from "node:dgram";
import dns from "node:dns";
import dnsPromises from "node:dns/promises";
import {syncBuiltinESMExports} from "node:module";
const deny=()=>{throw new Error("OFFLINE_QUALIFICATION_NETWORK_DENIED");};
globalThis.fetch=async()=>deny();
net.connect=net.createConnection=deny; net.Socket.prototype.connect=deny; net.Server.prototype.listen=deny;
tls.connect=deny;http.request=http.get=https.request=https.get=http2.connect=deny;dgram.createSocket=deny;
for(const target of [dns,dns.promises,dnsPromises])for(const k of Object.keys(target))if(/^(lookup|resolve|reverse)/.test(k)&&typeof target[k]==="function")target[k]=deny;
syncBuiltinESMExports();
