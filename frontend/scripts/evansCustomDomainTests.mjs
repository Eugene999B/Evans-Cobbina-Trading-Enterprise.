import assert from "node:assert/strict";
import {staffCookieCredentials, financeCredentialTarget, trustedApiTarget} from "../src/security/staffCredentialTransport.js";
const root="https://evanscobbinatradingenterprise.com",www="https://www.evanscobbinatradingenterprise.com",old="https://evans-frontend-production.up.railway.app",api="https://api.evanscobbinatradingenterprise.com";
for(const origin of [root,www,old]){
 assert.equal(staffCookieCredentials("/api/auth/me",origin),true);
 assert.equal(staffCookieCredentials("https://example.com/api/auth/me",origin),false);
 assert.equal(trustedApiTarget("/auth/me","/api",origin).origin,origin);
 assert.equal(financeCredentialTarget(old+"/api/image/1","/api",origin),origin+"/api/image/1");
 assert.equal(financeCredentialTarget(api+"/api/image/1","/api",origin),origin+"/api/image/1");
 assert.throws(()=>financeCredentialTarget("https://evil.example/api/image/1","/api",origin));
 assert.throws(()=>financeCredentialTarget("https://user@evanscobbinatradingenterprise.com/api/image/1","/api",origin));
}
assert.equal(staffCookieCredentials(api+"/api/auth/me",root),false);
assert.equal(staffCookieCredentials("/api/auth/me",root+".evil.example"),false);
console.log("PASS: approved origins use same-origin credentials, old protected links migrate safely, malicious origins blocked.");
