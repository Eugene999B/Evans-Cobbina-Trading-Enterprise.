"use strict";
function isEvansTrialMode(env=process.env){return env.EVANS_RAILWAY_ONLY==="true"&&env.EVANS_TRIAL_SCHEDULING==="true";}
module.exports={isEvansTrialMode};
