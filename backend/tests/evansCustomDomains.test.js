"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {getTrustedFrontendOrigins,isTrustedFrontendOrigin}=require("../middleware/securityMiddleware");
test("Evans accepts the purchased root and www alongside its existing Railway alias, without trusting arbitrary hosts",()=>{
 const previous=process.env.EVANS_RAILWAY_ONLY,env=process.env.NODE_ENV;
 try {process.env.EVANS_RAILWAY_ONLY="true";process.env.NODE_ENV="production";const origins=getTrustedFrontendOrigins();for(const origin of ["https://evanscobbinatradingenterprise.com","https://www.evanscobbinatradingenterprise.com","https://evans-frontend-production.up.railway.app"])assert.equal(isTrustedFrontendOrigin(origin,origins),true);
 for(const origin of ["https://evanscobbinatradingenterprise.com.evil.example","http://evanscobbinatradingenterprise.com","https://fake.evanscobbinatradingenterprise.com"])assert.equal(isTrustedFrontendOrigin(origin,origins),false);
 }finally{if(previous===undefined)delete process.env.EVANS_RAILWAY_ONLY;else process.env.EVANS_RAILWAY_ONLY=previous;if(env===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=env;}
});
